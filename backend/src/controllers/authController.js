const { User } = require('../models');
const { generateAccessToken, generateRefreshToken, verifyRefreshToken } = require('../config/jwt');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');

const socialProviders = {
  google: {
    clientId: () => process.env.GOOGLE_CLIENT_ID,
    clientSecret: () => process.env.GOOGLE_CLIENT_SECRET,
  },
  facebook: {
    clientId: () => process.env.FACEBOOK_APP_ID,
    clientSecret: () => process.env.FACEBOOK_APP_SECRET,
  },
};

const callbackUrl = (provider) => {
  const backendUrl = process.env.BACKEND_URL || `http://localhost:${process.env.PORT || 5000}`;
  return `${backendUrl.replace(/\/$/, '')}/api/auth/${provider}/callback`;
};

const frontendUrl = () => (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/$/, '');

const redirectToLogin = (res, error) => {
  res.redirect(`${frontendUrl()}/login?oauth_error=${error}`);
};

const getCookie = (req, name) => {
  const cookie = req.headers.cookie?.split(';').map(value => value.trim())
    .find(value => value.startsWith(`${name}=`));
  return cookie ? cookie.slice(name.length + 1) : null;
};

const setOAuthStateCookie = (res, provider, state, clear = false) => {
  const cookieName = `oauth_state_${provider}`;
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${cookieName}=${clear ? '' : state}; HttpOnly; SameSite=Lax; Path=/api/auth/${provider}/callback; Max-Age=${clear ? 0 : 600}${secure}`);
};

const startSocialLogin = (provider) => (req, res) => {
  const config = socialProviders[provider];
  if (!config.clientId() || !config.clientSecret() || !process.env.JWT_SECRET) {
    return redirectToLogin(res, 'configuration');
  }

  const state = jwt.sign(
    { provider, nonce: crypto.randomBytes(16).toString('hex') },
    process.env.JWT_SECRET,
    { expiresIn: '10m', audience: 'social-login' }
  );
  setOAuthStateCookie(res, provider, state);

  const params = new URLSearchParams({
    client_id: config.clientId(),
    redirect_uri: callbackUrl(provider),
    response_type: 'code',
    state,
  });

  if (provider === 'google') {
    params.set('scope', 'openid email profile');
    params.set('prompt', 'select_account');
    return res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
  }

  params.set('scope', 'email,public_profile');
  return res.redirect(`https://www.facebook.com/v24.0/dialog/oauth?${params}`);
};

const exchangeGoogleCode = async (code) => {
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      redirect_uri: callbackUrl('google'),
      grant_type: 'authorization_code',
    }),
  });
  if (!response.ok) throw new Error('Google token exchange failed');
  const tokens = await response.json();

  const profileResponse = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
    headers: { Authorization: `Bearer ${tokens.access_token}` },
  });
  if (!profileResponse.ok) throw new Error('Google profile request failed');
  const profile = await profileResponse.json();
  if (!profile.verified_email || !profile.email) throw new Error('Google email is not verified');
  return { email: profile.email, name: profile.name, avatar: profile.picture };
};

const exchangeFacebookCode = async (code) => {
  const params = new URLSearchParams({
    client_id: process.env.FACEBOOK_APP_ID,
    client_secret: process.env.FACEBOOK_APP_SECRET,
    redirect_uri: callbackUrl('facebook'),
    code,
  });
  const tokenResponse = await fetch(`https://graph.facebook.com/v24.0/oauth/access_token?${params}`);
  if (!tokenResponse.ok) throw new Error('Facebook token exchange failed');
  const tokens = await tokenResponse.json();
  const profileParams = new URLSearchParams({
    fields: 'id,name,email,picture.type(large)',
    access_token: tokens.access_token,
  });
  const profileResponse = await fetch(`https://graph.facebook.com/me?${profileParams}`);
  if (!profileResponse.ok) throw new Error('Facebook profile request failed');
  const profile = await profileResponse.json();
  if (!profile.email) throw new Error('Facebook did not provide an email');
  return { email: profile.email, name: profile.name, avatar: profile.picture?.data?.url };
};

