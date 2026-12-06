import os
import re
import secrets
import shutil
import smtplib
import tempfile
import time
from email.message import EmailMessage
from pathlib import Path, PureWindowsPath

import bcrypt
import jwt
from email_validator import validate_email, EmailNotValidError
from fastapi import FastAPI, Request, Response, Depends, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, PlainTextResponse as Text
from fastapi.staticfiles import StaticFiles
from dotenv import load_dotenv
from pymongo.server_api import ServerApi
from pymongo import MongoClient
from pymongo.errors import DuplicateKeyError

base = Path(__file__).resolve().parent
root = Path(os.getenv("UPLOAD_DIR", base / "uploads")).resolve()
build = Path(os.getenv("BUILD_DIR", base / "build"))
load_dotenv(base / ".env")
key = os.environ["JWT_SECRET"]
db = MongoClient(os.environ["MONGO_URI"], server_api=ServerApi("1", strict=True, deprecation_errors=True)).get_default_database(default="test")
users = db.skies
secure = os.getenv("COOKIE_SECURE", "true").lower() == "true"
cookies = dict(httponly=True, secure=secure, samesite="none" if secure else "lax")
origins = os.getenv("ORIGINS", "http://localhost:3000,http://192.168.219.249,https://sky-wcpy.onrender.com,https://skybox.onrender.com").split(",")
app = FastAPI()
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_credentials=True,
                   allow_methods=["GET", "POST"], allow_headers=["*"])


@app.middleware("http")
async def check_origin(request, call_next):
    origin = request.headers.get("origin")
    if request.method == "POST" and origin and origin not in origins + [str(request.base_url).rstrip("/")]:
        return Text("Forbidden", 403)
    return await call_next(request)


def body_schema(*names, optional=()):
    """Describe the JSON body for endpoints that also accept form submissions."""
    properties = {name: {"type": "string"} for name in names}
    for name in ("password", "cpassword"):
        if name in properties:
            properties[name]["format"] = "password"
    if "email" in properties:
        properties["email"].update(format="email", example="user@example.com")
    schema = {
        "type": "object",
        "properties": properties,
        "required": [name for name in names if name not in optional],
    }
    return {"requestBody": {"required": True, "content": {"application/json": {"schema": schema}}}}


async def fields(request: Request):
    if "application/json" in request.headers.get("content-type", ""):
        data = await request.json()
    else:
        data = dict(await request.form())
    if not isinstance(data, dict) or any(not isinstance(v, str) for v in data.values()):
        raise HTTPException(400, "Expected text fields")
    return data


def child(parent, name):
    if (not name or PureWindowsPath(name).name != name or ":" in name
            or name.endswith((" ", ".")) or PureWindowsPath(name).is_reserved() or chr(0) in name
            or (parent / name).resolve().parent != parent or (parent / name).is_symlink()):
        raise HTTPException(400, "Invalid path")
    return parent / name


def session(request: Request):
    try:
        return jwt.decode(request.cookies.get("token", ""), key, algorithms=["HS256"],
                          options={"require": ["email", "id", "exp"]})
    except jwt.InvalidTokenError:
        raise HTTPException(401, "Please log in")


def folder(info=Depends(session)):
    path = child(root, info["email"])
    path.mkdir(parents=True, exist_ok=True)
    return path


def owned(data=Depends(fields), info=Depends(session)):
    if data.get("email", info["email"]) != info["email"]:
        raise HTTPException(403)
    return data


@app.post("/register", openapi_extra=body_schema("username", "fullname", "email", "password"))
def register(data=Depends(fields)):
    user = {k: data.get(k, "") for k in ("username", "fullname", "email")}
    password = data.get("password", "").encode()
    if not all(user.values()) or not 1 <= len(password) <= 72:
        return JSONResponse({"error": "Required fields missing or password exceeds 72 bytes"}, 400)
    try:
        validate_email(user["email"], check_deliverability=False)
        child(root, user["email"])
        users.create_index("email", unique=True)
        result = users.insert_one(dict(user, password=bcrypt.hashpw(password, bcrypt.gensalt()).decode()))
    except EmailNotValidError:
        return JSONResponse({"error": "Invalid email"}, 400)
    except DuplicateKeyError:
        return JSONResponse({"error": "Email already registered"}, 400)
    return dict(user, _id=str(result.inserted_id))


@app.post("/login", openapi_extra=body_schema("email", "password"))
def login(response: Response, data=Depends(fields)):
    user = users.find_one({"email": data.get("email", "")})
    if not user:
        return JSONResponse("User not found", 400)
    if not bcrypt.checkpw(data.get("password", "").encode()[:72], user["password"].encode()):
        return JSONResponse("Wrong password", 400)
    info = dict(email=user["email"], id=str(user["_id"]))
    now = int(time.time())
    response.set_cookie("token", jwt.encode(dict(info, iat=now, exp=now+86400), key), **cookies)
    return info


@app.get("/profile")
def profile(info=Depends(session)):
    return info


@app.post("/logout")
def logout(response: Response):
    response.delete_cookie("token", **cookies)
    return "ok"


