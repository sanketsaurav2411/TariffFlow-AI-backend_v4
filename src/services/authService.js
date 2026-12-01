const bcrypt = require('bcryptjs');
const { OAuth2Client } = require('google-auth-library');
const { AppError } = require('../lib/errors');
const { logTrace } = require('../lib/traceLogger');
const {
  googleClientId,
  googleClientSecret,
} = require('../config');

const googleClient = new OAuth2Client(
  googleClientId,
  googleClientSecret,
  'postmessage',
);

const demoUsers = [
  {
    id: 'user-1',
    name: 'Demo User',
    company: 'Export Logistics Pvt Ltd',
    email: 'demo@example.com',
    passwordHash: bcrypt.hashSync('Demo@123', 12),
    avatar: '',
    provider: 'local',
  },
  {
    id: 'user-2',
    name: 'Aarav Mehta',
    company: 'Export Logistics Pvt Ltd',
    email: 'business@tariff.ai',
    passwordHash: bcrypt.hashSync('password123', 12),
    avatar: '',
    provider: 'local',
  },
];

async function findUserByEmail(email) {
  if (!email) return null;
  return demoUsers.find((user) => user.email.toLowerCase() === email.toLowerCase()) || null;
}

async function verifyCredentials(email, password) {
  const user = await findUserByEmail(email);
  if (!user || !user.passwordHash) {
    logTrace({
      stage: 'AUTH_CHK',
      flow: 'BACKEND -> AUTH',
      level: 'WARN',
      message: `Credential lookup failed for email=${email}`,
    });
    return null;
  }

  const isValid = await bcrypt.compare(password, user.passwordHash);
  logTrace({
    stage: 'AUTH_CHK',
    flow: 'BACKEND -> AUTH',
    level: isValid ? 'INFO' : 'WARN',
    message: `Credential verification for email=${email}: ${isValid ? 'MATCHED' : 'INVALID_PASSWORD'}`,
  });
  return isValid ? user : null;
}

async function verifyGoogleAuthorizationCode(code) {
  if (!googleClientId || !googleClientSecret) {
    logTrace({
      stage: 'OAUTH_ERR',
      flow: 'BACKEND -> GOOGLE',
      level: 'ERROR',
      message: 'Google OAuth attempted without GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET configured',
    });
    throw new AppError('Google login is not configured', 503);
  }

  try {
    logTrace({
      stage: 'OAUTH_REQ',
      flow: 'BACKEND -> GOOGLE',
      message: 'Exchanging Google authorization code for tokens (redirect_uri=postmessage)',
    });
    const { tokens } = await googleClient.getToken({
      code,
      redirect_uri: 'postmessage',
    });

    if (!tokens.id_token) {
      throw new AppError('Google did not return an ID token', 401);
    }

    const ticket = await googleClient.verifyIdToken({
      idToken: tokens.id_token,
      audience: googleClientId,
    });
    const payload = ticket.getPayload();

    if (!payload?.email || !payload.email_verified) {
      throw new AppError('Google account email is not verified', 401);
    }

    const user = await upsertGoogleUser({
      uid: payload.sub,
      email: payload.email,
      name: payload.name,
      avatar: payload.picture,
    });

    logTrace({
      stage: 'OAUTH_RES',
      flow: 'GOOGLE -> BACKEND',
      message: `Verified Google OAuth user id=${user.id} email=${user.email}`,
    });
    return user;
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    logTrace({
      stage: 'OAUTH_ERR',
      flow: 'GOOGLE -> BACKEND',
      level: 'ERROR',
      message: `Google token verification error: ${error.message}`,
    });
    throw new AppError('Invalid or expired Google authorization code', 401);
  }
}

function getUserById(userId) {
  return demoUsers.find((user) => user.id === userId) || null;
}

async function upsertGoogleUser({ uid, email, name, avatar }) {
  const normalizedEmail = email.trim().toLowerCase();
  const existing = await findUserByEmail(normalizedEmail);

  if (existing) {
    if (name) existing.name = name;
    if (avatar) existing.avatar = avatar;
    if (uid) existing.firebaseUid = uid;
    existing.provider = 'google';
    logTrace({
      stage: 'OAUTH_USER',
      flow: 'BACKEND -> AUTH',
      message: `Matched existing user id=${existing.id} email=${existing.email} via Firebase Google Sign-In`,
    });
    return existing;
  }

  const newUser = {
    id: uid || `google-${Date.now().toString(36)}`,
    name: name || normalizedEmail.split('@')[0],
    company: 'Google Account',
    email: normalizedEmail,
    avatar: avatar || '',
    provider: 'google',
    firebaseUid: uid || '',
  };
  demoUsers.push(newUser);
  logTrace({
    stage: 'OAUTH_USER',
    flow: 'BACKEND -> AUTH',
    message: `Provisioned Google user id=${newUser.id} email=${newUser.email}`,
  });
  return newUser;
}

function serializeUser(user) {
  if (!user) return null;

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    company: user.company || 'Export Logistics Pvt Ltd',
    avatar: user.avatar || '',
    provider: user.provider || 'local',
  };
}

module.exports = {
  demoUsers,
  findUserByEmail,
  verifyCredentials,
  verifyGoogleAuthorizationCode,
  getUserById,
  upsertGoogleUser,
  serializeUser,
};
