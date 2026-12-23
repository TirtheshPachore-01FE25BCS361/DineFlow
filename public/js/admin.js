/**
 * File: public/js/admin.js
 * Purpose: Frontend logic for the Admin Dashboard (Overview, Staff CRUD,
 *          Categories CRUD, Menu CRUD, Areas & Tables CRUD, Orders,
 *          Reservations, and Restaurant Settings).
 */

var alertBox = document.getElementById('admin-alert');

var staffRecords = [];
var categoryRecords = [];
var menuRecords = [];
var areaRecords = [];
var tableRecords = [];
var orderRecords = [];
var attendanceRecords = [];

DineFlow.bindLogout('logout-btn');
DineFlow.initNavigation(function (tab) {
  DineFlow.hideAlert(alertBox);
  if (tab === 'overview') loadOverview();
  if (tab === 'staff') loadStaffList();
  if (tab === 'waiter-attendance') { resetAttendanceForm(); loadWaiterAttendance(); }
  if (tab === 'categories') loadCategories();
  if (tab === 'menu') { loadCategories(); loadMenuItems(); }
  if (tab === 'tables') { loadAreas(); loadTables(); }
  if (tab === 'orders') loadOrders();
  if (tab === 'reservations') loadReservations();
  if (tab === 'settings') loadSettings();
});

// -----------------------------------------------------------------------------
// 1. OVERVIEW
// -----------------------------------------------------------------------------
function loadOverview() {
  DineFlow.api('/api/admin/overview', null, function (err, res) {
    if (err || !res.success) {
      DineFlow.notify(alertBox, err || res.message, 'error');
      return;
    }
    var d = res.data;
    document.getElementById('stat-employees').textContent = d.totalEmployees;
    document.getElementById('stat-categories').textContent = d.totalCategories;
    document.getElementById('stat-menu').textContent = d.totalMenuItems;
    document.getElementById('stat-tables').textContent = d.totalTables;
    document.getElementById('stat-available').textContent = d.availableTables;
    document.getElementById('stat-occupied').textContent = d.occupiedTables;
    document.getElementById('stat-orders').textContent = d.totalOrders;
    document.getElementById('stat-active-orders').textContent = d.activeOrders;
    document.getElementById('stat-reservations').textContent = d.totalReservations;
    document.getElementById('stat-today-revenue').textContent = DineFlow.formatMoney(d.todayRevenue);
    document.getElementById('stat-month-revenue').textContent = DineFlow.formatMoney(d.monthlyRevenue);
  });
}

document.getElementById('refresh-overview-btn').addEventListener('click', loadOverview);

// -----------------------------------------------------------------------------
// 2. STAFF ACCOUNT MANAGEMENT
// -----------------------------------------------------------------------------
var staffForm = document.getElementById('staff-form');
var staffIdInput = document.getElementById('staff-id');
var staffNameInput = document.getElementById('staff-name');
var staffUsernameInput = document.getElementById('staff-username');
var staffPasswordGroup = document.getElementById('staff-password-group');
var staffPasswordInput = document.getElementById('staff-password');
var staffRoleSelect = document.getElementById('staff-role');
var staffFormTitle = document.getElementById('staff-form-title');
var staffSubmitBtn = document.getElementById('staff-submit-btn');
var staffCancelBtn = document.getElementById('staff-cancel-btn');
var staffTableBody = document.getElementById('staff-table-body');
var passwordPanel = document.getElementById('password-panel');
var passwordPanelTitle = document.getElementById('password-panel-title');
var passwordForm = document.getElementById('password-form');
var pwStaffIdInput = document.getElementById('pw-staff-id');
var newPasswordInput = document.getElementById('new-password');

function resetStaffForm() {
  staffIdInput.value = '';
  staffForm.reset();
  staffFormTitle.textContent = 'Add New Employee';
  staffSubmitBtn.textContent = 'Create Employee';
  staffPasswordGroup.classList.remove('hidden');
  staffPasswordInput.required = true;
  staffCancelBtn.classList.add('hidden');
}

function loadStaffList() {
  staffTableBody.innerHTML = '<tr><td colspan="6" class="text-muted">Loading staff accounts...</td></tr>';
  DineFlow.api('/api/admin/staff', null, function (err, res) {
    if (err || !res.success) {
      DineFlow.notify(alertBox, err || res.message, 'error');
      return;
    }
    staffRecords = res.data || [];
    if (staffRecords.length === 0) {
      staffTableBody.innerHTML = DineFlow.emptyTableRow(6, 'No employees have been added.', 'Use the form to add staff accounts.');
      return;
    }

    var html = '';
    for (var i = 0; i < staffRecords.length; i++) {
      var u = staffRecords[i];
      var active = Boolean(u.is_active);
      var statusBadge = active
        ? '<span class="badge badge-active">Active</span>'
        : '<span class="badge badge-inactive">Inactive</span>';
      var toggleBtn = active
        ? '<button type="button" class="btn btn-secondary btn-sm" onclick="toggleStaffStatus(' + u.id + ', false)">Deactivate</button>'
        : '<button type="button" class="btn btn-success btn-sm" onclick="toggleStaffStatus(' + u.id + ', true)">Activate</button>';

      html +=
        '<tr>' +
        '<td>' + u.id + '</td>' +
        '<td>' + DineFlow.escapeHtml(u.name) + '</td>' +
        '<td>' + DineFlow.escapeHtml(u.username) + '</td>' +
        '<td><span class="badge badge-role">' + DineFlow.escapeHtml(DineFlow.formatRoleLabel(u.role)) + '</span></td>' +
        '<td>' + statusBadge + '</td>' +
        '<td><div class="btn-row">' +
        '<button type="button" class="btn btn-secondary btn-sm" onclick="startEditStaff(' + u.id + ')">Edit</button>' +
        '<button type="button" class="btn btn-secondary btn-sm" onclick="openPasswordPanel(' + u.id + ')">Password</button>' +
        toggleBtn +
        '<button type="button" class="btn btn-danger btn-sm" onclick="deleteStaff(' + u.id + ')">Delete</button>' +
        '</div></td>' +
        '</tr>';
    }
    staffTableBody.innerHTML = html;
  });
}

