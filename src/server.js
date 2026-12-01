const crypto = require('node:crypto');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const {
  port,
  corsOrigin,
  ragApiBaseUrl,
  ragTopK,
  googleClientId,
  googleClientSecret,
  firebaseWebApiKey,
  jwtSecret,
} = require('./config');
const { AppError } = require('./lib/errors');
const { logTrace, runWithRequestContext } = require('./lib/traceLogger');
const authRoutes = require('./routes/authRoutes');
const chatRoutes = require('./routes/chatRoutes');
const demoRoutes = require('./routes/demoRoutes');

const app = express();

app.disable('x-powered-by');

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  message: { success: false, message: 'Too many requests, please try again later.' },
  standardHeaders: true,
  legacyHeaders: false,
});

app.use(helmet());
app.use(cors({
  origin: corsOrigin,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
  exposedHeaders: ['X-Request-Id'],
}));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

app.use((req, res, next) => {
  const reqId = req.get('x-request-id') || `be-${crypto.randomBytes(4).toString('hex')}`;
  req.requestId = reqId;
  res.setHeader('X-Request-Id', reqId);

  const startNs = process.hrtime.bigint();
  const isHealth = req.originalUrl === '/health';
  let responseLogged = false;

  const originalJson = res.json.bind(res);
  res.json = (body) => {
    const elapsedMs = Number(process.hrtime.bigint() - startNs) / 1e6;
    responseLogged = true;
    if (!isHealth || res.statusCode >= 400) {
      logTrace({
        stage: res.statusCode >= 400 ? 'ERR_OUT' : 'RES_OUT',
        flow: 'BACKEND -> FRONTEND',
        reqId,
        level: res.statusCode >= 400 ? 'ERROR' : 'INFO',
        message: `HTTP ${res.statusCode} for ${req.method} ${req.originalUrl} in ${elapsedMs.toFixed(1)}ms`,
        data: body,
      });
    }
    return originalJson(body);
  };

  res.on('finish', () => {
    if (responseLogged || isHealth) return;
    const elapsedMs = Number(process.hrtime.bigint() - startNs) / 1e6;
    logTrace({
      stage: res.statusCode >= 400 ? 'ERR_OUT' : 'RES_OUT',
      flow: 'BACKEND -> FRONTEND',
      reqId,
      level: res.statusCode >= 400 ? 'ERROR' : 'INFO',
      message: `HTTP ${res.statusCode} for ${req.method} ${req.originalUrl} in ${elapsedMs.toFixed(1)}ms`,
    });
  });

  if (!isHealth) {
    logTrace({
      stage: 'REQ_IN',
      flow: 'FRONTEND -> BACKEND',
      reqId,
      message: `${req.method} ${req.originalUrl} (origin=${req.get('origin') || '-'}, ip=${req.ip || '-'}, auth=${Boolean(req.headers.authorization)})`,
      data: req.body && Object.keys(req.body).length > 0 ? req.body : undefined,
    });
  }

  runWithRequestContext(reqId, () => next());
});

app.use('/api', apiLimiter);

app.get('/health', (req, res) => {
  res.status(200).json({ success: true, message: 'Server is healthy' });
});

app.use('/api/auth', authRoutes);
app.use('/api', chatRoutes);
app.use('/api', demoRoutes);

app.use((req, res) => {
  res.status(404).json({ success: false, message: 'Route not found' });
});

app.use((err, req, res, next) => {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      success: false,
      message: err.message,
      details: err.details || null,
    });
  }

  if (err.name === 'MulterError') {
    return res.status(400).json({
      success: false,
      message: err.message,
    });
  }

  logTrace({
    stage: 'ERR_INT',
    flow: 'BACKEND',
    reqId: req.requestId,
    level: 'ERROR',
    message: `Unhandled error on ${req.method} ${req.originalUrl}: ${err.message}`,
    data: { stack: err.stack },
  });
  return res.status(500).json({
    success: false,
    message: 'Internal server error',
  });
});

app.listen(port, () => {
  logTrace({
    stage: 'STARTUP',
    flow: 'BACKEND BOOT',
    reqId: '-',
    message: `Backend listening on http://localhost:${port}`,
    data: {
      port,
      corsOrigin,
      ragApiBaseUrl,
      ragTopK,
      googleOAuthConfigured: Boolean(googleClientId && googleClientSecret),
      firebaseAuthConfigured: Boolean(firebaseWebApiKey),
      jwtSecretConfigured: Boolean(jwtSecret),
    },
  });
});
