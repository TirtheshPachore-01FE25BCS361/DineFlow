/**
 * File: public/js/waiter.js
 * Purpose: Waiter Dashboard logic (dynamic areas, table selection, order builder,
 *          item quantities, kitchen workflow, and reservation viewing).
 */

var alertBox = document.getElementById('waiter-alert');
var areaTabsEl = document.getElementById('area-tabs');
var tablesGridEl = document.getElementById('tables-grid');
var orderWorkspaceEl = document.getElementById('order-workspace');

var areas = [];
var selectedAreaId = null;
var tablesList = [];
var selectedTable = null;
var categoriesList = [];
var menuItemsList = [];

var draftItems = [];
var activeOrder = null;

DineFlow.bindLogout('logout-btn');
DineFlow.initNavigation(function (tab) {
  DineFlow.hideAlert(alertBox);
  if (tab === 'tables-order') loadAreasAndTables();
  if (tab === 'active-orders' || tab === 'completed-orders') loadWaiterOrders();
  if (tab === 'reservations') loadWaiterReservations();
});

function loadAreasAndTables() {
  DineFlow.api('/api/waiter/areas', null, function (err, res) {
    if (err || !res.success) {
      DineFlow.notify(alertBox, err || res.message, 'error');
      return;
    }
    areas = res.data || [];
    if (areas.length === 0) {
      areaTabsEl.innerHTML = '<div class="empty-state"><div class="empty-state-title">No seating areas configured.</div><div>Ask an Administrator to add seating areas and tables.</div></div>';
      tablesGridEl.innerHTML = '';
      return;
    }
    if (!selectedAreaId) selectedAreaId = areas[0].id;
    renderAreaTabs();
    loadTablesForArea(selectedAreaId);
  });
}

function renderAreaTabs() {
  var html = '';
  for (var i = 0; i < areas.length; i++) {
    var a = areas[i];
    var cls = a.id === selectedAreaId ? 'area-tab active' : 'area-tab';
    html += '<button type="button" class="' + cls + '" onclick="selectArea(' + a.id + ')">' + DineFlow.escapeHtml(a.name) + '</button>';
  }
  areaTabsEl.innerHTML = html;
}

function selectArea(areaId) {
  selectedAreaId = areaId;
  renderAreaTabs();
  loadTablesForArea(areaId);
}

function loadTablesForArea(areaId) {
  DineFlow.api('/api/waiter/tables?areaId=' + areaId, null, function (err, res) {
    if (err || !res.success) {
      DineFlow.notify(alertBox, err || res.message, 'error');
      return;
    }
    tablesList = res.data || [];
    renderTablesGrid();
  });
}

function renderTablesGrid() {
  if (tablesList.length === 0) {
    tablesGridEl.innerHTML = '<div class="empty-state"><div class="empty-state-title">No tables in this seating area.</div></div>';
    return;
  }

  var html = '';
  for (var i = 0; i < tablesList.length; i++) {
    var t = tablesList[i];
    var isSelected = selectedTable && selectedTable.id === t.id;
    var classes = 'table-card status-' + t.status + (isSelected ? ' selected' : '');
    var orderInfo = t.active_order_id
      ? '<div class="text-muted">Order #' + t.active_order_id + ' (' + DineFlow.formatStatus(t.active_order_status) + ')</div>'
      : '<div class="text-muted">Ready for guests</div>';

    html +=
      '<button type="button" class="' + classes + '" onclick="selectTable(' + t.id + ')">' +
      '  <div class="table-card-title">' + DineFlow.escapeHtml(t.table_number) + '</div>' +
      '  <div>Seats: ' + t.capacity + '</div>' +
      '  <div style="margin:6px 0;"><span class="badge badge-' + DineFlow.escapeHtml(t.status) + '">' + DineFlow.escapeHtml(t.status) + '</span></div>' +
         orderInfo +
      '</button>';
  }
  tablesGridEl.innerHTML = html;
}

