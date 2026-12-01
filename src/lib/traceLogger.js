const { AsyncLocalStorage } = require('node:async_hooks');

const requestContext = new AsyncLocalStorage();
const SENSITIVE_KEY_PATTERN = /password|secret|authorization|token|code|apikey|api_key/i;

function maskSecret(value) {
  if (typeof value !== 'string') return '***';
  if (value.length <= 10) return `*** (len=${value.length})`;
  return `${value.slice(0, 4)}...${value.slice(-4)} (len=${value.length})`;
}

function sanitizeData(value, maxStr = 1200) {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => sanitizeData(item, maxStr));
  }
  if (typeof value === 'object') {
    const out = {};
    for (const [key, val] of Object.entries(value)) {
      if (SENSITIVE_KEY_PATTERN.test(key) && typeof val === 'string') {
        out[key] = maskSecret(val);
      } else {
        out[key] = sanitizeData(val, maxStr);
      }
    }
    return out;
  }
  if (typeof value === 'string') {
    return value.length > maxStr
      ? `${value.slice(0, maxStr)}... [truncated, total=${value.length} chars]`
      : value;
  }
  return value;
}

function getRequestId() {
  return requestContext.getStore()?.reqId || '-';
}

function runWithRequestContext(reqId, fn) {
  return requestContext.run({ reqId }, fn);
}

function logTrace({ stage, flow, message, data, level = 'INFO', reqId } = {}) {
  const activeReqId = reqId || getRequestId();
  const paddedLevel = String(level || 'INFO').padEnd(5, ' ');
  const paddedStage = String(stage || 'TRACE').padEnd(9, ' ');
  const paddedFlow = String(flow || 'BACKEND').padEnd(22, ' ');
  const prefix = `[${paddedLevel}] [${activeReqId}] [${paddedStage}] [${paddedFlow}]`;
  const lines = [`${prefix} ${message}`];

  if (data !== undefined) {
    const safeData = sanitizeData(data);
    const formatted =
      typeof safeData === 'object' && safeData !== null
        ? JSON.stringify(safeData, null, 2)
        : String(safeData);
    for (const line of formatted.split(/\r?\n/)) {
      lines.push(`${prefix}   ${line}`);
    }
  }

  process.stdout.write(`${lines.join('\n')}\n`);
}

module.exports = {
  getRequestId,
  logTrace,
  maskSecret,
  runWithRequestContext,
  sanitizeData,
};
