const express = require('express');
const router = express.Router();
const {
  register,
  login,
  refresh,
  getMe,
  startGoogleLogin,
  completeGoogleLogin,
  startFacebookLogin,
  completeFacebookLogin,
} = require('../controllers/authController');
const { authenticate } = require('../middlewares/auth.middleware');

router.post('/register', register);
router.post('/login', login);
router.post('/refresh', refresh);
router.get('/google', startGoogleLogin);
router.get('/google/callback', completeGoogleLogin);
router.get('/facebook', startFacebookLogin);
router.get('/facebook/callback', completeFacebookLogin);
router.get('/me', authenticate, getMe);

module.exports = router;