function startEditStaff(id) {
  for (var i = 0; i < staffRecords.length; i++) {
    if (staffRecords[i].id === id) {
      var u = staffRecords[i];
      staffIdInput.value = u.id;
      staffNameInput.value = u.name;
      staffUsernameInput.value = u.username;
      staffRoleSelect.value = u.role;
      staffPasswordGroup.classList.add('hidden');
      staffPasswordInput.required = false;
      staffFormTitle.textContent = 'Edit Employee #' + u.id;
      staffSubmitBtn.textContent = 'Save Changes';
      staffCancelBtn.classList.remove('hidden');
      DineFlow.hideAlert(alertBox);
      break;
    }
  }
}

function openPasswordPanel(id) {
  for (var i = 0; i < staffRecords.length; i++) {
    if (staffRecords[i].id === id) {
      pwStaffIdInput.value = id;
      newPasswordInput.value = '';
      passwordPanelTitle.textContent = 'Change Password for ' + staffRecords[i].username;
      passwordPanel.classList.remove('hidden');
      newPasswordInput.focus();
      break;
    }
  }
}

function toggleStaffStatus(id, nextActive) {
  var actionLabel = nextActive ? 'Activate' : 'Deactivate';
  DineFlow.confirmAction(
    actionLabel + ' Staff Account',
    'Are you sure you want to ' + actionLabel.toLowerCase() + ' this staff account?',
    function () {
      DineFlow.api(
        '/api/admin/staff/' + id + '/status',
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ is_active: nextActive })
        },
        function (err, res) {
          if (err || !res.success) {
            DineFlow.notify(alertBox, err || res.message, 'error');
            return;
          }
          DineFlow.notify(alertBox, res.message, 'success');
          loadStaffList();
          loadOverview();
        }
      );
    }
  );
}

function deleteStaff(id) {
  DineFlow.confirmAction(
    'Delete Staff Account',
    'Are you sure you want to permanently delete this staff account? This cannot be undone.',
    function () {
      DineFlow.api('/api/admin/staff/' + id, { method: 'DELETE' }, function (err, res) {
        if (err || !res.success) {
          DineFlow.notify(alertBox, err || res.message, 'error');
          return;
        }
        DineFlow.notify(alertBox, res.message, 'success');
        if (Number(staffIdInput.value) === id) resetStaffForm();
        loadStaffList();
        loadOverview();
      });
    }
  );
}

staffForm.addEventListener('submit', function (event) {
  event.preventDefault();
  DineFlow.hideAlert(alertBox);

  var id = staffIdInput.value;
  var name = staffNameInput.value.trim();
  var username = staffUsernameInput.value.trim();
  var password = staffPasswordInput.value;
  var role = staffRoleSelect.value;

  if (!name || !username || !role) {
    DineFlow.notify(alertBox, 'Name, username, and role are required.', 'error');
    return;
  }

  if (!id) {
    if (!password || password.length < 6) {
      DineFlow.notify(alertBox, 'Initial password must be at least 6 characters.', 'error');
      return;
    }
    DineFlow.api(
      '/api/admin/staff',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name, username: username, password: password, role: role })
      },
      function (err, res) {
        if (err || !res.success) {
          DineFlow.notify(alertBox, err || res.message, 'error');
          return;
        }
        DineFlow.notify(alertBox, res.message, 'success');
        resetStaffForm();
        loadStaffList();
        loadOverview();
      }
    );
  } else {
    DineFlow.api(
      '/api/admin/staff/' + id,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name, username: username, role: role })
      },
      function (err, res) {
        if (err || !res.success) {
          DineFlow.notify(alertBox, err || res.message, 'error');
          return;
        }
        DineFlow.notify(alertBox, res.message, 'success');
        resetStaffForm();
        loadStaffList();
      }
    );
  }
});

staffCancelBtn.addEventListener('click', resetStaffForm);
document.getElementById('refresh-staff-btn').addEventListener('click', loadStaffList);

passwordForm.addEventListener('submit', function (event) {
  event.preventDefault();
  var id = pwStaffIdInput.value;
  var pw = newPasswordInput.value;
  if (!pw || pw.length < 6) {
    DineFlow.notify(alertBox, 'New password must be at least 6 characters.', 'error');
    return;
  }
  DineFlow.api(
    '/api/admin/staff/' + id + '/password',
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: pw })
    },
    function (err, res) {
      if (err || !res.success) {
        DineFlow.notify(alertBox, err || res.message, 'error');
        return;
      }
      DineFlow.notify(alertBox, res.message, 'success');
      passwordPanel.classList.add('hidden');
      newPasswordInput.value = '';
    }
  );
});

document.getElementById('pw-cancel-btn').addEventListener('click', function () {
  passwordPanel.classList.add('hidden');
});

// -----------------------------------------------------------------------------
// 3. CATEGORY MANAGEMENT
// -----------------------------------------------------------------------------
var catForm = document.getElementById('cat-form');
var catIdInput = document.getElementById('cat-id');
var catNameInput = document.getElementById('cat-name');
var catDescInput = document.getElementById('cat-desc');
var catFormTitle = document.getElementById('cat-form-title');
var catSubmitBtn = document.getElementById('cat-submit-btn');
var catCancelBtn = document.getElementById('cat-cancel-btn');
var catTableBody = document.getElementById('cat-table-body');

function resetCatForm() {
  catIdInput.value = '';
  catForm.reset();
  catFormTitle.textContent = 'Add Category';
  catSubmitBtn.textContent = 'Add Category';
  catCancelBtn.classList.add('hidden');
}

