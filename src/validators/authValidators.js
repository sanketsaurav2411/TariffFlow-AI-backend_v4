const { body, header } = require('express-validator');

const loginValidator = [
  body('email')
    .isEmail()
    .withMessage('Valid email is required')
    .normalizeEmail({ gmail_remove_dots: false }),
  body('password')
    .isLength({ min: 8, max: 128 })
    .withMessage('Password must be between 8 and 128 characters')
    .matches(/[A-Za-z]/)
    .withMessage('Password must contain at least one letter')
    .matches(/[0-9]/)
    .withMessage('Password must contain at least one number'),
];

const googleLoginValidator = [
  body('idToken').optional({ values: 'falsy' }).isString().withMessage('idToken must be a string'),
  body('uid').optional({ values: 'falsy' }).isString().withMessage('uid must be a string'),
  body('email')
    .if((value, { req }) => !req.body?.idToken || Boolean(value))
    .isEmail()
    .withMessage('Valid email is required')
    .normalizeEmail({ gmail_remove_dots: false }),
  body('name').optional({ values: 'falsy' }).isString().trim().isLength({ max: 120 }),
  body('avatar').optional({ values: 'falsy' }).isString().trim().isLength({ max: 1000 }),
];

const logoutValidator = [
  header('authorization').optional().matches(/^Bearer\s.+$/).withMessage('Authorization header must be in Bearer token format'),
];

module.exports = {
  loginValidator,
  googleLoginValidator,
  logoutValidator,
};
