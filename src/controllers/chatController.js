const { createChatPayloadFromRag, deleteRagSession, queryRagPipeline } = require('../services/chatService');
const { logTrace } = require('../lib/traceLogger');

async function processChat(req, res, next) {
  try {
    const { message = '', conversationId, mode, topK } = req.body;
    const files = req.files || [];

    logTrace({
      stage: 'CHAT_IN',
      flow: 'BACKEND -> CHAT',
      reqId: req.requestId,
      message: `Authenticated chat request by user=${req.user?.email || req.user?.sub}`,
      data: {
        userId: req.user?.sub,
        conversationId: conversationId || 'default',
        mode: mode || 'agent',
        topK: topK ?? null,
        message,
        files: files.map((f) => ({
          name: f.originalname,
          mimetype: f.mimetype,
          size: f.size,
          path: f.path,
        })),
      },
    });

    const ragResponse = await queryRagPipeline({
      query: message,
      topK,
      conversationId,
      mode,
      files,
    });
    const payload = createChatPayloadFromRag({
      userId: req.user.sub,
      conversationId: ragResponse?.conversation_id || conversationId,
      files,
      fallbackMessage: message,
      ragResponse,
    });

    return res.status(200).json({
      success: true,
      message: 'Chat response generated successfully',
      data: {
        ...payload,
        ragResponse,
      },
    });
  } catch (error) {
    return next(error);
  }
}

async function resetChatSession(req, res, next) {
  try {
    const { conversationId } = req.params;
    const result = await deleteRagSession(conversationId);
    return res.status(200).json({
      success: true,
      message: 'Chat session cleared',
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  processChat,
  resetChatSession,
};