function populateCategorySelects() {
  var menuCat = document.getElementById('menu-category');
  var filterCat = document.getElementById('menu-filter-cat');
  var currentFilter = filterCat.value;

  var options = '<option value="">Select category</option>';
  var filterOptions = '<option value="">All Categories</option>';
  for (var i = 0; i < categoryRecords.length; i++) {
    var c = categoryRecords[i];
    options += '<option value="' + c.id + '">' + DineFlow.escapeHtml(c.name) + '</option>';
    filterOptions += '<option value="' + c.id + '">' + DineFlow.escapeHtml(c.name) + '</option>';
  }
  menuCat.innerHTML = options;
  filterCat.innerHTML = filterOptions;
  filterCat.value = currentFilter;
}

function loadCategories() {
  catTableBody.innerHTML = '<tr><td colspan="5" class="text-muted">Loading categories...</td></tr>';
  DineFlow.api('/api/admin/categories', null, function (err, res) {
    if (err || !res.success) {
      DineFlow.notify(alertBox, err || res.message, 'error');
      return;
    }
    categoryRecords = res.data || [];
    populateCategorySelects();

    if (categoryRecords.length === 0) {
      catTableBody.innerHTML = DineFlow.emptyTableRow(5, 'No categories have been added.', 'Create your first food category using the form.');
      return;
    }

    var html = '';
    for (var i = 0; i < categoryRecords.length; i++) {
      var c = categoryRecords[i];
      html +=
        '<tr>' +
        '<td>' + c.id + '</td>' +
        '<td>' + DineFlow.escapeHtml(c.name) + '</td>' +
        '<td>' + DineFlow.escapeHtml(c.description || '-') + '</td>' +
        '<td>' + c.item_count + '</td>' +
        '<td><div class="btn-row">' +
        '<button type="button" class="btn btn-secondary btn-sm" onclick="startEditCategory(' + c.id + ')">Edit</button>' +
        '<button type="button" class="btn btn-danger btn-sm" onclick="deleteCategory(' + c.id + ')">Delete</button>' +
        '</div></td>' +
        '</tr>';
    }
    catTableBody.innerHTML = html;
  });
}

function startEditCategory(id) {
  for (var i = 0; i < categoryRecords.length; i++) {
    if (categoryRecords[i].id === id) {
      catIdInput.value = id;
      catNameInput.value = categoryRecords[i].name;
      catDescInput.value = categoryRecords[i].description || '';
      catFormTitle.textContent = 'Edit Category #' + id;
      catSubmitBtn.textContent = 'Save Changes';
      catCancelBtn.classList.remove('hidden');
      break;
    }
  }
}

function deleteCategory(id) {
  DineFlow.confirmAction(
    'Delete Category',
    'Delete this food category? Categories that still contain menu items cannot be removed.',
    function () {
      DineFlow.api('/api/admin/categories/' + id, { method: 'DELETE' }, function (err, res) {
        if (err || !res.success) {
          DineFlow.notify(alertBox, err || res.message, 'error');
          return;
        }
        DineFlow.notify(alertBox, res.message, 'success');
        loadCategories();
        loadOverview();
      });
    }
  );
}

catForm.addEventListener('submit', function (event) {
  event.preventDefault();
  DineFlow.hideAlert(alertBox);
  var id = catIdInput.value;
  var name = catNameInput.value.trim();
  var description = catDescInput.value.trim();

  if (!name) {
    DineFlow.notify(alertBox, 'Category name is required.', 'error');
    return;
  }

  var url = id ? '/api/admin/categories/' + id : '/api/admin/categories';
  var method = id ? 'PUT' : 'POST';

  DineFlow.api(
    url,
    {
      method: method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: name, description: description })
    },
    function (err, res) {
      if (err || !res.success) {
        DineFlow.notify(alertBox, err || res.message, 'error');
        return;
      }
      DineFlow.notify(alertBox, res.message, 'success');
      resetCatForm();
      loadCategories();
      loadOverview();
    }
  );
});

catCancelBtn.addEventListener('click', resetCatForm);
document.getElementById('refresh-cat-btn').addEventListener('click', loadCategories);

// -----------------------------------------------------------------------------
// 4. MENU ITEMS
// -----------------------------------------------------------------------------
var menuForm = document.getElementById('menu-form');
var menuIdInput = document.getElementById('menu-id');
var menuCategorySelect = document.getElementById('menu-category');
var menuNameInput = document.getElementById('menu-name');
var menuPriceInput = document.getElementById('menu-price');
var menuAvailCheckbox = document.getElementById('menu-available');
var menuFormTitle = document.getElementById('menu-form-title');
var menuSubmitBtn = document.getElementById('menu-submit-btn');
var menuCancelBtn = document.getElementById('menu-cancel-btn');
var menuTableBody = document.getElementById('menu-table-body');
var menuSearchInput = document.getElementById('menu-search');
var menuFilterCat = document.getElementById('menu-filter-cat');

function resetMenuForm() {
  menuIdInput.value = '';
  menuForm.reset();
  menuAvailCheckbox.checked = true;
  menuFormTitle.textContent = 'Add Menu Item';
  menuSubmitBtn.textContent = 'Add Menu Item';
  menuCancelBtn.classList.add('hidden');
}

function renderMenuTable() {
  var search = menuSearchInput.value.trim().toLowerCase();
  var catFilter = menuFilterCat.value;

  var filtered = [];
  for (var i = 0; i < menuRecords.length; i++) {
    var item = menuRecords[i];
    if (catFilter && String(item.category_id) !== catFilter) continue;
    if (search && item.name.toLowerCase().indexOf(search) === -1) continue;
    filtered.push(item);
  }

  if (menuRecords.length === 0) {
    menuTableBody.innerHTML = DineFlow.emptyTableRow(6, 'Your menu is currently empty.', 'Add dishes on the left to build your restaurant menu.');
    return;
  }
  if (filtered.length === 0) {
    menuTableBody.innerHTML = DineFlow.emptyTableRow(6, 'No matching menu items found.', 'Try clearing your search or category filter.');
    return;
  }

  var html = '';
  for (var j = 0; j < filtered.length; j++) {
    var m = filtered[j];
    var availBadge = m.is_available
      ? '<span class="badge badge-active">Available</span>'
      : '<span class="badge badge-inactive">Unavailable</span>';

    html +=
      '<tr>' +
      '<td>' + m.id + '</td>' +
      '<td>' + DineFlow.escapeHtml(m.name) + '</td>' +
      '<td>' + DineFlow.escapeHtml(m.category_name) + '</td>' +
      '<td>' + DineFlow.formatMoney(m.price) + '</td>' +
      '<td>' + availBadge + '</td>' +
      '<td><div class="btn-row">' +
      '<button type="button" class="btn btn-secondary btn-sm" onclick="startEditMenu(' + m.id + ')">Edit</button>' +
      '<button type="button" class="btn btn-danger btn-sm" onclick="deleteMenuItem(' + m.id + ')">Delete</button>' +
      '</div></td>' +
      '</tr>';
  }
  menuTableBody.innerHTML = html;
}