const completeSocialLogin = (provider) => async (req, res) => {
  setOAuthStateCookie(res, provider, '', true);
  try {
    const cookieState = getCookie(req, `oauth_state_${provider}`);
    const { state, code, error } = req.query;
    if (error || !code || !state || !cookieState || state !== cookieState) {
      return redirectToLogin(res, 'failed');
    }

    const decodedState = jwt.verify(state, process.env.JWT_SECRET, { audience: 'social-login' });
    if (decodedState.provider !== provider) return redirectToLogin(res, 'failed');

    const profile = provider === 'google'
      ? await exchangeGoogleCode(code)
      : await exchangeFacebookCode(code);
    const email = profile.email.trim().toLowerCase();
    let user = await User.findOne({ where: { email } });

    if (user && !user.is_active) return redirectToLogin(res, 'failed');
    if (!user) {
      user = await User.create({
        name: profile.name || email,
        email,
        password: crypto.randomBytes(32).toString('hex'),
        avatar: profile.avatar || null,
        role: 'student',
      });
    } else if (profile.avatar && !user.avatar) {
      await user.update({ avatar: profile.avatar });
    }

    const payload = { id: user.id, email: user.email, role: user.role, name: user.name };
    const accessToken = generateAccessToken(payload);
    const refreshToken = generateRefreshToken(payload);
    const redirectUrl = new URL(`${frontendUrl()}/oauth/callback`);
    redirectUrl.hash = new URLSearchParams({ accessToken, refreshToken }).toString();
    return res.redirect(redirectUrl.toString());
  } catch (err) {
    return redirectToLogin(res, 'failed');
  }
};

// POST /api/auth/register
const register = async (req, res, next) => {
  try {
    const { name, email, password, role } = req.body;
    
    const existing = await User.findOne({ where: { email } });
    if (existing) {
      return res.status(409).json({ success: false, message: 'Email đã được sử dụng' });
    }

    // Only allow student/lecturer registration; admin is manual
    const allowedRole = ['student', 'lecturer'].includes(role) ? role : 'student';
    
    const user = await User.create({ name, email, password, role: allowedRole });
    
    const payload = { id: user.id, email: user.email, role: user.role, name: user.name };
    const accessToken = generateAccessToken(payload);
    const refreshToken = generateRefreshToken(payload);

    res.status(201).json({
      success: true,
      message: 'Đăng ký thành công',
      data: { user: payload, accessToken, refreshToken },
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/auth/login
const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    
    const user = await User.findOne({ where: { email, is_active: true } });
    if (!user) {
      return res.status(401).json({ success: false, message: 'Email hoặc mật khẩu không đúng' });
    }

    const isValid = await user.validatePassword(password);
    if (!isValid) {
      return res.status(401).json({ success: false, message: 'Email hoặc mật khẩu không đúng' });
    }

    const payload = { id: user.id, email: user.email, role: user.role, name: user.name };
    const accessToken = generateAccessToken(payload);
    const refreshToken = generateRefreshToken(payload);

    res.json({
      success: true,
      message: 'Đăng nhập thành công',
      data: { user: payload, accessToken, refreshToken },
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/auth/refresh
const refresh = async (req, res, next) => {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) {
      return res.status(400).json({ success: false, message: 'Refresh token required' });
    }
    const decoded = verifyRefreshToken(refreshToken);
    const user = await User.findByPk(decoded.id);
    if (!user || !user.is_active) {
      return res.status(401).json({ success: false, message: 'Invalid refresh token' });
    }
    const payload = { id: user.id, email: user.email, role: user.role, name: user.name };
    const accessToken = generateAccessToken(payload);
    res.json({ success: true, data: { accessToken } });
  } catch (err) {
    return res.status(401).json({ success: false, message: 'Invalid or expired refresh token' });
  }
};

// GET /api/auth/me
const getMe = async (req, res, next) => {
  try {
    const user = await User.findByPk(req.user.id, {
      attributes: { exclude: ['password'] },
    });
    res.json({ success: true, data: user });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  register,
  login,
  refresh,
  getMe,
  startGoogleLogin: startSocialLogin('google'),
  completeGoogleLogin: completeSocialLogin('google'),
  startFacebookLogin: startSocialLogin('facebook'),
  completeFacebookLogin: completeSocialLogin('facebook'),
};
