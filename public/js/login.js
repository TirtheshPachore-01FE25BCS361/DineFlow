/**
 * File: public/js/login.js
 * Purpose: Client-side validation, session-expired notice, and login submission
 *          against POST /api/auth/login (Render backend + MongoDB Atlas).
 */

var loginForm = document.getElementById('login-form');
var usernameInput = document.getElementById('username');
var passwordInput = document.getElementById('password');
var messageBox = document.getElementById('login-message');
var loginButton = document.getElementById('login-btn');

function showMessage(text, type) {
  messageBox.textContent = text;
  messageBox.className = 'alert ' + (type === 'success' ? 'alert-success' : 'alert-error');
}

if (window.location.search.indexOf('expired=1') !== -1) {
  window.DineFlowConfig.setToken('');
  showMessage('Your session expired. Please sign in again.', 'error');
}

// Redirect automatically if a valid session cookie or Bearer token is already active
fetch(window.DineFlowConfig.apiUrl('/api/auth/me'), {
  credentials: 'include',
  headers: window.DineFlowConfig.authHeaders()
})
  .then(function (response) {
    if (!response.ok) return null;
    return response.json();
  })
  .then(function (result) {
    if (result && result.success && result.data && result.data.redirectTo) {
      window.location.href = result.data.redirectTo;
    }
  })
  .catch(function () {});

loginForm.addEventListener('submit', function (event) {
  event.preventDefault();

  var username = usernameInput.value.trim();
  var password = passwordInput.value;

  if (!username || !password) {
    showMessage('Please enter both username and password.', 'error');
    return;
  }

  loginButton.disabled = true;
  loginButton.textContent = 'Signing in...';

  fetch(window.DineFlowConfig.apiUrl('/api/auth/login'), {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: username, password: password })
  })
    .then(function (response) { return response.json(); })
    .then(function (result) {
      if (!result.success) {
        showMessage(result.message || 'Login failed.', 'error');
        loginButton.disabled = false;
        loginButton.textContent = 'Sign In';
        return;
      }

      if (result.data && result.data.token) {
        window.DineFlowConfig.setToken(result.data.token);
      }

      showMessage('Login successful. Opening dashboard...', 'success');
      window.location.href = result.data.redirectTo;
    })
    .catch(function () {
      showMessage('Could not connect to the DineFlow server.', 'error');
      loginButton.disabled = false;
      loginButton.textContent = 'Sign In';
    });
});