function loadMenuItems() {
  menuTableBody.innerHTML = '<tr><td colspan="6" class="text-muted">Loading menu items...</td></tr>';
  DineFlow.api('/api/admin/menu', null, function (err, res) {
    if (err || !res.success) {
      DineFlow.notify(alertBox, err || res.message, 'error');
      return;
    }
    menuRecords = res.data || [];
    renderMenuTable();
  });
}

function startEditMenu(id) {
  for (var i = 0; i < menuRecords.length; i++) {
    if (menuRecords[i].id === id) {
      var m = menuRecords[i];
      menuIdInput.value = m.id;
      menuCategorySelect.value = m.category_id;
      menuNameInput.value = m.name;
      menuPriceInput.value = Number(m.price).toFixed(2);
      menuAvailCheckbox.checked = Boolean(m.is_available);
      menuFormTitle.textContent = 'Edit Menu Item #' + m.id;
      menuSubmitBtn.textContent = 'Save Changes';
      menuCancelBtn.classList.remove('hidden');
      break;
    }
  }
}

function deleteMenuItem(id) {
  DineFlow.confirmAction(
    'Delete Menu Item',
    'Are you sure you want to delete this dish? Dishes used in past orders cannot be deleted (mark them unavailable instead).',
    function () {
      DineFlow.api('/api/admin/menu/' + id, { method: 'DELETE' }, function (err, res) {
        if (err || !res.success) {
          DineFlow.notify(alertBox, err || res.message, 'error');
          return;
        }
        DineFlow.notify(alertBox, res.message, 'success');
        loadMenuItems();
        loadOverview();
      });
    }
  );
}

menuForm.addEventListener('submit', function (event) {
  event.preventDefault();
  DineFlow.hideAlert(alertBox);

  var id = menuIdInput.value;
  var categoryId = menuCategorySelect.value;
  var name = menuNameInput.value.trim();
  var price = Number(menuPriceInput.value);

  if (!categoryId || !name || isNaN(price) || price < 0) {
    DineFlow.notify(alertBox, 'Please select a category and enter a valid dish name and price.', 'error');
    return;
  }

  var url = id ? '/api/admin/menu/' + id : '/api/admin/menu';
  var method = id ? 'PUT' : 'POST';

  DineFlow.api(
    url,
    {
      method: method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        category_id: Number(categoryId),
        name: name,
        price: price,
        is_available: menuAvailCheckbox.checked
      })
    },
    function (err, res) {
      if (err || !res.success) {
        DineFlow.notify(alertBox, err || res.message, 'error');
        return;
      }
      DineFlow.notify(alertBox, res.message, 'success');
      resetMenuForm();
      loadMenuItems();
      loadOverview();
    }
  );
});

menuCancelBtn.addEventListener('click', resetMenuForm);
menuSearchInput.addEventListener('input', renderMenuTable);
menuFilterCat.addEventListener('change', renderMenuTable);

// -----------------------------------------------------------------------------
// 5. SEATING AREAS & TABLES
// -----------------------------------------------------------------------------
var areaForm = document.getElementById('area-form');
var areaIdInput = document.getElementById('area-id');
var areaNameInput = document.getElementById('area-name');
var areaDescInput = document.getElementById('area-desc');
var areaActiveCheckbox = document.getElementById('area-active');
var areaFormTitle = document.getElementById('area-form-title');
var areaSubmitBtn = document.getElementById('area-submit-btn');
var areaCancelBtn = document.getElementById('area-cancel-btn');
var areaTableBody = document.getElementById('area-table-body');

var tableForm = document.getElementById('table-form');
var tableIdInput = document.getElementById('table-id');
var tableAreaSelect = document.getElementById('table-area');
var tableNumberInput = document.getElementById('table-number');
var tableCapacityInput = document.getElementById('table-capacity');
var tableStatusSelect = document.getElementById('table-status');
var tableFormTitle = document.getElementById('table-form-title');
var tableSubmitBtn = document.getElementById('table-submit-btn');
var tableCancelBtn = document.getElementById('table-cancel-btn');
var tablesTableBody = document.getElementById('tables-table-body');

function resetAreaForm() {
  areaIdInput.value = '';
  areaForm.reset();
  areaActiveCheckbox.checked = true;
  areaFormTitle.textContent = 'Add Seating Area';
  areaSubmitBtn.textContent = 'Add Area';
  areaCancelBtn.classList.add('hidden');
}

function resetTableForm() {
  tableIdInput.value = '';
  tableForm.reset();
  tableStatusSelect.value = 'available';
  tableFormTitle.textContent = 'Add Dining Table';
  tableSubmitBtn.textContent = 'Add Table';
  tableCancelBtn.classList.add('hidden');
}

