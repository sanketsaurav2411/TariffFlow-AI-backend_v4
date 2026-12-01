const { body } = require('express-validator');

const chatValidator = [
  body('message').trim().isLength({ min: 1, max: 4000 }).withMessage('Message must be between 1 and 4000 characters'),
  body('conversationId').optional().isString().isLength({ min: 1, max: 100 }).withMessage('Conversation ID must be a valid string'),
  body('mode').optional().isIn(['agent', 'rag']).withMessage('mode must be agent or rag'),
  body('topK').optional().isInt({ min: 1, max: 10 }).withMessage('topK must be a positive integer'),
];

module.exports = {
  chatValidator,
};
