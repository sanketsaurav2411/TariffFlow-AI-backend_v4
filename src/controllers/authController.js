const { signToken } = require('../lib/jwt');
const { AppError } = require('../lib/errors');
const { firebaseWebApiKey } = require('../config');
const { logTrace } = require('../lib/traceLogger');
const {
  verifyCredentials,
  getUserById,
  findUserByEmail,
  upsertGoogleUser,
  serializeUser,
} = require('../services/authService');

async function verifyGoogleIdToken(idToken, reqId = '-') {
  if (!idToken || !firebaseWebApiKey) {
    return null;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseWebApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
        signal: controller.signal,
      }
    );
    if (!response.ok) {
      logTrace({
        stage: 'OAUTH_WARN',
        flow: 'FIREBASE -> BACKEND',
        reqId,
        level: 'WARN',
        message: `Firebase ID token lookup returned HTTP ${response.status}`,
      });
      return null;
    }
    const payload = await response.json();
    const fbUser = Array.isArray(payload?.users) ? payload.users[0] : null;
    if (!fbUser?.email) {
      return null;
    }
    return {
      uid: fbUser.localId,
      email: fbUser.email,
      name: fbUser.displayName || '',
      avatar: fbUser.photoUrl || '',
    };
  } catch (err) {
    logTrace({
      stage: 'OAUTH_WARN',
      flow: 'FIREBASE -> BACKEND',
      reqId,
      level: 'WARN',
      message: `Firebase ID token verification fallback: ${err.message}`,
    });
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    const user = await verifyCredentials(email, password);

    if (!user) {
      return next(new AppError('Invalid email or password', 401));
    }

    const token = signToken({
      sub: user.id,
      email: user.email,
      name: user.name,
      company: user.company || 'Export Logistics Pvt Ltd',
      avatar: user.avatar || '',
      provider: user.provider || 'local',
    });

    return res.status(200).json({
      success: true,
      message: 'Login successful',
      data: {
        user: serializeUser(user),
        token,
      },
    });
  } catch (error) {
    return next(error);
  }
}

async function loginWithGoogle(req, res, next) {
  try {
    const { idToken } = req.body;
    let { uid, email, name, avatar } = req.body;

    if (idToken) {
      const verified = await verifyGoogleIdToken(idToken, req.requestId);
      if (verified) {
        uid = verified.uid || uid;
        email = verified.email || email;
        name = verified.name || name;
        avatar = verified.avatar || avatar;
      }
    }

    if (!email || typeof email !== 'string' || !email.includes('@')) {
      return next(new AppError('A valid Google account email is required', 400));
    }

    const user = await upsertGoogleUser({ uid, email, name, avatar });
    const token = signToken({
      sub: user.id,
      email: user.email,
      name: user.name,
      company: user.company || 'Google Account',
      avatar: user.avatar || '',
      provider: 'google',
    });

    return res.status(200).json({
      success: true,
      message: 'Login successful',
      data: {
        user: serializeUser(user),
        token,
      },
    });
  } catch (error) {
    return next(error);
  }
}

function logout(req, res) {
  return res.status(200).json({
    success: true,
    message: 'Logout successful',
  });
}

async function getMe(req, res) {
  let user = getUserById(req.user.sub);

  if (!user && req.user.email) {
    user = await findUserByEmail(req.user.email);
  }

  if (!user && req.user.sub && req.user.email) {
    user = {
      id: req.user.sub,
      name: req.user.name || req.user.email.split('@')[0],
      email: req.user.email,
      company: req.user.company || 'Export Logistics Pvt Ltd',
      avatar: req.user.avatar || '',
      provider: req.user.provider || 'local',
    };
  }

  if (!user) {
    return res.status(404).json({ success: false, message: 'User not found' });
  }

  return res.status(200).json({
    success: true,
    data: {
      user: serializeUser(user),
    },
  });
}

module.exports = {
  login,
  loginWithGoogle,
  googleLogin: loginWithGoogle,
  logout,
  getMe,
};