function selectTable(tableId) {
  DineFlow.hideAlert(alertBox);
  for (var i = 0; i < tablesList.length; i++) {
    if (tablesList[i].id === tableId) {
      selectedTable = tablesList[i];
      break;
    }
  }
  if (!selectedTable) return;

  renderTablesGrid();
  orderWorkspaceEl.classList.remove('hidden');

  if (selectedTable.active_order_id) {
    loadOrderDetailsIntoWorkspace(selectedTable.active_order_id);
  } else {
    activeOrder = null;
    draftItems = [];
    document.getElementById('selected-table-heading').textContent =
      'New Order — ' + selectedTable.area_name + ' (' + selectedTable.table_number + ')';
    document.getElementById('selected-table-subtitle').textContent =
      'Add items from the menu on the left and submit.';
    document.getElementById('new-order-actions').classList.remove('hidden');
    document.getElementById('existing-order-actions').classList.add('hidden');
    renderOrderDraft();
  }
}

function loadOrderDetailsIntoWorkspace(orderId) {
  DineFlow.api('/api/waiter/orders/' + orderId, null, function (err, res) {
    if (err || !res.success) {
      DineFlow.notify(alertBox, err || res.message, 'error');
      return;
    }
    activeOrder = res.data;
    document.getElementById('selected-table-heading').textContent =
      'Order #' + activeOrder.order.id + ' — ' + activeOrder.order.table_number;
    document.getElementById('selected-table-subtitle').textContent =
      'Status: ' + DineFlow.formatStatus(activeOrder.order.status);
    document.getElementById('new-order-actions').classList.add('hidden');
    document.getElementById('existing-order-actions').classList.remove('hidden');
    renderExistingOrderItems();
  });
}

function loadMenu() {
  DineFlow.api('/api/waiter/menu', null, function (err, res) {
    if (err || !res.success) return;
    categoriesList = res.data.categories || [];
    menuItemsList = res.data.items || [];

    var catSelect = document.getElementById('waiter-cat-filter');
    var opts = '<option value="">All Categories</option>';
    for (var i = 0; i < categoriesList.length; i++) {
      opts += '<option value="' + categoriesList[i].id + '">' + DineFlow.escapeHtml(categoriesList[i].name) + '</option>';
    }
    catSelect.innerHTML = opts;
    renderWaiterMenu();
  });
}

function renderWaiterMenu() {
  var catId = document.getElementById('waiter-cat-filter').value;
  var search = document.getElementById('waiter-menu-search').value.trim().toLowerCase();
  var body = document.getElementById('waiter-menu-body');

  if (menuItemsList.length === 0) {
    body.innerHTML = DineFlow.emptyTableRow(4, 'Your menu is currently empty.', 'Ask Admin to add available dishes.');
    return;
  }

  var html = '';
  for (var i = 0; i < menuItemsList.length; i++) {
    var m = menuItemsList[i];
    if (catId && String(m.category_id) !== catId) continue;
    if (search && m.name.toLowerCase().indexOf(search) === -1) continue;

    html +=
      '<tr>' +
      '<td>' + DineFlow.escapeHtml(m.name) + '</td>' +
      '<td>' + DineFlow.escapeHtml(m.category_name) + '</td>' +
      '<td>' + DineFlow.formatMoney(m.price) + '</td>' +
      '<td><button type="button" class="btn btn-primary btn-sm" onclick="addMenuItemToOrder(' + m.id + ')">+ Add</button></td>' +
      '</tr>';
  }
  body.innerHTML = html || DineFlow.emptyTableRow(4, 'No matching menu items.', 'Clear search or switch category.');
}

document.getElementById('waiter-cat-filter').addEventListener('change', renderWaiterMenu);
document.getElementById('waiter-menu-search').addEventListener('input', renderWaiterMenu);

