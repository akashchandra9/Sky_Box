# SkyBox FastAPI on Neon

Run from server_fastapi with Python 3.11–3.13. Keep secrets in the ignored .env file. Shell variables override file values.

* DATABASE_URL is the direct PostgreSQL URL used as a fallback.
* DATABASE_URL_POOLED is preferred for API requests, with DATABASE_URL as fallback.
* JWT_SECRET must be a persistent random secret.
* For local HTTP set COOKIE_SECURE=false. Use true with production HTTPS.
* UPLOAD_DIR defaults to server_fastapi/uploads. Point it to a persistent copy of the original email directories before switching traffic. PostgreSQL stores names and sizes. Listing reconciles metadata from disk after copies or interrupted writes.
* BUILD_DIR optionally points to a React build configured for same-origin requests. ORIGINS accepts comma-separated browser origins.
* Recovery uses SMTP_HOST, SMTP_FROM, optional SMTP_PORT (587), SMTP_USER and SMTP_PASSWORD with STARTTLS. Codes expire after ten minutes. Recovery requires a unique username.

~~~powershell
.\.venv\Scripts\python -m pip install -r requirements.txt
.\.venv\Scripts\python -m uvicorn main:app --port 5001
~~~

Open /docs for Swagger. The configured Neon database has already been initialized. For a fresh database, run schema.sql in the Neon SQL Editor before starting FastAPI.
