# SkyBox FastAPI

Run from server_fastapi with Python 3.11–3.13. FastAPI loads MONGO_URI and JWT_SECRET from server_fastapi/.env. Shell variables override this file. The optional overrides below select an isolated staging database.

~~~powershell
python -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt
$env:MONGO_URI = "mongodb://localhost:27017/skybox_test"
$env:JWT_SECRET = python -c "import secrets; print(secrets.token_hex(32))"
$env:COOKIE_SECURE = "false"
$env:BUILD_DIR = "../client/build"
.\.venv\Scripts\python -m uvicorn main:app --port 5001
~~~

Build the React client with an empty API host and serve it on the same origin, or proxy API requests through its development server. API docs are at /docs. BUILD_DIR is optional. ORIGINS accepts comma-separated browser origins.

For deployment use HTTPS, COOKIE_SECURE=true, a persistent random JWT_SECRET and persistent UPLOAD_DIR storage. Include the original database name in MONGO_URI (default test). Verify the skies collection and copy uploads preserving email directories before switching traffic. Existing bcrypt hashes work. Users sign in again. Duplicate filenames overwrite individually.

Recovery requires SMTP_HOST, SMTP_FROM and optionally SMTP_PORT (587), SMTP_USER and SMTP_PASSWORD with STARTTLS. Codes expire after ten minutes. Duplicate usernames cannot use recovery. Legacy registers records support lookup and reset but login uses skies. Expired reset records remain in MongoDB until cleaned up.
