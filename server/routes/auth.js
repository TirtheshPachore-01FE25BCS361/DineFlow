/**
 * File: server/routes/auth.js
 * Purpose: Authentication routes backed by MongoDB (`users` & `sessions`).
 */

var express = require('express');
var bcrypt = require('bcryptjs');
var models = require('../models');
var auth = require('../middleware/auth');

var router = express.Router();

router.post('/login', async function (req, res) {
  try {
    var username = req.body.username ? String(req.body.username).trim() : '';
    var password = req.body.password ? String(req.body.password) : '';

    if (!username || !password) {
      return res.status(400).json({
        success: false,
        message: 'Username and password are required.'
      });
    }

    var rateCheck = auth.checkLoginRateLimit(req, username);
    if (rateCheck.blocked) {
      return res.status(429).json({
        success: false,
        message: 'Too many failed login attempts. Try again in ' + rateCheck.minutesLeft + ' minute(s).'
      });
    }

    var user = await models.User.findOne({ username: username }).lean();
    if (!user) {
      auth.recordFailedLogin(req, username);
      return res.status(401).json({
        success: false,
        message: 'Invalid username or password.'
      });
    }

    if (!user.is_active) {
      return res.status(403).json({
        success: false,
        message: 'This staff account is inactive. Contact an administrator.'
      });
    }

    var isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      auth.recordFailedLogin(req, username);
      return res.status(401).json({
        success: false,
        message: 'Invalid username or password.'
      });
    }

    auth.clearLoginFailures(req, username);
    var session = await auth.createSession(req, res, user);

    res.status(200).json({
      success: true,
      message: 'Login successful.',
      data: {
        user: {
          id: user.id,
          username: user.username,
          role: user.role
        },
        token: session.sessionId,
        redirectTo: auth.getDashboardUrl(user.role)
      }
    });
  } catch (err) {
    console.error('Login error:', err.message);
    res.status(500).json({ success: false, message: 'Database error while verifying login.' });
  }
});

router.get('/me', auth.requireApiAuth, function (req, res) {
  res.status(200).json({
    success: true,
    data: {
      user: {
        id: req.currentUser.id,
        username: req.currentUser.username,
        role: req.currentUser.role
      },
      expiresAt: req.currentUser.expiresAt,
      redirectTo: auth.getDashboardUrl(req.currentUser.role)
    }
  });
});

router.post('/change-password', auth.requireApiAuth, async function (req, res) {
  try {
    var currentPassword = req.body.current_password ? String(req.body.current_password) : '';
    var newPassword = req.body.new_password ? String(req.body.new_password) : '';

    if (!currentPassword || !newPassword || newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Current password and a new password (at least 6 characters) are required.'
      });
    }

    var user = await models.User.findOne({ id: req.currentUser.id });
    if (!user) {
      return res.status(500).json({ success: false, message: 'Failed to load account.' });
    }

    var isMatch = await bcrypt.compare(currentPassword, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Current password is incorrect.' });
    }

    user.password_hash = await bcrypt.hash(newPassword, 10);
    await user.save();

    res.status(200).json({ success: true, message: 'Your password has been updated.' });
  } catch (err) {
    console.error('Change password error:', err.message);
    res.status(500).json({ success: false, message: 'Failed to save new password.' });
  }
});

router.post('/logout', async function (req, res) {
  try {
    await auth.destroySession(req, res);
    res.status(200).json({ success: true, message: 'Logged out successfully.' });
  } catch (err) {
    res.status(200).json({ success: true, message: 'Logged out.' });
  }
});

module.exports = router;
