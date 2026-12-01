const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

function cleanPlaceholder(value) {
  const trimmed = (value || '').trim();
  if (!trimmed || trimmed.startsWith('your-') || trimmed.startsWith('your_')) {
    return '';
  }
  return trimmed;
}

function parseCorsOrigin(raw) {
  if (!raw || raw.trim() === 'http://localhost:5173') {
    return ['http://localhost:5173', 'http://127.0.0.1:5173'];
  }
  const list = raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  return list.length === 1 ? list[0] : list;
}

module.exports = {
  port: Number(process.env.PORT || 4000),
  jwtSecret: process.env.JWT_SECRET || 'dev-secret-change-me',
  corsOrigin: parseCorsOrigin(process.env.CORS_ORIGIN),
  googleClientId: cleanPlaceholder(process.env.GOOGLE_CLIENT_ID),
  googleClientSecret: cleanPlaceholder(process.env.GOOGLE_CLIENT_SECRET),
  firebaseWebApiKey: cleanPlaceholder(process.env.FIREBASE_WEB_API_KEY),
  ragApiBaseUrl: process.env.RAG_API_BASE_URL || 'http://localhost:8001',
  ragTopK: Number(process.env.RAG_TOP_K || 5),
  aiTimeoutMs: Number(process.env.AI_TIMEOUT_MS || 90000),
  uploadDir: path.join(__dirname, '../uploads'),
  maxUploadSize: 10 * 1024 * 1024,
};
