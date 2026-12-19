/**
 * File: public/js/common.js
 * Purpose: Shared frontend helpers used across all four DineFlow dashboards
 *          (crisp SVG icons, toast notifications, confirmation modal, fetch
 *          API wrapper with 401 session-expiry handling, formatting, logout).
 */

window.DineFlow = (function () {
  var icons = {
    brand:
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2v0a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/></svg>',
    logout:
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>',
    printer:
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>'
  };

  function escapeHtml(text) {
    return String(text === null || text === undefined ? '' : text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatMoney(value) {
    return '₹' + Number(value || 0).toFixed(2);
  }

  function formatDateTime(value) {
    if (!value) return '-';
    return new Date(value).toLocaleString();
  }

  function formatStatus(status) {
    if (status === 'billed') return 'completed';
    return String(status || '').replace(/_/g, ' ');
  }

  function formatRoleLabel(role) {
    if (role === 'management') return 'Manager';
    if (role === 'admin') return 'Admin';
    if (role === 'waiter') return 'Waiter';
    if (role === 'billing') return 'Billing';
    return role;
  }

  /**
   * Displays both an inline page alert (if alertEl is provided) and a non-blocking toast.
   */
  function notify(alertEl, message, type) {
    var kind = type === 'success' ? 'success' : 'error';

    if (alertEl) {
      alertEl.textContent = message;
      alertEl.className = 'alert ' + (kind === 'success' ? 'alert-success' : 'alert-error');
    }

    var container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.className = 'toast-container no-print';
      document.body.appendChild(container);
    }

    var toast = document.createElement('div');
    toast.className = 'toast ' + (kind === 'success' ? 'toast-success' : 'toast-error');
    toast.textContent = message;
    container.appendChild(toast);

    setTimeout(function () {
      if (toast.parentNode) {
        toast.parentNode.removeChild(toast);
      }
    }, 3500);
  }

  function hideAlert(alertEl) {
    if (!alertEl) return;
    alertEl.className = 'alert hidden';
    alertEl.textContent = '';
  }

  /**
   * Opens a clean in-app confirmation modal (replaces native browser confirm()).
   */
  function confirmAction(title, message, onConfirm) {
    var existing = document.getElementById('app-confirm-modal');
    if (existing) existing.parentNode.removeChild(existing);

    var backdrop = document.createElement('div');
    backdrop.id = 'app-confirm-modal';
    backdrop.className = 'modal-backdrop no-print';
    backdrop.innerHTML =
      '<div class="modal-box modal-sm">' +
      '  <div class="modal-header">' +
      '    <h2>' + escapeHtml(title) + '</h2>' +
      '  </div>' +
      '  <p class="subtitle" style="margin-bottom:18px;">' + escapeHtml(message) + '</p>' +
      '  <div class="btn-row" style="justify-content:flex-end;">' +
      '    <button type="button" id="confirm-cancel-btn" class="btn btn-secondary">Cancel</button>' +
      '    <button type="button" id="confirm-ok-btn" class="btn btn-danger">Confirm</button>' +
      '  </div>' +
      '</div>';

    document.body.appendChild(backdrop);

    document.getElementById('confirm-cancel-btn').addEventListener('click', function () {
      backdrop.parentNode.removeChild(backdrop);
    });

    document.getElementById('confirm-ok-btn').addEventListener('click', function () {
      backdrop.parentNode.removeChild(backdrop);
      onConfirm();
    });
  }

  /**
   * Shared fetch() wrapper: redirects cleanly to login on 401 session expiry.
   */
  function api(url, options, callback) {
    var reqOpts = Object.assign({}, options || {});
    reqOpts.credentials = 'include';
    reqOpts.headers = window.DineFlowConfig.authHeaders(reqOpts.headers);

    fetch(window.DineFlowConfig.apiUrl(url), reqOpts)
      .then(function (response) {
        if (response.status === 401) {
          window.DineFlowConfig.setToken('');
          window.location.href = '/?expired=1';
          return null;
        }
        return response.json();
      })
      .then(function (result) {
        if (result) {
          callback(null, result);
        }
      })
      .catch(function () {
        callback('Could not reach the DineFlow server. Check that the backend API is running.', null);
      });
  }

  /**
   * Wires sidebar navigation tabs and calls `onTabChange(tabName)` on click.
   */
  function initNavigation(onTabChange) {
    var navButtons = document.querySelectorAll('.nav-btn');
    var tabPanels = document.querySelectorAll('.tab-panel');

    for (var i = 0; i < navButtons.length; i++) {
      navButtons[i].addEventListener('click', function () {
        var selected = this.getAttribute('data-tab');
        for (var j = 0; j < navButtons.length; j++) navButtons[j].classList.remove('active');
        for (var k = 0; k < tabPanels.length; k++) tabPanels[k].classList.add('hidden');
        this.classList.add('active');
        document.getElementById('tab-' + selected).classList.remove('hidden');
        if (onTabChange) onTabChange(selected);
      });
    }
  }

  /**
   * Renders topbar dashboard switcher links ONLY when logged-in role is `admin`.
   * Allows administrators to jump straight into Waiter, Billing, or Management.
   */
  function initAdminSwitcher(logoutBtn) {
    var topbar = logoutBtn ? logoutBtn.parentNode : null;
    if (!topbar) return;

    fetch(window.DineFlowConfig.apiUrl('/api/auth/me'), {
      credentials: 'include',
      headers: window.DineFlowConfig.authHeaders()
    })
      .then(function (response) {
        if (response.status === 401) {
          window.DineFlowConfig.setToken('');
          window.location.href = '/';
          return null;
        }
        if (!response.ok) return null;
        return response.json();
      })
      .then(function (result) {
        if (!result || !result.success || !result.data || !result.data.user) return;
        var allowedAttr = document.body.getAttribute('data-allowed-roles');
        if (allowedAttr) {
          var allowed = allowedAttr.split(',').map(function (s) { return s.trim(); });
          if (allowed.indexOf(result.data.user.role) === -1) {
            window.location.href = result.data.redirectTo || '/';
            return;
          }
        }
        if (result.data.user.role !== 'admin') return;
        if (document.getElementById('admin-dashboard-switcher')) return;

        var currentPath = window.location.pathname;
        var links = [
          { href: '/admin', label: 'Admin' },
          { href: '/waiter', label: 'Waiter' },
          { href: '/billing', label: 'Billing' },
          { href: '/management', label: 'Management' }
        ];

        var rightWrap = document.createElement('div');
        rightWrap.className = 'topbar-right';

        var nav = document.createElement('nav');
        nav.id = 'admin-dashboard-switcher';
        nav.className = 'admin-switcher';
        nav.setAttribute('aria-label', 'Admin dashboard switcher');

        for (var i = 0; i < links.length; i++) {
          var a = document.createElement('a');
          a.href = links[i].href;
          a.textContent = links[i].label;
          a.className = 'switcher-link' + (currentPath === links[i].href ? ' active' : '');
          nav.appendChild(a);
        }

        rightWrap.appendChild(nav);
        topbar.replaceChild(rightWrap, logoutBtn);
        rightWrap.appendChild(logoutBtn);
      })
      .catch(function () {});
  }

  /**
   * Wires the Logout button to POST /api/auth/logout and redirects to login.
   */
  function bindLogout(btnId) {
    var btn = document.getElementById(btnId || 'logout-btn');
    if (!btn) return;
    initAdminSwitcher(btn);
    btn.addEventListener('click', function () {
      fetch(window.DineFlowConfig.apiUrl('/api/auth/logout'), {
        method: 'POST',
        credentials: 'include',
        headers: window.DineFlowConfig.authHeaders()
      }).finally(function () {
        window.DineFlowConfig.setToken('');
        window.location.href = '/';
      });
    });
  }

  /**
   * Renders a clean empty-state table row across any column span.
   */
  function emptyTableRow(colSpan, title, hint) {
    return (
      '<tr><td colspan="' + colSpan + '">' +
      '  <div class="empty-state">' +
      '    <div class="empty-state-title">' + escapeHtml(title) + '</div>' +
      (hint ? '<div>' + escapeHtml(hint) + '</div>' : '') +
      '  </div>' +
      '</td></tr>'
    );
  }

  return {
    icons: icons,
    escapeHtml: escapeHtml,
    formatMoney: formatMoney,
    formatDateTime: formatDateTime,
    formatStatus: formatStatus,
    formatRoleLabel: formatRoleLabel,
    notify: notify,
    hideAlert: hideAlert,
    confirmAction: confirmAction,
    api: api,
    initNavigation: initNavigation,
    bindLogout: bindLogout,
    emptyTableRow: emptyTableRow
  };
})();