function addMenuItemToOrder(menuItemId) {
  if (!selectedTable) {
    DineFlow.notify(alertBox, 'Please select a table first.', 'error');
    return;
  }

  if (activeOrder) {
    DineFlow.api(
      '/api/waiter/orders/' + activeOrder.order.id + '/items',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ menu_item_id: menuItemId, quantity: 1 })
      },
      function (err, res) {
        if (err || !res.success) {
          DineFlow.notify(alertBox, err || res.message, 'error');
          return;
        }
        loadOrderDetailsIntoWorkspace(activeOrder.order.id);
      }
    );
    return;
  }

  var dish = null;
  for (var i = 0; i < menuItemsList.length; i++) {
    if (menuItemsList[i].id === menuItemId) {
      dish = menuItemsList[i];
      break;
    }
  }
  if (!dish) return;

  for (var j = 0; j < draftItems.length; j++) {
    if (draftItems[j].menu_item_id === menuItemId) {
      draftItems[j].quantity += 1;
      renderOrderDraft();
      return;
    }
  }

  draftItems.push({
    menu_item_id: dish.id,
    name: dish.name,
    unit_price: Number(dish.price),
    quantity: 1
  });
  renderOrderDraft();
}

function changeDraftQty(menuItemId, delta) {
  for (var i = 0; i < draftItems.length; i++) {
    if (draftItems[i].menu_item_id === menuItemId) {
      draftItems[i].quantity += delta;
      if (draftItems[i].quantity <= 0) draftItems.splice(i, 1);
      break;
    }
  }
  renderOrderDraft();
}

function removeDraftItem(menuItemId) {
  for (var i = 0; i < draftItems.length; i++) {
    if (draftItems[i].menu_item_id === menuItemId) {
      draftItems.splice(i, 1);
      break;
    }
  }
  renderOrderDraft();
}

function renderOrderDraft() {
  var body = document.getElementById('order-draft-body');
  if (draftItems.length === 0) {
    body.innerHTML = DineFlow.emptyTableRow(5, 'No items added yet.', 'Select dishes from the menu.');
    document.getElementById('order-subtotal').textContent = '₹0.00';
    return;
  }

  var html = '';
  var subtotal = 0;
  for (var i = 0; i < draftItems.length; i++) {
    var item = draftItems[i];
    var lineTotal = item.unit_price * item.quantity;
    subtotal += lineTotal;

    html +=
      '<tr>' +
      '<td>' + DineFlow.escapeHtml(item.name) + '</td>' +
      '<td><div class="btn-row">' +
      '  <button type="button" class="btn btn-secondary btn-sm" onclick="changeDraftQty(' + item.menu_item_id + ', -1)">-</button>' +
      '  <span>' + item.quantity + '</span>' +
      '  <button type="button" class="btn btn-secondary btn-sm" onclick="changeDraftQty(' + item.menu_item_id + ', 1)">+</button>' +
      '</div></td>' +
      '<td>' + DineFlow.formatMoney(item.unit_price) + '</td>' +
      '<td>' + DineFlow.formatMoney(lineTotal) + '</td>' +
      '<td><button type="button" class="btn btn-danger btn-sm" onclick="removeDraftItem(' + item.menu_item_id + ')">Remove</button></td>' +
      '</tr>';
  }
  body.innerHTML = html;
  document.getElementById('order-subtotal').textContent = DineFlow.formatMoney(subtotal);
}

function renderExistingOrderItems() {
  var body = document.getElementById('order-draft-body');
  var items = activeOrder.items || [];
  if (items.length === 0) {
    body.innerHTML = DineFlow.emptyTableRow(5, 'No items in this order.');
    document.getElementById('order-subtotal').textContent = '₹0.00';
    return;
  }

  var html = '';
  for (var i = 0; i < items.length; i++) {
    var item = items[i];
    html +=
      '<tr>' +
      '<td>' + DineFlow.escapeHtml(item.item_name) + '</td>' +
      '<td><div class="btn-row">' +
      '  <button type="button" class="btn btn-secondary btn-sm" onclick="updateSavedItemQty(' + item.id + ', ' + (item.quantity - 1) + ')">-</button>' +
      '  <span>' + item.quantity + '</span>' +
      '  <button type="button" class="btn btn-secondary btn-sm" onclick="updateSavedItemQty(' + item.id + ', ' + (item.quantity + 1) + ')">+</button>' +
      '</div></td>' +
      '<td>' + DineFlow.formatMoney(item.unit_price) + '</td>' +
      '<td>' + DineFlow.formatMoney(item.line_total) + '</td>' +
      '<td><button type="button" class="btn btn-danger btn-sm" onclick="removeSavedItem(' + item.id + ')">Remove</button></td>' +
      '</tr>';
  }
  body.innerHTML = html;
  document.getElementById('order-subtotal').textContent = DineFlow.formatMoney(activeOrder.subtotal);
}