function loadAreas() {
  DineFlow.api('/api/admin/areas', null, function (err, res) {
    if (err || !res.success) {
      DineFlow.notify(alertBox, err || res.message, 'error');
      return;
    }
    areaRecords = res.data || [];

    var areaOpts = '<option value="">Select area</option>';
    for (var i = 0; i < areaRecords.length; i++) {
      areaOpts += '<option value="' + areaRecords[i].id + '">' + DineFlow.escapeHtml(areaRecords[i].name) + '</option>';
    }
    tableAreaSelect.innerHTML = areaOpts;

    if (areaRecords.length === 0) {
      areaTableBody.innerHTML = DineFlow.emptyTableRow(4, 'No seating areas configured.', 'Add an area such as Ground Floor or Rooftop.');
      return;
    }

    var html = '';
    for (var j = 0; j < areaRecords.length; j++) {
      var a = areaRecords[j];
      var badge = a.is_active
        ? '<span class="badge badge-active">Active</span>'
        : '<span class="badge badge-inactive">Inactive</span>';
      html +=
        '<tr>' +
        '<td><strong>' + DineFlow.escapeHtml(a.name) + '</strong><div class="text-muted">' + DineFlow.escapeHtml(a.description || '') + '</div></td>' +
        '<td>' + a.table_count + '</td>' +
        '<td>' + badge + '</td>' +
        '<td><button type="button" class="btn btn-secondary btn-sm" onclick="startEditArea(' + a.id + ')">Edit</button></td>' +
        '</tr>';
    }
    areaTableBody.innerHTML = html;
  });
}

function startEditArea(id) {
  for (var i = 0; i < areaRecords.length; i++) {
    if (areaRecords[i].id === id) {
      var a = areaRecords[i];
      areaIdInput.value = a.id;
      areaNameInput.value = a.name;
      areaDescInput.value = a.description || '';
      areaActiveCheckbox.checked = Boolean(a.is_active);
      areaFormTitle.textContent = 'Edit Area #' + a.id;
      areaSubmitBtn.textContent = 'Save Area';
      areaCancelBtn.classList.remove('hidden');
      break;
    }
  }
}

areaForm.addEventListener('submit', function (event) {
  event.preventDefault();
  var id = areaIdInput.value;
  var name = areaNameInput.value.trim();
  var description = areaDescInput.value.trim();

  if (!name) {
    DineFlow.notify(alertBox, 'Area name is required.', 'error');
    return;
  }

  var url = id ? '/api/admin/areas/' + id : '/api/admin/areas';
  var method = id ? 'PUT' : 'POST';

  DineFlow.api(
    url,
    {
      method: method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: name, description: description, is_active: areaActiveCheckbox.checked })
    },
    function (err, res) {
      if (err || !res.success) {
        DineFlow.notify(alertBox, err || res.message, 'error');
        return;
      }
      DineFlow.notify(alertBox, res.message, 'success');
      resetAreaForm();
      loadAreas();
      loadTables();
    }
  );
});

areaCancelBtn.addEventListener('click', resetAreaForm);

function loadTables() {
  DineFlow.api('/api/admin/tables', null, function (err, res) {
    if (err || !res.success) {
      DineFlow.notify(alertBox, err || res.message, 'error');
      return;
    }
    tableRecords = res.data || [];

    if (tableRecords.length === 0) {
      tablesTableBody.innerHTML = DineFlow.emptyTableRow(5, 'No tables configured.', 'Add tables inside a seating area.');
      return;
    }

    var html = '';
    for (var i = 0; i < tableRecords.length; i++) {
      var t = tableRecords[i];
      html +=
        '<tr>' +
        '<td>' + DineFlow.escapeHtml(t.area_name) + '</td>' +
        '<td><strong>' + DineFlow.escapeHtml(t.table_number) + '</strong></td>' +
        '<td>' + t.capacity + '</td>' +
        '<td><span class="badge badge-' + DineFlow.escapeHtml(t.status) + '">' + DineFlow.escapeHtml(t.status) + '</span></td>' +
        '<td><button type="button" class="btn btn-secondary btn-sm" onclick="startEditTable(' + t.id + ')">Edit</button></td>' +
        '</tr>';
    }
    tablesTableBody.innerHTML = html;
  });
}

function startEditTable(id) {
  for (var i = 0; i < tableRecords.length; i++) {
    if (tableRecords[i].id === id) {
      var t = tableRecords[i];
      tableIdInput.value = t.id;
      tableAreaSelect.value = t.area_id;
      tableNumberInput.value = t.table_number;
      tableCapacityInput.value = t.capacity;
      tableStatusSelect.value = t.status;
      tableFormTitle.textContent = 'Edit Table #' + t.id;
      tableSubmitBtn.textContent = 'Save Table';
      tableCancelBtn.classList.remove('hidden');
      break;
    }
  }
}

tableForm.addEventListener('submit', function (event) {
  event.preventDefault();
  var id = tableIdInput.value;
  var areaId = Number(tableAreaSelect.value);
  var tableNumber = tableNumberInput.value.trim();
  var capacity = Number(tableCapacityInput.value);
  var status = tableStatusSelect.value;

  if (!areaId || !tableNumber || !capacity || capacity <= 0) {
    DineFlow.notify(alertBox, 'Select an area and enter a valid table number and capacity.', 'error');
    return;
  }

  var url = id ? '/api/admin/tables/' + id : '/api/admin/tables';
  var method = id ? 'PUT' : 'POST';

  DineFlow.api(
    url,
    {
      method: method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ area_id: areaId, table_number: tableNumber, capacity: capacity, status: status })
    },
    function (err, res) {
      if (err || !res.success) {
        DineFlow.notify(alertBox, err || res.message, 'error');
        return;
      }
      DineFlow.notify(alertBox, res.message, 'success');
      resetTableForm();
      loadTables();
      loadAreas();
      loadOverview();
    }
  );
});

tableCancelBtn.addEventListener('click', resetTableForm);

// -----------------------------------------------------------------------------
// 6. ORDERS & RESERVATIONS
// -----------------------------------------------------------------------------
var adminOrdersBody = document.getElementById('admin-orders-body');
var ordersStatusFilter = document.getElementById('orders-status-filter');
var orderModal = document.getElementById('order-modal');
var orderModalBody = document.getElementById('order-modal-body');

