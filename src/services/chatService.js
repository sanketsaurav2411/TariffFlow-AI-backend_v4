const path = require('node:path');
const { AppError } = require('../lib/errors');
const { getRequestId, logTrace } = require('../lib/traceLogger');
const { aiTimeoutMs, ragApiBaseUrl, ragTopK } = require('../config');

function buildUploadedFiles(files = []) {
  return files.map((file) => ({
    name: file.originalname,
    path: file.path,
    mimetype: file.mimetype,
    size: file.size,
  }));
}

function createChatPayload({ userId, message = '', conversationId = 'default', files = [] }) {
  return {
    userId,
    conversationId,
    message,
    uploadedFiles: buildUploadedFiles(files),
    createdAt: new Date().toISOString(),
  };
}

function createChatPayloadFromRag({ userId, conversationId, files = [], fallbackMessage = '', ragResponse }) {
  const bestSource = Array.isArray(ragResponse?.sources)
    ? ragResponse.sources.reduce((best, current) => {
        if (!best) return current;
        return current.score > best.score ? current : best;
      }, null)
    : null;

  const selectedReply = ragResponse?.answer || bestSource?.content || fallbackMessage;
  logTrace({
    stage: 'CHAT_MAP',
    flow: 'BACKEND -> CHAT',
    message: `Mapped RAG output to chat reply (used=${ragResponse?.answer ? 'ragResponse.answer' : bestSource?.content ? 'bestSource.content' : 'fallbackMessage'}, mode=${ragResponse?.mode || 'agent'}, replyChars=${String(selectedReply).length}, uploadedFiles=${files.length})`,
  });

  return createChatPayload({
    userId,
    message: selectedReply,
    conversationId,
    files,
  });
}

function parseTopK(topK) {
  if (topK === undefined || topK === null || topK === '') {
    return ragTopK;
  }

  const parsed = Number(topK);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new AppError('topK must be a positive integer', 400);
  }

  return parsed;
}

async function queryRagPipeline({ query, topK, conversationId, mode, files = [] }) {
  if (!query || !query.trim()) {
    throw new AppError('Message is required for chat queries', 400);
  }

  const resolvedTopK = parseTopK(topK);
  const filePaths = files.map((f) => path.resolve(f.path));
  const targetUrl = `${ragApiBaseUrl}/api/v1/query`;
  const requestPayload = {
    query,
    top_k: resolvedTopK,
    ...(conversationId ? { conversation_id: conversationId } : {}),
    ...(mode ? { mode } : {}),
    ...(filePaths.length > 0 ? { file_paths: filePaths } : {}),
  };
  const reqId = getRequestId();
  const startNs = process.hrtime.bigint();

  logTrace({
    stage: 'AI_REQ',
    flow: 'BACKEND -> AI-API',
    reqId,
    message: `POST ${targetUrl}`,
    data: requestPayload,
  });

  let response;
  try {
    response = await fetch(targetUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(reqId && reqId !== '-' ? { 'X-Request-Id': reqId } : {}),
      },
      body: JSON.stringify(requestPayload),
      signal: AbortSignal.timeout(aiTimeoutMs),
    });
  } catch (error) {
    logTrace({
      stage: 'AI_ERR',
      flow: 'AI-API -> BACKEND',
      reqId,
      level: 'ERROR',
      message: `Network/timeout error calling ${targetUrl}: ${error.message}`,
    });
    throw new AppError('Unable to reach AI service', 502, { reason: error.message });
  }

  let responseData;
  try {
    responseData = await response.json();
  } catch (error) {
    logTrace({
      stage: 'AI_ERR',
      flow: 'AI-API -> BACKEND',
      reqId,
      level: 'ERROR',
      message: `Invalid JSON from ${targetUrl} (HTTP ${response.status})`,
    });
    throw new AppError('AI service returned an invalid response format', 502);
  }

  const elapsedMs = Number(process.hrtime.bigint() - startNs) / 1e6;
  if (!response.ok) {
    logTrace({
      stage: 'AI_ERR',
      flow: 'AI-API -> BACKEND',
      reqId,
      level: 'ERROR',
      message: `HTTP ${response.status} from ${targetUrl} after ${elapsedMs.toFixed(1)}ms`,
      data: responseData,
    });
    throw new AppError('AI service returned an error', response.status || 502, responseData);
  }

  logTrace({
    stage: 'AI_RES',
    flow: 'AI-API -> BACKEND',
    reqId,
    message: `HTTP ${response.status} from ${targetUrl} in ${elapsedMs.toFixed(1)}ms`,
    data: responseData,
  });

  return responseData;
}

async function deleteRagSession(conversationId) {
  const safeId = encodeURIComponent(String(conversationId || 'default'));
  const targetUrl = `${ragApiBaseUrl}/api/v1/sessions/${safeId}`;
  const reqId = getRequestId();
  logTrace({
    stage: 'SESS_DEL',
    flow: 'BACKEND -> AI-API',
    reqId,
    message: `DELETE ${targetUrl}`,
  });
  const response = await fetch(targetUrl, {
    method: 'DELETE',
    headers: {
      ...(reqId && reqId !== '-' ? { 'X-Request-Id': reqId } : {}),
    },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    throw new AppError('Failed to clear chat session', response.status || 502);
  }
  return response.json();
}

module.exports = {
  buildUploadedFiles,
  createChatPayload,
  createChatPayloadFromRag,
  deleteRagSession,
  queryRagPipeline,
};
