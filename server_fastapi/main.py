import logging
import os
from contextlib import asynccontextmanager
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
import psycopg
from psycopg.rows import dict_row

base = Path(__file__).resolve().parent
root = Path(os.getenv("UPLOAD_DIR", base / "uploads")).resolve()
default_build = base / "build" if (base / "build").is_dir() else base.parent / "client" / "build"
build = Path(os.getenv("BUILD_DIR", default_build))
load_dotenv(base / ".env")
key = os.environ["JWT_SECRET"]
logger = logging.getLogger("uvicorn.error")


def connect():
    url = os.getenv("DATABASE_URL_POOLED") or os.environ["DATABASE_URL"]
    return psycopg.connect(url, row_factory=dict_row, prepare_threshold=None, connect_timeout=10)


secure = os.getenv("COOKIE_SECURE", "true").lower() == "true"
cookies = dict(httponly=True, secure=secure, samesite="none" if secure else "lax")
origins = os.getenv("ORIGINS", "http://localhost:3000,http://192.168.219.249,https://sky-wcpy.onrender.com,https://skybox.onrender.com").split(",")


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        with connect() as db:
            db.execute("SELECT 1 FROM public.users LIMIT 1")
            logger.info("PostgreSQL connected | database=%s | public.users readable", db.info.dbname)
    except (psycopg.Error, KeyError) as exc:
        raise RuntimeError(
            f"PostgreSQL startup check failed ({type(exc).__name__}). "
            "Check database settings, connectivity and access to public.users."
        ) from None
    yield


app = FastAPI(lifespan=lifespan)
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
        uid = secrets.token_hex(12)
        hashed = bcrypt.hashpw(password, bcrypt.gensalt()).decode()
        with connect() as db:
            db.execute("INSERT INTO public.users (id,username,fullname,email,password) VALUES (%s,%s,%s,%s,%s)",
                       (uid, user["username"], user["fullname"], user["email"], hashed))
    except EmailNotValidError:
        return JSONResponse({"error": "Invalid email"}, 400)
    except psycopg.errors.UniqueViolation:
        return JSONResponse({"error": "Email already registered"}, 400)
    return dict(user, _id=uid)


@app.post("/login", openapi_extra=body_schema("email", "password"))
def login(response: Response, data=Depends(fields)):
    with connect() as db:
        user = db.execute("SELECT * FROM public.users WHERE email=%s", (data.get("email", ""),)).fetchone()
    if not user:
        return JSONResponse("User not found", 400)
    if not bcrypt.checkpw(data.get("password", "").encode()[:72], user["password"].encode()):
        return JSONResponse("Wrong password", 400)
    info = dict(email=user["email"], id=user["id"])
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
def upload(file: list[UploadFile], directory=Depends(folder), info=Depends(session)):
    if len(file) > 100:
        raise HTTPException(400, "Maximum 100 files")
    targets = [child(directory, item.filename) for item in file]
    with tempfile.TemporaryDirectory(dir=root) as staging:
        for index, item in enumerate(file):
            with (Path(staging) / str(index)).open("wb") as output:
                shutil.copyfileobj(item.file, output)
        for index, target in enumerate(targets):
            (Path(staging) / str(index)).replace(target)
    sync_files(directory, info["id"])
    return Text("done")


def sync_files(directory, owner):
    with connect() as db:
        db.execute("SELECT id FROM public.users WHERE id=%s FOR UPDATE", (owner,))
        entries = sorted((p.name, p.stat().st_size) for p in directory.iterdir()
                         if p.is_file() and not p.is_symlink())
        db.execute("DELETE FROM public.files WHERE owner=%s AND NOT (name=ANY(%s))",
                   (owner, [name for name, size in entries]))
        with db.cursor() as cursor:
            cursor.executemany("""INSERT INTO public.files(owner,name,size_bytes) VALUES (%s,%s,%s)
                ON CONFLICT(owner,name) DO UPDATE SET size_bytes=excluded.size_bytes
                WHERE files.size_bytes<>excluded.size_bytes""",
                [(owner, name, size) for name, size in entries])
    return [name for name, size in entries]


@app.post("/api/files", openapi_extra=body_schema("email", optional=("email",)))
def files(data=Depends(owned), directory=Depends(folder), info=Depends(session)):
    return sync_files(directory, info["id"])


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
def delete(data=Depends(owned), directory=Depends(folder), info=Depends(session)):
    existing(directory, data.get("download", "")).unlink()
    sync_files(directory, info["id"])
    return Text("Deleted")


def account(data):
    with connect() as db:
        matches = db.execute("SELECT id,email,fullname FROM public.users WHERE username=%s LIMIT 2",
                             (data.get("username", ""),)).fetchall()
    return matches[0] if len(matches) == 1 else None


@app.post("/api/site", openapi_extra=body_schema("username"))
def site(data=Depends(fields)):
    result = account(data)
    return Text(result["fullname"] if result else "no")


@app.post("/api/forget", openapi_extra=body_schema("username"))
def forget(response: Response, data=Depends(fields)):
    result = account(data)
    if not result:
        return "no"
    address = result["email"]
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
    with connect() as db:
        db.execute("DELETE FROM public.password_reset_tokens WHERE expires <= now() OR owner=%s", (result["id"],))
        db.execute("""INSERT INTO public.password_reset_tokens(ticket,owner,code,expires)
                      VALUES (%s,%s,%s,now()+interval '10 minutes')""", (ticket,result["id"],code))
    response.set_cookie("reset", ticket, max_age=600, **cookies)
    return address


@app.post("/api/otp", openapi_extra=body_schema("otp"))
def otp(request: Request, data=Depends(fields)):
    ticket = request.cookies.get("reset")
    with connect() as db:
        record = db.execute("""UPDATE public.password_reset_tokens SET attempts=attempts+1
            WHERE ticket=%s AND expires>now() AND attempts<5 AND code IS NOT NULL RETURNING code""",
            (ticket,)).fetchone()
        if record and secrets.compare_digest(record["code"].encode(), data.get("otp", "").encode()):
            db.execute("UPDATE public.password_reset_tokens SET code=NULL WHERE ticket=%s", (ticket,))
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
    with connect() as db:
        record = db.execute("""DELETE FROM public.password_reset_tokens
            WHERE ticket=%s AND code IS NULL AND expires>now() RETURNING owner""",
            (request.cookies.get("reset"),)).fetchone()
        if not record:
            raise HTTPException(403)
        hashed = bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()
        result = db.execute("UPDATE public.users SET password=%s WHERE id=%s AND username=%s",
                            (hashed, record["owner"], data.get("username", "")))
        if not result.rowcount:
            raise HTTPException(403)
    return Text("Password updated")


if (build / "index.html").is_file():
    def client_page():
        return FileResponse(build / "index.html", headers={"Cache-Control": "no-cache"})

    for route in ("/", "/login", "/register", "/detail", "/forget", "/pass", "/updo", "/down"):
        app.add_api_route(route, client_page, methods=["GET"], include_in_schema=False)
    app.mount("/", StaticFiles(directory=build, html=True))
else:
    @app.get("/")
    def hello():
        return Text("Hello!!!")
