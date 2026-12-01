# TariffFlow AI Backend Gateway v4 (`aiml_capstone-backend_v4`)

Standalone Express.js API gateway for **TariffFlow AI v4**. Handles local JWT authentication, Firebase Google Sign-In verification, multipart document uploads (`Multer`), rate-limiting, request validation, and proxying chat queries to `aiml_capstone-ai_v4`.

---

## Prerequisites

- **Node.js** `18+` and **npm** `9+` (see `requirements.txt` and `package.json` for dependency versions)
- Running **TariffFlow AI Engine v4** at `http://127.0.0.1:8001` (`RAG_API_BASE_URL`)

---

## Local Setup

1. **Install Node.js dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   ```bash
   # Windows: copy .env.example .env
   # macOS / Linux: cp .env.example .env
   ```
   Update `.env` with your own values:
   ```env
   PORT=4000
   JWT_SECRET=replace-with-a-strong-random-jwt-secret
   CORS_ORIGIN=http://localhost:5173
   FIREBASE_WEB_API_KEY=your-firebase-web-api-key
   RAG_API_BASE_URL=http://127.0.0.1:8001
   RAG_TOP_K=5
   AI_TIMEOUT_MS=90000
   ```

3. **Start the server**
   ```bash
   # Development (with nodemon hot-reload):
   npm run dev

   # Production:
   npm start
   ```

4. **Verify health**
   ```bash
   curl http://localhost:4000/health
   ```

---

## Firebase & Google Auth Backend Setup

Local demo login (`demo@example.com` / `Demo@123` and `business@tariff.ai` / `password123`) works without any external auth keys. To enable **Google Sign-In** via Firebase:

1. Open your project in the [Firebase Console](https://console.firebase.google.com/).
2. Enable **Authentication → Sign-in method → Google** and add `localhost` / `127.0.0.1` under **Authentication → Settings → Authorized domains**.
3. Open **Project settings (gear icon) → General** and copy the **Web API Key**.
4. Set `FIREBASE_WEB_API_KEY=<your-firebase-web-api-key>` inside `aiml_capstone-backend_v4/.env`.
5. When the frontend calls `POST /api/auth/google` or `POST /api/auth/google-login` with `{ "idToken": "<firebase_id_token>" }`, `authController.js` verifies the token against `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=...` and issues an app JWT.
6. *(Optional OAuth authorization-code flow)*: If you also use Google Identity Services authorization codes, set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` from Google Cloud Console in `.env`.

---

## API Endpoints

### Auth
- `POST /api/auth/login` — Email/password login (`demo@example.com` / `Demo@123`)
- `POST /api/auth/google` & `POST /api/auth/google-login` — Firebase Google Sign-In (`{ idToken, uid, email, name, avatar }`)
- `GET /api/auth/me` — Current user profile (requires `Authorization: Bearer <token>`)
- `POST /api/auth/logout` — Logout (requires `Authorization: Bearer <token>`)

### Chat & Demo
- `POST /api/chat` — `multipart/form-data` with `message`, optional `conversationId`, optional `mode` (`agent` | `rag`), and up to 3 uploaded files (`PDF`, `DOC`, `DOCX`, `XLS`, `XLSX`, `TXT`, `CSV`, `JSON`, `PNG`, `JPG`, max `5 MB` each in middleware / `10 MB` config)
- `DELETE /api/chat/sessions/:conversationId` — Clear AI session history
- `POST /api/request-demo` — Submit a demo inquiry (`name`, `email`, `company`, `message`)

---

## Project Structure

```text
aiml_capstone-backend_v4/
├── src/
│   ├── controllers/        # authController.js, chatController.js, demoController.js
│   ├── lib/                # errors.js, jwt.js, password.js, traceLogger.js, validation.js
│   ├── middleware/         # auth.js (JWT guard)
│   ├── routes/             # authRoutes.js, chatRoutes.js, demoRoutes.js
│   ├── services/           # authService.js, chatService.js, demoService.js
│   ├── validators/         # Express-validator schemas
│   ├── config.js           # Loads local .env (with optional orchestrator fallback)
│   └── server.js           # Express app entry point
├── uploads/.gitkeep        # Runtime upload staging directory
├── .env                    # Placeholder config (gitignored)
├── .env.example            # Environment template
├── .gitignore
├── package.json
├── package-lock.json
├── requirements.txt        # Node.js prerequisite & npm dependency summary
└── README.md
```
