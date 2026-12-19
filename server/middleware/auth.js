/**
 * File: server/middleware/auth.js
 * Purpose: MongoDB-persisted session management (supports both Bearer tokens
 *          for Vercel->Render cross-origin calls and HttpOnly cookies),
 *          login rate limiting, and role-based access middleware.
 */

var crypto = require('crypto');
var models = require('../models');

var COOKIE_NAME = 'dineflow_sid';
var SESSION_TTL_MS = 8 * 60 * 60 * 1000;
var MAX_LOGIN_ATTEMPTS = 5;
var LOGIN_WINDOW_MS = 10 * 60 * 1000;

var loginAttempts = {}; // { key: { count, resetAt } }

function getDashboardUrl(role) {
  if (role === 'admin') return '/admin';
  if (role === 'waiter') return '/waiter';
  if (role === 'billing') return '/billing';
  if (role === 'management') return '/management';
  return '/';
}

function parseCookies(req) {
  var cookies = {};
  var header = req.headers.cookie;
  if (!header) return cookies;

  var pairs = header.split(';');
  for (var i = 0; i < pairs.length; i++) {
    var parts = pairs[i].split('=');
    var key = parts[0].trim();
    var value = parts.slice(1).join('=').trim();
    if (key) {
      try {
        cookies[key] = decodeURIComponent(value);
      } catch (e) {
        cookies[key] = value;
      }
    }
  }
  return cookies;
}

function extractSessionId(req) {
  var authHeader = req.headers.authorization;
  if (authHeader && authHeader.indexOf('Bearer ') === 0) {
    return authHeader.slice(7).trim();
  }
  var cookies = parseCookies(req);
  return cookies[COOKIE_NAME] || null;
}

function buildCookieString(req, value, maxAgeSeconds) {
  var isHttps = Boolean(req.secure || req.headers['x-forwarded-proto'] === 'https' || process.env.NODE_ENV === 'production');
  var parts = [
    COOKIE_NAME + '=' + encodeURIComponent(value),
    'Path=/',
    'HttpOnly',
    isHttps ? 'SameSite=None' : 'SameSite=Lax'
  ];

  if (typeof maxAgeSeconds === 'number') {
    parts.push('Max-Age=' + maxAgeSeconds);
  }
  if (isHttps) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

async function createSession(req, res, user) {
  var sessionId = crypto.randomBytes(24).toString('hex');
  var expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await models.Session.create({
    sessionId: sessionId,
    userId: user.id,
    username: user.username,
    role: user.role,
    expiresAt: expiresAt
  });

  res.setHeader('Set-Cookie', buildCookieString(req, sessionId, Math.floor(SESSION_TTL_MS / 1000)));
  return { sessionId: sessionId, expiresAt: expiresAt.getTime() };
}

async function getSessionUser(req) {
  var sessionId = extractSessionId(req);
  if (!sessionId) return null;

  var session = await models.Session.findOne({ sessionId: sessionId }).lean();
  if (!session) return null;

  if (Date.now() > new Date(session.expiresAt).getTime()) {
    await models.Session.deleteOne({ sessionId: sessionId });
    return null;
  }

  return {
    id: session.userId,
    username: session.username,
    role: session.role,
    expiresAt: new Date(session.expiresAt).getTime()
  };
}

async function destroySession(req, res) {
  var sessionId = extractSessionId(req);
  if (sessionId) {
    await models.Session.deleteOne({ sessionId: sessionId });
  }
  res.setHeader('Set-Cookie', buildCookieString(req, '', 0));
}

async function destroyUserSessions(userId) {
  await models.Session.deleteMany({ userId: Number(userId) });
}

setInterval(function () {
  var now = Date.now();
  var rKeys = Object.keys(loginAttempts);
  for (var j = 0; j < rKeys.length; j++) {
    if (loginAttempts[rKeys[j]].resetAt <= now) {
      delete loginAttempts[rKeys[j]];
    }
  }
}, 5 * 60 * 1000).unref();

function getRateLimitKey(req, username) {
  var ip = req.ip || (req.connection && req.connection.remoteAddress) || 'local';
  return ip + '|' + String(username || '').toLowerCase();
}

function checkLoginRateLimit(req, username) {
  var key = getRateLimitKey(req, username);
  var record = loginAttempts[key];
  if (!record) return { blocked: false };

  if (Date.now() > record.resetAt) {
    delete loginAttempts[key];
    return { blocked: false };
  }

  if (record.count >= MAX_LOGIN_ATTEMPTS) {
    var minutesLeft = Math.ceil((record.resetAt - Date.now()) / 60000);
    return { blocked: true, minutesLeft: minutesLeft };
  }
  return { blocked: false };
}

function recordFailedLogin(req, username) {
  var key = getRateLimitKey(req, username);
  var now = Date.now();
  if (!loginAttempts[key] || loginAttempts[key].resetAt <= now) {
    loginAttempts[key] = { count: 1, resetAt: now + LOGIN_WINDOW_MS };
  } else {
    loginAttempts[key].count += 1;
  }
}

function clearLoginFailures(req, username) {
  var key = getRateLimitKey(req, username);
  if (loginAttempts[key]) {
    delete loginAttempts[key];
  }
}

async function requireApiAuth(req, res, next) {
  try {
    var user = await getSessionUser(req);
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Your session is missing or has expired. Please log in.'
      });
    }
    req.currentUser = user;
    next();
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Session verification failed.' });
  }
}

function requireApiRole(allowedRoles) {
  return async function (req, res, next) {
    try {
      var user = await getSessionUser(req);
      if (!user) {
        return res.status(401).json({
          success: false,
          message: 'Your session is missing or has expired. Please log in.'
        });
      }
      if (allowedRoles.indexOf(user.role) === -1) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. You do not have permission for this action.'
        });
      }
      req.currentUser = user;
      next();
    } catch (err) {
      return res.status(500).json({ success: false, message: 'Authorization check failed.' });
    }
  };
}

function requirePageRole(allowedRoles) {
  var roles = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];

  return async function (req, res, next) {
    try {
      var user = await getSessionUser(req);
      if (!user) {
        return res.redirect('/');
      }
      if (roles.indexOf(user.role) === -1) {
        var homeUrl = getDashboardUrl(user.role);
        return res.status(403).send(
          '<!DOCTYPE html>' +
          '<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">' +
          '<title>Access Denied | DineFlow</title>' +
          '<link rel="stylesheet" href="/css/main.css">' +
          '<link rel="stylesheet" href="/css/components.css"></head>' +
          '<body><main class="auth-wrapper"><section class="card auth-card">' +
          '<span class="badge badge-danger">403 Forbidden</span>' +
          '<h1 style="margin-top:12px;">Access Denied</h1>' +
          '<p class="subtitle">Your account role does not have permission to open this dashboard.</p>' +
          '<a class="btn btn-primary btn-full" href="' + homeUrl + '">Return to My Dashboard</a>' +
          '</section></main></body></html>'
        );
      }
      req.currentUser = user;
      next();
    } catch (err) {
      return res.redirect('/');
    }
  };
}

module.exports = {
  getDashboardUrl: getDashboardUrl,
  createSession: createSession,
  getSessionUser: getSessionUser,
  destroySession: destroySession,
  destroyUserSessions: destroyUserSessions,
  checkLoginRateLimit: checkLoginRateLimit,
  recordFailedLogin: recordFailedLogin,
  clearLoginFailures: clearLoginFailures,
  requireApiAuth: requireApiAuth,
  requireApiRole: requireApiRole,
  requirePageRole: requirePageRole
};