function renderOrdersTable() {
  var statusFilter = ordersStatusFilter.value;
  var filtered = [];
  for (var i = 0; i < orderRecords.length; i++) {
    if (statusFilter && orderRecords[i].status !== statusFilter) continue;
    filtered.push(orderRecords[i]);
  }

  if (orderRecords.length === 0) {
    adminOrdersBody.innerHTML = DineFlow.emptyTableRow(7, 'No orders yet.', 'Orders placed from the Waiter Dashboard will appear here.');
    return;
  }
  if (filtered.length === 0) {
    adminOrdersBody.innerHTML = DineFlow.emptyTableRow(7, 'No orders match this status.', 'Try switching the status filter.');
    return;
  }

  var html = '';
  for (var j = 0; j < filtered.length; j++) {
    var o = filtered[j];
    html +=
      '<tr>' +
      '<td>#' + o.id + '</td>' +
      '<td>' + DineFlow.escapeHtml(o.area_name) + ' — ' + DineFlow.escapeHtml(o.table_number) + '</td>' +
      '<td>' + o.total_items + '</td>' +
      '<td>' + DineFlow.formatMoney(o.subtotal) + '</td>' +
      '<td><span class="badge badge-' + DineFlow.escapeHtml(o.status) + '">' + DineFlow.escapeHtml(DineFlow.formatStatus(o.status)) + '</span></td>' +
      '<td>' + DineFlow.formatDateTime(o.created_at) + '</td>' +
      '<td><button type="button" class="btn btn-secondary btn-sm" onclick="viewOrderDetails(' + o.id + ')">View</button></td>' +
      '</tr>';
  }
  adminOrdersBody.innerHTML = html;
}

function loadOrders() {
  adminOrdersBody.innerHTML = '<tr><td colspan="7" class="text-muted">Loading orders...</td></tr>';
  DineFlow.api('/api/admin/orders', null, function (err, res) {
    if (err || !res.success) {
      DineFlow.notify(alertBox, err || res.message, 'error');
      return;
    }
    orderRecords = res.data || [];
    renderOrdersTable();
  });
}

function viewOrderDetails(orderId) {
  DineFlow.api('/api/admin/orders/' + orderId, null, function (err, res) {
    if (err || !res.success) {
      DineFlow.notify(alertBox, err || res.message, 'error');
      return;
    }
    var o = res.data.order;
    var items = res.data.items;
    document.getElementById('order-modal-title').textContent =
      'Order #' + o.id + ' (' + o.area_name + ' - ' + o.table_number + ')';

    var rowsHtml = '';
    for (var i = 0; i < items.length; i++) {
      rowsHtml +=
        '<tr>' +
        '<td>' + DineFlow.escapeHtml(items[i].item_name) + '</td>' +
        '<td>' + items[i].quantity + '</td>' +
        '<td>' + DineFlow.formatMoney(items[i].unit_price) + '</td>' +
        '<td>' + DineFlow.formatMoney(items[i].line_total) + '</td>' +
        '</tr>';
    }

    orderModalBody.innerHTML =
      '<p class="mb-12"><strong>Status:</strong> ' + DineFlow.escapeHtml(DineFlow.formatStatus(o.status)) + '</p>' +
      '<div class="table-responsive"><table class="data-table">' +
      '<thead><tr><th>Item</th><th>Qty</th><th>Unit Price</th><th>Total</th></tr></thead>' +
      '<tbody>' + (rowsHtml || DineFlow.emptyTableRow(4, 'No items in this order.')) + '</tbody>' +
      '</table></div>' +
      '<p class="mt-16"><strong>Order Subtotal: ' + DineFlow.formatMoney(res.data.subtotal) + '</strong></p>';
    orderModal.classList.remove('hidden');
  });
}

document.getElementById('close-order-modal').addEventListener('click', function () {
  orderModal.classList.add('hidden');
});
ordersStatusFilter.addEventListener('change', renderOrdersTable);
document.getElementById('refresh-orders-btn').addEventListener('click', loadOrders);

var adminResBody = document.getElementById('admin-res-body');
function loadReservations() {
  adminResBody.innerHTML = '<tr><td colspan="8" class="text-muted">Loading reservations...</td></tr>';
  DineFlow.api('/api/admin/reservations', null, function (err, res) {
    if (err || !res.success) {
      DineFlow.notify(alertBox, err || res.message, 'error');
      return;
    }
    var rows = res.data || [];
    if (rows.length === 0) {
      adminResBody.innerHTML = DineFlow.emptyTableRow(8, 'No reservations found.', 'Reservations created in the Management Dashboard will appear here.');
      return;
    }

    var html = '';
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      var tableText = r.table_number ? (r.area_name + ' — ' + r.table_number) : 'Unassigned';
      html +=
        '<tr>' +
        '<td>' + r.id + '</td>' +
        '<td>' + DineFlow.escapeHtml(r.customer_name) + '</td>' +
        '<td>' + DineFlow.escapeHtml(r.customer_phone) + '</td>' +
        '<td>' + DineFlow.escapeHtml(tableText) + '</td>' +
        '<td>' + DineFlow.formatDateTime(r.reservation_time) + '</td>' +
        '<td>' + r.party_size + '</td>' +
        '<td><span class="badge badge-' + DineFlow.escapeHtml(r.status) + '">' + DineFlow.escapeHtml(r.status) + '</span></td>' +
        '<td>' +
        '<select onchange="updateReservationStatus(' + r.id + ', this.value)">' +
        '<option value="confirmed"' + (r.status === 'confirmed' ? ' selected' : '') + '>Confirmed</option>' +
        '<option value="seated"' + (r.status === 'seated' ? ' selected' : '') + '>Seated</option>' +
        '<option value="completed"' + (r.status === 'completed' ? ' selected' : '') + '>Completed</option>' +
        '<option value="cancelled"' + (r.status === 'cancelled' ? ' selected' : '') + '>Cancelled</option>' +
        '</select>' +
        '</td>' +
        '</tr>';
    }
    adminResBody.innerHTML = html;
  });
}

