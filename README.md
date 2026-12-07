# SkyBox

SkyBox is a React file manager with two selectable backends. Users can register, sign in, upload multiple files, preview images and videos, download files, and delete them.

## Choose a backend

Use the selector in the navigation bar. **Original** is the default. The browser remembers your choice and checks the selected server for an existing session. You may need to sign in again after switching.

| Client option | Server | Database | Default upload directory |
| --- | --- | --- | --- |
| Original | [Node.js and Express](server/) | MongoDB | `server/uploads/<email>/` |
| FastAPI | [Python and FastAPI](server_fastapi/) | PostgreSQL on Neon | `server_fastapi/uploads/<email>/` |

The initial migration copied existing SkyBox accounts and bcrypt password hashes to PostgreSQL. Each server now manages its own accounts, password changes, sessions, and files. Switching servers does not copy or synchronize data.

[FastAPI interactive API documentation](https://sky-box.onrender.com/docs)

## Where uploads live

Both servers write file contents to local disk. FastAPI records the owner, filename, and size in PostgreSQL. Listing files refreshes that metadata from disk. Uploading another file with the same name replaces the existing file in that account.

**Render free web services use temporary storage.** Uploads can disappear after a restart, redeploy, or spin-down. A PostgreSQL backup alone cannot restore them.

For durable FastAPI storage, mount a persistent disk and set `UPLOAD_DIR` to a directory on that disk. To transfer existing files, copy the original upload directories while preserving the email folder names. Cloudflare R2 is a possible future integration. The current code requires filesystem storage.

## Run locally

Start the API and React client in separate terminals from the repository root. The examples use PowerShell.

### 1. FastAPI and PostgreSQL

Use Python 3.11–3.13. For an empty PostgreSQL database, run [schema.sql](server_fastapi/schema.sql) once to create the tables.

Create `server_fastapi/.env` with your own values. Keep this file private.

```dotenv
DATABASE_URL=postgresql://USER:PASSWORD@HOST/DATABASE?sslmode=require
JWT_SECRET=replace-with-a-long-random-secret
COOKIE_SECURE=false
ORIGINS=http://localhost:3000
```

Generate a secret with `python -c "import secrets; print(secrets.token_hex(32))"`. If you supply `DATABASE_URL_POOLED`, the API prefers it over the direct URL.

```powershell
cd server_fastapi
python -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt
.\.venv\Scripts\python -m uvicorn main:app --reload --port 5001
```

Startup checks access to PostgreSQL and logs the database name. Open [local Swagger UI](http://localhost:5001/docs) to test endpoints. Login uses email and password.

Email recovery requires SMTP configuration. See the [FastAPI setup guide](server_fastapi/README.md) for recovery, storage, and static hosting settings.

### 2. React client

Install Node.js and npm. Create `client/.env.local` to override the deployed API addresses for local development. Preserve the variable names exactly and use API base URLs without `/docs`.

```dotenv
React_App_Host_Api=http://localhost:5000
REACT_APP_FASTAPI_URL=http://localhost:5001
```

```powershell
cd client
npm install
npm start
```

Open [localhost:3000](http://localhost:3000) and choose **FastAPI**. Use `localhost` consistently for the client and API so local session cookies work. Restart the development server after changing client variables.

### 3. Optional original server

Use Node.js 22 or newer. Copy [server/.env.example](server/.env.example) to `server/.env` for local development. On Render, set these variables on the Express service before deploying.

- `MONGO_URI` is the Atlas connection string. Grant the Express account read/write access to `skybox`. Express explicitly selects this database and uses `skybox.users` for registration and login. Before switching an existing deployment, copy the accounts from `test.skies` into `skybox.users`, preserving IDs and bcrypt hashes. Only copy the SkyBox collection because `test` also contains unrelated applications.
- `JWT_SECRET` is an independent random signing key of at least 32 bytes. Generate a fresh value for each backend. Rotating a key signs users out.

Rotate previously exposed credentials at the providers. Removing values from source leaves earlier Git revisions accessible.

```powershell
cd server
npm install
npm start
```

Express listens on port 5000. You can run both backends simultaneously.

## Deploy on Render

### FastAPI web service

| Setting | Value |
| --- | --- |
| Root directory | Leave blank (repository root) |
| Runtime | Python |
| Build command | `pip install -r server_fastapi/requirements.txt` |
| Start command | `uvicorn main:app --app-dir server_fastapi --host 0.0.0.0 --port $PORT` |
| Health check path | `/` |

Set the database URL, a persistent `JWT_SECRET`, and `COOKIE_SECURE=true` in Render. Set `ORIGINS` to the exact HTTPS frontend origin without a trailing slash. Separate multiple origins with commas.

Deploy the API first. It serves the committed `client/build` so Safari can send the HTTP-only session cookie on the same origin. Rebuild and commit that directory after client changes. If BUILD_DIR is set, point it to client/build. Keep any custom UPLOAD_DIR absolute when changing the working directory. Back up temporary Render uploads before redeploying.

### React static site

Use `client` as the root directory, `npm install && npm run build` as the build command, and `build` as the publish directory. Add a rewrite from `/*` to `/index.html` so refreshing a React route works.

The client reads these public URLs at build time. Rebuild after changing them. Keep database credentials and signing secrets on the server.

```dotenv
React_App_Host_Api=https://skyboxbackend.onrender.com
REACT_APP_FASTAPI_URL=https://sky-box.onrender.com
REACT_APP_CLIENT_ORIGIN=https://skybox.onrender.com
```

Set REACT_APP_CLIENT_ORIGIN to the exact public frontend origin in both builds. Selecting FastAPI there opens the workspace on the API domain. Selecting Original returns to the frontend. Local development continues to use the configured API URLs.

## Client checks

Run `npm test -- --watchAll=false` and `npm run build` from `client`.

## License

See [LICENSE](LICENSE).
