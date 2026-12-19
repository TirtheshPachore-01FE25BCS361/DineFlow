/**
 * File: public/js/config.js
 * Purpose: Configures the backend API base URL and Bearer token helpers so
 *          DineFlow works both locally on Express (localhost:5000) and when
 *          hosted statically on Vercel calling the Render Express API.
 */

(function () {
  var isLocal =
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1';

  // Update RENDER_API_URL below after deploying your backend service on Render
  var RENDER_API_URL = 'https://dineflow-ll1w.onrender.com';

  var apiBase = isLocal ? '' : RENDER_API_URL.replace(/\/+$/, '');

  window.DineFlowConfig = {
    API_BASE: apiBase,
    TOKEN_KEY: 'dineflow_token',

    apiUrl: function (path) {
      if (!path) return apiBase;
      if (path.indexOf('http://') === 0 || path.indexOf('https://') === 0) return path;
      return apiBase + path;
    },

    getToken: function () {
      try {
        return sessionStorage.getItem(this.TOKEN_KEY) || '';
      } catch (e) {
        return '';
      }
    },

    setToken: function (token) {
      try {
        if (token) {
          sessionStorage.setItem(this.TOKEN_KEY, token);
        } else {
          sessionStorage.removeItem(this.TOKEN_KEY);
        }
      } catch (e) {}
    },

    authHeaders: function (extra) {
      var headers = Object.assign({}, extra || {});
      var token = this.getToken();
      if (token && !headers.Authorization) {
        headers.Authorization = 'Bearer ' + token;
      }
      return headers;
    }
  };
})();