function updateReservationStatus(id, status) {
  DineFlow.api(
    '/api/admin/reservations/' + id,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: status })
    },
    function (err, res) {
      if (err || !res.success) {
        DineFlow.notify(alertBox, err || res.message, 'error');
        return;
      }
      DineFlow.notify(alertBox, res.message, 'success');
      loadReservations();
    }
  );
}

document.getElementById('refresh-res-btn').addEventListener('click', loadReservations);

// -----------------------------------------------------------------------------
// 7. RESTAURANT & INVOICE SETTINGS
// -----------------------------------------------------------------------------
function loadSettings() {
  DineFlow.api('/api/admin/settings', null, function (err, res) {
    if (err || !res.success) {
      DineFlow.notify(alertBox, err || res.message, 'error');
      return;
    }
    var s = res.data;
    document.getElementById('set-name').value = s.restaurantName || '';
    document.getElementById('set-address').value = s.address || '';
    document.getElementById('set-phone').value = s.phone || '';
    document.getElementById('set-gstin').value = s.gstin || '';
    document.getElementById('set-tax').value = s.defaultTaxPercent;
    document.getElementById('set-footer').value = s.invoiceFooter || '';
  });
}

document.getElementById('settings-form').addEventListener('submit', function (event) {
  event.preventDefault();
  var payload = {
    restaurantName: document.getElementById('set-name').value.trim(),
    address: document.getElementById('set-address').value.trim(),
    phone: document.getElementById('set-phone').value.trim(),
    gstin: document.getElementById('set-gstin').value.trim(),
    defaultTaxPercent: Number(document.getElementById('set-tax').value),
    invoiceFooter: document.getElementById('set-footer').value.trim()
  };

  if (!payload.restaurantName || isNaN(payload.defaultTaxPercent) || payload.defaultTaxPercent < 0 || payload.defaultTaxPercent > 100) {
    DineFlow.notify(alertBox, 'Restaurant name and a valid tax percentage (0-100) are required.', 'error');
    return;
  }

  DineFlow.api(
    '/api/admin/settings',
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    },
    function (err, res) {
      if (err || !res.success) {
        DineFlow.notify(alertBox, err || res.message, 'error');
        return;
      }
      DineFlow.notify(alertBox, res.message, 'success');
    }
  );
});

// -----------------------------------------------------------------------------
// 2B. WAITER IN / OUT ATTENDANCE MANAGEMENT
// -----------------------------------------------------------------------------
var attendanceForm = document.getElementById('attendance-form');
var attIdInput = document.getElementById('att-id');
var attWaiterSelect = document.getElementById('att-waiter-id');
var attInTimeInput = document.getElementById('att-in-time');
var attOutTimeInput = document.getElementById('att-out-time');
var attNotesInput = document.getElementById('att-notes');
var attFormTitle = document.getElementById('att-form-title');
var attSubmitBtn = document.getElementById('att-submit-btn');
var attCancelBtn = document.getElementById('att-cancel-btn');
var attFilterDate = document.getElementById('att-filter-date');
var attFilterWaiter = document.getElementById('att-filter-waiter');
var attendanceTableBody = document.getElementById('attendance-table-body');

function toLocalDateTimeInputValue(dateObj) {
  var d = dateObj ? new Date(dateObj) : new Date();
  if (isNaN(d.getTime())) return '';
  var y = d.getFullYear();
  var m = String(d.getMonth() + 1).padStart(2, '0');
  var day = String(d.getDate()).padStart(2, '0');
  var hh = String(d.getHours()).padStart(2, '0');
  var mm = String(d.getMinutes()).padStart(2, '0');
  return y + '-' + m + '-' + day + 'T' + hh + ':' + mm;
}

function resetAttendanceForm() {
  attIdInput.value = '';
  attendanceForm.reset();
  attInTimeInput.value = toLocalDateTimeInputValue(new Date());
  attOutTimeInput.value = '';
  attFormTitle.textContent = 'Record Waiter In / Out';
  attSubmitBtn.textContent = 'Mark In Time';
  attCancelBtn.classList.add('hidden');
}