function updateSavedItemQty(itemId, newQty) {
  if (!activeOrder) return;
  if (newQty <= 0) {
    removeSavedItem(itemId);
    return;
  }
  DineFlow.api(
    '/api/waiter/orders/' + activeOrder.order.id + '/items/' + itemId,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ quantity: newQty })
    },
    function (err, res) {
      if (err || !res.success) {
        DineFlow.notify(alertBox, err || res.message, 'error');
        return;
      }
      loadOrderDetailsIntoWorkspace(activeOrder.order.id);
    }
  );
}

function removeSavedItem(itemId) {
  if (!activeOrder) return;
  DineFlow.api(
    '/api/waiter/orders/' + activeOrder.order.id + '/items/' + itemId,
    { method: 'DELETE' },
    function (err, res) {
      if (err || !res.success) {
        DineFlow.notify(alertBox, err || res.message, 'error');
        return;
      }
      loadOrderDetailsIntoWorkspace(activeOrder.order.id);
    }
  );
}

function submitNewOrder(sendToKitchen) {
  if (!selectedTable || draftItems.length === 0) {
    DineFlow.notify(alertBox, 'Select a table and add at least one item before submitting.', 'error');
    return;
  }

  var payloadItems = [];
  for (var i = 0; i < draftItems.length; i++) {
    payloadItems.push({ menu_item_id: draftItems[i].menu_item_id, quantity: draftItems[i].quantity });
  }

  DineFlow.api(
    '/api/waiter/orders',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        table_id: selectedTable.id,
        items: payloadItems,
        send_to_kitchen: sendToKitchen
      })
    },
    function (err, res) {
      if (err || !res.success) {
        DineFlow.notify(alertBox, err || res.message, 'error');
        return;
      }
      DineFlow.notify(alertBox, res.message, 'success');
      draftItems = [];
      loadTablesForArea(selectedAreaId);
      loadOrderDetailsIntoWorkspace(res.data.orderId);
    }
  );
}

document.getElementById('create-pending-btn').addEventListener('click', function () { submitNewOrder(false); });
document.getElementById('send-kitchen-btn').addEventListener('click', function () { submitNewOrder(true); });

function changeOrderStatus(orderId, nextStatus) {
  function runUpdate() {
    DineFlow.api(
      '/api/waiter/orders/' + orderId + '/status',
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus })
      },
      function (err, res) {
        if (err || !res.success) {
          DineFlow.notify(alertBox, err || res.message, 'error');
          return;
        }
        DineFlow.notify(alertBox, res.message, 'success');
        loadAreasAndTables();
        loadWaiterOrders();
        if (activeOrder && activeOrder.order.id === orderId) {
          if (nextStatus === 'cancelled') {
            activeOrder = null;
            orderWorkspaceEl.classList.add('hidden');
          } else {
            loadOrderDetailsIntoWorkspace(orderId);
          }
        }
      }
    );
  }

  if (nextStatus === 'cancelled') {
    DineFlow.confirmAction('Cancel Order #' + orderId, 'Cancel this order and release the table?', runUpdate);
  } else {
    runUpdate();
  }
}

document.getElementById('existing-kitchen-btn').addEventListener('click', function () {
  if (activeOrder) changeOrderStatus(activeOrder.order.id, 'sent_to_kitchen');
});
document.getElementById('existing-preparing-btn').addEventListener('click', function () {
  if (activeOrder) changeOrderStatus(activeOrder.order.id, 'preparing');
});
document.getElementById('existing-served-btn').addEventListener('click', function () {
  if (activeOrder) changeOrderStatus(activeOrder.order.id, 'served');
});

document.getElementById('refresh-waiter-btn').addEventListener('click', loadAreasAndTables);