@app.post("/api/upload/user", openapi_extra=body_schema("email", optional=("email",)))
def setup(data=Depends(owned)):
    return Text("done")


@app.post("/api/upload")
def upload(file: list[UploadFile], directory=Depends(folder)):
    if len(file) > 100:
        raise HTTPException(400, "Maximum 100 files")
    targets = [child(directory, item.filename) for item in file]
    with tempfile.TemporaryDirectory(dir=root) as staging:
        for index, item in enumerate(file):
            with (Path(staging) / str(index)).open("wb") as output:
                shutil.copyfileobj(item.file, output)
        for index, target in enumerate(targets):
            (Path(staging) / str(index)).replace(target)
    return Text("done")


@app.post("/api/files", openapi_extra=body_schema("email", optional=("email",)))
def files(data=Depends(owned), directory=Depends(folder)):
    return sorted(p.name for p in directory.iterdir() if p.is_file() and not p.is_symlink())


def existing(directory, name):
    path = child(directory, name)
    if not path.is_file():
        raise HTTPException(404)
    return path


@app.get("/api/files/{name}")
def preview(name: str, directory=Depends(folder)):
    return FileResponse(existing(directory, name), filename=name, media_type="application/octet-stream")


@app.post("/api/down", openapi_extra=body_schema("email", "download", optional=("email",)))
def download(data=Depends(owned), directory=Depends(folder)):
    return preview(data.get("download", ""), directory)


@app.post("/api/delete", openapi_extra=body_schema("email", "download", optional=("email",)))
def delete(data=Depends(owned), directory=Depends(folder)):
    existing(directory, data.get("download", "")).unlink()
    return Text("Deleted")


def account(data):
    query = {"username": data.get("username", "")}
    matches = list(users.find(query).limit(2))
    if len(matches) == 1:
        return users, matches[0], matches[0]["email"]
    if not matches:
        legacy = db.registers.find_one(query)
        if legacy:
            return db.registers, legacy, legacy["gmail"]
    return None


@app.post("/api/site", openapi_extra=body_schema("username"))
def site(data=Depends(fields)):
    result = account(data)
    return Text(result[1]["fullname"] if result else "no")


@app.post("/api/forget", openapi_extra=body_schema("username"))
def forget(response: Response, data=Depends(fields)):
    result = account(data)
    if not result:
        return "no"
    collection, user, address = result
    if not os.getenv("SMTP_HOST"):
        raise HTTPException(503, "Configure SMTP")
    code = str(secrets.randbelow(900000)+100000)
    ticket = secrets.token_urlsafe()
    message = EmailMessage()
    message["From"] = os.environ["SMTP_FROM"]
    message["To"] = address
    message["Subject"] = "SkyBox password reset"
    message.set_content(f"Your code is {code}. It expires in ten minutes.")
    with smtplib.SMTP(os.environ["SMTP_HOST"], int(os.getenv("SMTP_PORT", "587")), timeout=15) as smtp:
        import ssl
        smtp.starttls(context=ssl.create_default_context())
        if os.getenv("SMTP_USER"):
            smtp.login(os.environ["SMTP_USER"], os.environ["SMTP_PASSWORD"])
        smtp.send_message(message)
    db.resets.replace_one({"_id": ticket}, dict(owner=user["_id"], collection=collection.name,
        code=code, attempts=0, expires=time.time()+600), upsert=True)
    response.set_cookie("reset", ticket, max_age=600, **cookies)
    return address


@app.post("/api/otp", openapi_extra=body_schema("otp"))
def otp(request: Request, data=Depends(fields)):
    query = {"_id": request.cookies.get("reset"), "expires": {"$gt": time.time()},
             "attempts": {"$lt": 5}, "code": {"$exists": True}}
    record = db.resets.find_one_and_update(query, {"$inc": {"attempts": 1}})
    if record and secrets.compare_digest(record["code"].encode(), data.get("otp", "").encode()):
        db.resets.update_one({"_id": record["_id"]}, {"$unset": {"code": ""}, "$set": {"verified": True}})
        return Text("correct")
    return Text("incorrect")


@app.post("/api/pass", openapi_extra=body_schema("username", "password", "cpassword"))
def reset(request: Request, data=Depends(fields)):
    password = data.get("password", "")
    if password != data.get("cpassword"):
        return Text("Please enter same password in both field")
    if len(password) < 8 or len(password.encode()) > 72 or not all(
            re.search(pattern, password) for pattern in ("[a-z]", "[A-Z]", "[0-9]", r"[^a-zA-Z0-9]")):
        return Text("password must have min one lowercase,one uppercase,one special,8 characters long")
    record = db.resets.find_one_and_delete({"_id": request.cookies.get("reset"),
        "verified": True, "expires": {"$gt": time.time()}})
    if not record:
        raise HTTPException(403)
    result = db[record["collection"]].update_one(
        {"_id": record["owner"], "username": data.get("username", "")},
        {"$set": {"password": bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()}})
    if not result.matched_count:
        raise HTTPException(403)
    return Text("Password updated")


if build.is_dir():
    app.mount("/", StaticFiles(directory=build, html=True))
else:
    @app.get("/")
    def hello():
        return Text("Hello!!!")