function loadWaiterAttendance() {
  var params = [];
  if (attFilterDate.value) params.push('date=' + encodeURIComponent(attFilterDate.value));
  if (attFilterWaiter.value) params.push('waiterId=' + encodeURIComponent(attFilterWaiter.value));
  var url = '/api/admin/waiter-attendance' + (params.length ? '?' + params.join('&') : '');

  attendanceTableBody.innerHTML = '<tr><td colspan="9" class="text-muted">Loading waiter shift logs...</td></tr>';
  DineFlow.api(url, null, function (err, res) {
    if (err || !res.success) {
      DineFlow.notify(alertBox, err || res.message, 'error');
      return;
    }

    var data = res.data || {};
    var summary = data.summary || {};
    document.getElementById('att-stat-onduty').textContent = summary.onDutyCount || 0;
    document.getElementById('att-stat-today').textContent = summary.todayCount || 0;
    document.getElementById('att-stat-completed').textContent = summary.completedCount || 0;
    document.getElementById('att-stat-total').textContent = summary.totalLogs || 0;

    var waiters = data.waiters || [];
    var prevSelected = attWaiterSelect.value;
    var prevFilter = attFilterWaiter.value;

    var waiterOpts = waiters.length === 0
      ? '<option value="">No waiter accounts found (create in Staff Management)</option>'
      : '<option value="">Select waiter</option>';
    var filterOpts = '<option value="">All Waiters</option>';
    for (var wIdx = 0; wIdx < waiters.length; wIdx++) {
      var w = waiters[wIdx];
      var label = DineFlow.escapeHtml(w.name) + ' (@' + DineFlow.escapeHtml(w.username) + ')' + (w.is_active ? '' : ' [Inactive]');
      waiterOpts += '<option value="' + w.id + '">' + label + '</option>';
      filterOpts += '<option value="' + w.id + '">' + DineFlow.escapeHtml(w.name) + '</option>';
    }
    attWaiterSelect.innerHTML = waiterOpts;
    attFilterWaiter.innerHTML = filterOpts;
    if (prevSelected) attWaiterSelect.value = prevSelected;
    if (prevFilter) attFilterWaiter.value = prevFilter;

    attendanceRecords = data.records || [];
    if (attendanceRecords.length === 0) {
      attendanceTableBody.innerHTML = DineFlow.emptyTableRow(
        9,
        'No waiter in/out logs recorded yet.',
        'Select a waiter on the left to mark their shift In Time.'
      );
      return;
    }

    var html = '';
    for (var i = 0; i < attendanceRecords.length; i++) {
      var r = attendanceRecords[i];
      var badge = r.status === 'on_duty'
        ? '<span class="badge badge-active">On Duty</span>'
        : '<span class="badge badge-info">Completed</span>';
      var markOutBtn = r.status === 'on_duty'
        ? '<button type="button" class="btn btn-success btn-sm" onclick="markWaiterOut(' + r.id + ')">Mark Out</button>'
        : '';

      html +=
        '<tr>' +
        '<td>#' + r.id + '</td>' +
        '<td><strong>' + DineFlow.escapeHtml(r.waiter_name) + '</strong><div class="text-muted">@' + DineFlow.escapeHtml(r.waiter_username) + '</div></td>' +
        '<td>' + DineFlow.escapeHtml(r.shift_date) + '</td>' +
        '<td>' + DineFlow.formatDateTime(r.in_time) + '</td>' +
        '<td>' + (r.out_time ? DineFlow.formatDateTime(r.out_time) : '<span class="text-muted">Still on duty</span>') + '</td>' +
        '<td>' + DineFlow.escapeHtml(r.duration_label) + '</td>' +
        '<td>' + badge + '</td>' +
        '<td>' + DineFlow.escapeHtml(r.notes || '-') + '</td>' +
        '<td><div class="btn-row">' +
        markOutBtn +
        '<button type="button" class="btn btn-secondary btn-sm" onclick="startEditAttendance(' + r.id + ')">Edit</button>' +
        '<button type="button" class="btn btn-danger btn-sm" onclick="deleteAttendance(' + r.id + ')">Delete</button>' +
        '</div></td>' +
        '</tr>';
    }
    attendanceTableBody.innerHTML = html;
  });
}

function markWaiterOut(id) {
  DineFlow.confirmAction(
    'Mark Waiter Out',
    'Record current time as Out Time for shift log #' + id + '?',
    function () {
      DineFlow.api(
        '/api/admin/waiter-attendance/' + id + '/clock-out',
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ out_time: new Date().toISOString() })
        },
        function (err, res) {
          if (err || !res.success) {
            DineFlow.notify(alertBox, err || res.message, 'error');
            return;
          }
          DineFlow.notify(alertBox, res.message, 'success');
          loadWaiterAttendance();
        }
      );
    }
  );
}

function startEditAttendance(id) {
  for (var i = 0; i < attendanceRecords.length; i++) {
    if (attendanceRecords[i].id === id) {
      var r = attendanceRecords[i];
      attIdInput.value = r.id;
      attWaiterSelect.value = String(r.waiter_id);
      attInTimeInput.value = toLocalDateTimeInputValue(r.in_time);
      attOutTimeInput.value = r.out_time ? toLocalDateTimeInputValue(r.out_time) : '';
      attNotesInput.value = r.notes || '';
      attFormTitle.textContent = 'Edit Shift Log #' + r.id;
      attSubmitBtn.textContent = 'Save Shift Log';
      attCancelBtn.classList.remove('hidden');
      DineFlow.hideAlert(alertBox);
      break;
    }
  }
}

function deleteAttendance(id) {
  DineFlow.confirmAction(
    'Delete Shift Log',
    'Delete waiter shift log #' + id + ' permanently?',
    function () {
      DineFlow.api('/api/admin/waiter-attendance/' + id, { method: 'DELETE' }, function (err, res) {
        if (err || !res.success) {
          DineFlow.notify(alertBox, err || res.message, 'error');
          return;
        }
        DineFlow.notify(alertBox, res.message, 'success');
        if (Number(attIdInput.value) === id) resetAttendanceForm();
        loadWaiterAttendance();
      });
    }
  );
}

attendanceForm.addEventListener('submit', function (event) {
  event.preventDefault();
  DineFlow.hideAlert(alertBox);

  var id = attIdInput.value;
  var waiterId = attWaiterSelect.value;
  var inVal = attInTimeInput.value;
  var outVal = attOutTimeInput.value;
  var notes = attNotesInput.value.trim();

  if (!waiterId || !inVal) {
    DineFlow.notify(alertBox, 'Please select a waiter and enter In Time.', 'error');
    return;
  }

  var payload = {
    waiter_id: Number(waiterId),
    in_time: new Date(inVal).toISOString(),
    out_time: outVal ? new Date(outVal).toISOString() : '',
    notes: notes
  };

  var url = id ? '/api/admin/waiter-attendance/' + id : '/api/admin/waiter-attendance';
  var method = id ? 'PUT' : 'POST';

  DineFlow.api(
    url,
    {
      method: method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    },
    function (err, res) {
      if (err || !res.success) {
        DineFlow.notify(alertBox, err || res.message, 'error');
        return;
      }
      DineFlow.notify(alertBox, res.message, 'success');
      resetAttendanceForm();
      loadWaiterAttendance();
    }
  );
});

attCancelBtn.addEventListener('click', resetAttendanceForm);
document.getElementById('att-filter-btn').addEventListener('click', loadWaiterAttendance);
document.getElementById('att-clear-btn').addEventListener('click', function () {
  attFilterDate.value = '';
  attFilterWaiter.value = '';
  loadWaiterAttendance();
});
document.getElementById('refresh-att-btn').addEventListener('click', loadWaiterAttendance);

// Initial load
loadOverview();