function loadWaiterOrders() {
  DineFlow.api('/api/waiter/orders', null, function (err, res) {
    if (err || !res.success) {
      DineFlow.notify(alertBox, err || res.message, 'error');
      return;
    }

    var rows = res.data || [];
    var activeHtml = '';
    var completedHtml = '';

    for (var i = 0; i < rows.length; i++) {
      var o = rows[i];
      if (o.status === 'billed' || o.status === 'cancelled') {
        completedHtml +=
          '<tr>' +
          '<td>#' + o.id + '</td>' +
          '<td>' + DineFlow.escapeHtml(o.area_name) + ' — ' + DineFlow.escapeHtml(o.table_number) + '</td>' +
          '<td>' + o.total_items + '</td>' +
          '<td>' + DineFlow.formatMoney(o.subtotal) + '</td>' +
          '<td><span class="badge badge-' + DineFlow.escapeHtml(o.status) + '">' + DineFlow.escapeHtml(DineFlow.formatStatus(o.status)) + '</span></td>' +
          '<td>' + DineFlow.formatDateTime(o.created_at) + '</td>' +
          '</tr>';
      } else {
        activeHtml +=
          '<tr>' +
          '<td>#' + o.id + '</td>' +
          '<td>' + DineFlow.escapeHtml(o.area_name) + ' — ' + DineFlow.escapeHtml(o.table_number) + '</td>' +
          '<td>' + o.total_items + '</td>' +
          '<td>' + DineFlow.formatMoney(o.subtotal) + '</td>' +
          '<td><span class="badge badge-' + DineFlow.escapeHtml(o.status) + '">' + DineFlow.escapeHtml(DineFlow.formatStatus(o.status)) + '</span></td>' +
          '<td><div class="btn-row">' +
          '<button type="button" class="btn btn-secondary btn-sm" onclick="changeOrderStatus(' + o.id + ', \'sent_to_kitchen\')">Kitchen</button>' +
          '<button type="button" class="btn btn-secondary btn-sm" onclick="changeOrderStatus(' + o.id + ', \'preparing\')">Preparing</button>' +
          '<button type="button" class="btn btn-success btn-sm" onclick="changeOrderStatus(' + o.id + ', \'served\')">Served</button>' +
          '<button type="button" class="btn btn-danger btn-sm" onclick="changeOrderStatus(' + o.id + ', \'cancelled\')">Cancel</button>' +
          '</div></td>' +
          '</tr>';
      }
    }

    document.getElementById('waiter-active-body').innerHTML =
      activeHtml || DineFlow.emptyTableRow(6, 'No active orders yet.', 'Select a table to create a new order.');
    document.getElementById('waiter-completed-body').innerHTML =
      completedHtml || DineFlow.emptyTableRow(6, 'No completed orders yet.');
  });
}

document.getElementById('refresh-active-btn').addEventListener('click', loadWaiterOrders);
document.getElementById('refresh-completed-btn').addEventListener('click', loadWaiterOrders);

function loadWaiterReservations() {
  DineFlow.api('/api/waiter/reservations', null, function (err, res) {
    if (err || !res.success) return;
    var rows = res.data || [];
    var html = '';
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      var tableTxt = r.table_number ? (r.area_name + ' — ' + r.table_number) : 'Unassigned';
      html +=
        '<tr>' +
        '<td>' + r.id + '</td>' +
        '<td>' + DineFlow.escapeHtml(r.customer_name) + '</td>' +
        '<td>' + DineFlow.escapeHtml(r.customer_phone) + '</td>' +
        '<td>' + DineFlow.escapeHtml(tableTxt) + '</td>' +
        '<td>' + DineFlow.formatDateTime(r.reservation_time) + '</td>' +
        '<td>' + r.party_size + '</td>' +
        '<td><span class="badge badge-' + DineFlow.escapeHtml(r.status) + '">' + DineFlow.escapeHtml(r.status) + '</span></td>' +
        '</tr>';
    }
    document.getElementById('waiter-res-body').innerHTML =
      html || DineFlow.emptyTableRow(7, 'No reservations found.');
  });
}

document.getElementById('refresh-waiter-res-btn').addEventListener('click', loadWaiterReservations);

loadAreasAndTables();
loadMenu();
