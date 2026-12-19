/**
 * File: public/js/management.js
 * Purpose: Management Dashboard logic (live KPIs, filtered orders, area-grouped
 *          table availability, reservations, and SQL-backed sales reports).
 */

var alertBox = document.getElementById('mgmt-alert');

DineFlow.bindLogout('logout-btn');
DineFlow.initNavigation(function (tab) {
  DineFlow.hideAlert(alertBox);
  if (tab === 'overview') loadOverview();
  if (tab === 'orders') loadOrders();
  if (tab === 'tables') loadTableMonitoring();
  if (tab === 'reservations') { loadTablesDropdown(); loadReservations(); }
  if (tab === 'sales') loadSalesReports();
});

function loadOverview() {
  DineFlow.api('/api/management/overview', null, function (err, res) {
    if (err || !res.success) {
      DineFlow.notify(alertBox, err || res.message, 'error');
      return;
    }
    var d = res.data;
    document.getElementById('m-orders-today').textContent = d.totalOrdersToday;
    document.getElementById('m-active-orders').textContent = d.activeOrders;
    document.getElementById('m-completed-orders').textContent = d.completedOrders;
    document.getElementById('m-avail-tables').textContent = d.availableTables;
    document.getElementById('m-occ-tables').textContent = d.occupiedTables;
    document.getElementById('m-reservations').textContent = d.totalReservations;
    document.getElementById('m-today-rev').textContent = DineFlow.formatMoney(d.todayRevenue);
    document.getElementById('m-month-rev').textContent = DineFlow.formatMoney(d.monthlyRevenue);
  });
}

document.getElementById('refresh-mgmt-overview').addEventListener('click', loadOverview);

function loadOrders() {
  var dateVal = document.getElementById('mgmt-order-date').value;
  var statusVal = document.getElementById('mgmt-order-status').value;

  var params = [];
  if (dateVal) params.push('date=' + encodeURIComponent(dateVal));
  if (statusVal) params.push('status=' + encodeURIComponent(statusVal));
  var url = '/api/management/orders' + (params.length > 0 ? '?' + params.join('&') : '');

  var body = document.getElementById('mgmt-orders-body');
  body.innerHTML = '<tr><td colspan="7" class="text-muted">Loading orders...</td></tr>';

  DineFlow.api(url, null, function (err, res) {
    if (err || !res.success) {
      DineFlow.notify(alertBox, err || res.message, 'error');
      return;
    }
    var rows = res.data || [];
    if (rows.length === 0) {
      body.innerHTML = DineFlow.emptyTableRow(7, 'No orders yet.', 'Try clearing date or status filters.');
      return;
    }

    var html = '';
    for (var i = 0; i < rows.length; i++) {
      var o = rows[i];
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
    body.innerHTML = html;
  });
}

function viewOrderDetails(orderId) {
  DineFlow.api('/api/management/orders/' + orderId, null, function (err, res) {
    if (err || !res.success) {
      DineFlow.notify(alertBox, err || res.message, 'error');
      return;
    }
    var o = res.data.order;
    var items = res.data.items || [];
    document.getElementById('mgmt-modal-title').textContent =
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

    document.getElementById('mgmt-modal-body').innerHTML =
      '<p class="mb-12"><strong>Status:</strong> ' + DineFlow.escapeHtml(DineFlow.formatStatus(o.status)) + '</p>' +
      '<div class="table-responsive"><table class="data-table">' +
      '<thead><tr><th>Item</th><th>Qty</th><th>Unit Price</th><th>Total</th></tr></thead>' +
      '<tbody>' + (rowsHtml || DineFlow.emptyTableRow(4, 'No items.')) + '</tbody>' +
      '</table></div>' +
      '<p class="mt-16"><strong>Subtotal: ' + DineFlow.formatMoney(res.data.subtotal) + '</strong></p>';

    document.getElementById('mgmt-order-modal').classList.remove('hidden');
  });
}

document.getElementById('close-mgmt-modal').addEventListener('click', function () {
  document.getElementById('mgmt-order-modal').classList.add('hidden');
});
document.getElementById('mgmt-filter-btn').addEventListener('click', loadOrders);
document.getElementById('mgmt-clear-filter-btn').addEventListener('click', function () {
  document.getElementById('mgmt-order-date').value = '';
  document.getElementById('mgmt-order-status').value = '';
  loadOrders();
});

function loadTableMonitoring() {
  var container = document.getElementById('mgmt-tables-container');
  DineFlow.api('/api/management/tables', null, function (err, res) {
    if (err || !res.success) {
      DineFlow.notify(alertBox, err || res.message, 'error');
      return;
    }

    var rows = res.data || [];
    if (rows.length === 0) {
      container.innerHTML = '<div class="card"><div class="empty-state"><div class="empty-state-title">No active seating areas or tables.</div></div></div>';
      return;
    }

    var grouped = {};
    var areaOrder = [];
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (!grouped[r.area_name]) {
        grouped[r.area_name] = [];
        areaOrder.push(r.area_name);
      }
      grouped[r.area_name].push(r);
    }

    var html = '';
    for (var j = 0; j < areaOrder.length; j++) {
      var areaName = areaOrder[j];
      var list = grouped[areaName];
      html += '<div class="card mb-16"><h3 class="mb-12">' + DineFlow.escapeHtml(areaName) + '</h3><div class="tables-grid">';
      for (var k = 0; k < list.length; k++) {
        var t = list[k];
        var orderLine = t.active_order_id
          ? '<div class="text-muted">Order #' + t.active_order_id + ' (' + DineFlow.formatStatus(t.active_order_status) + ')</div>'
          : '<div class="text-muted">Ready for guests</div>';
        html +=
          '<div class="table-card status-' + DineFlow.escapeHtml(t.status) + '" style="cursor:default;">' +
          '  <div class="table-card-title">' + DineFlow.escapeHtml(t.table_number) + '</div>' +
          '  <div>Seats: ' + t.capacity + '</div>' +
          '  <div style="margin:6px 0;"><span class="badge badge-' + DineFlow.escapeHtml(t.status) + '">' + DineFlow.escapeHtml(t.status) + '</span></div>' +
             orderLine +
          '</div>';
      }
      html += '</div></div>';
    }
    container.innerHTML = html;
  });
}

document.getElementById('refresh-mgmt-tables').addEventListener('click', loadTableMonitoring);

function loadTablesDropdown() {
  DineFlow.api('/api/management/tables', null, function (err, res) {
    if (err || !res.success) return;
    var rows = res.data || [];
    var opts = '<option value="">No table assigned yet</option>';
    for (var i = 0; i < rows.length; i++) {
      opts += '<option value="' + rows[i].id + '">' + DineFlow.escapeHtml(rows[i].area_name + ' — ' + rows[i].table_number) + ' (' + rows[i].status + ')</option>';
    }
    document.getElementById('res-table').innerHTML = opts;
  });
}

function loadReservations() {
  var body = document.getElementById('mgmt-res-body');
  body.innerHTML = '<tr><td colspan="7" class="text-muted">Loading reservations...</td></tr>';

  DineFlow.api('/api/management/reservations', null, function (err, res) {
    if (err || !res.success) {
      DineFlow.notify(alertBox, err || res.message, 'error');
      return;
    }

    var rows = res.data || [];
    if (rows.length === 0) {
      body.innerHTML = DineFlow.emptyTableRow(7, 'No reservations found.', 'Create a reservation using the form on the left.');
      return;
    }

    var html = '';
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      var tableTxt = r.table_number ? (r.area_name + ' — ' + r.table_number) : 'Unassigned';

      html +=
        '<tr>' +
        '<td>' + DineFlow.escapeHtml(r.customer_name) + '</td>' +
        '<td>' + DineFlow.escapeHtml(r.customer_phone) + '</td>' +
        '<td>' + DineFlow.formatDateTime(r.reservation_time) + '</td>' +
        '<td>' + r.party_size + '</td>' +
        '<td>' + DineFlow.escapeHtml(tableTxt) + '</td>' +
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
    body.innerHTML = html;
  });
}

document.getElementById('mgmt-res-form').addEventListener('submit', function (event) {
  event.preventDefault();
  DineFlow.hideAlert(alertBox);

  var name = document.getElementById('res-cust-name').value.trim();
  var phone = document.getElementById('res-cust-phone').value.trim();
  var tableId = document.getElementById('res-table').value;
  var dt = document.getElementById('res-datetime').value;
  var guests = Number(document.getElementById('res-guests').value);
  var notes = document.getElementById('res-notes').value.trim();

  if (!name || !phone || !dt || !guests || guests <= 0) {
    DineFlow.notify(alertBox, 'Customer name, contact number, date/time, and guest count are required.', 'error');
    return;
  }

  DineFlow.api(
    '/api/management/reservations',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customer_name: name,
        customer_phone: phone,
        table_id: tableId ? Number(tableId) : null,
        reservation_time: dt,
        party_size: guests,
        notes: notes
      })
    },
    function (err, res) {
      if (err || !res.success) {
        DineFlow.notify(alertBox, err || res.message, 'error');
        return;
      }
      DineFlow.notify(alertBox, res.message, 'success');
      document.getElementById('mgmt-res-form').reset();
      loadReservations();
      loadTablesDropdown();
      loadOverview();
    }
  );
});

function updateReservationStatus(id, status) {
  DineFlow.api(
    '/api/management/reservations/' + id,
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
      loadOverview();
    }
  );
}

document.getElementById('refresh-mgmt-res').addEventListener('click', loadReservations);

function loadSalesReports() {
  DineFlow.api('/api/management/reports', null, function (err, res) {
    if (err || !res.success) {
      DineFlow.notify(alertBox, err || res.message, 'error');
      return;
    }

    var s = res.data.summary;
    document.getElementById('rep-total-bills').textContent = s.totalBills;
    document.getElementById('rep-paid-bills').textContent = s.paidBills;
    document.getElementById('rep-daily-rev').textContent = DineFlow.formatMoney(s.dailyRevenue);
    document.getElementById('rep-monthly-rev').textContent = DineFlow.formatMoney(s.monthlyRevenue);
    document.getElementById('rep-total-rev').textContent = DineFlow.formatMoney(s.totalRevenue);

    var daily = res.data.dailySales || [];
    var dHtml = '';
    for (var i = 0; i < daily.length; i++) {
      dHtml += '<tr><td>' + daily[i].sale_date + '</td><td>' + daily[i].bill_count + '</td><td>' + DineFlow.formatMoney(daily[i].revenue) + '</td></tr>';
    }
    document.getElementById('rep-daily-body').innerHTML =
      dHtml || DineFlow.emptyTableRow(3, 'No paid bills recorded yet.');

    var methods = res.data.paymentMethods || [];
    var pHtml = '';
    for (var j = 0; j < methods.length; j++) {
      pHtml += '<tr><td>' + DineFlow.escapeHtml(methods[j].payment_method.toUpperCase()) + '</td><td>' + methods[j].payment_count + '</td><td>' + DineFlow.formatMoney(methods[j].total_amount) + '</td></tr>';
    }
    document.getElementById('rep-methods-body').innerHTML =
      pHtml || DineFlow.emptyTableRow(3, 'No payments recorded yet.');

    var monthly = res.data.monthlySales || [];
    var mHtml = '';
    for (var k = 0; k < monthly.length; k++) {
      mHtml += '<tr><td>' + monthly[k].sale_month + '</td><td>' + monthly[k].bill_count + '</td><td>' + DineFlow.formatMoney(monthly[k].revenue) + '</td></tr>';
    }
    document.getElementById('rep-monthly-body').innerHTML =
      mHtml || DineFlow.emptyTableRow(3, 'No monthly sales recorded yet.');
  });
}

document.getElementById('refresh-mgmt-sales').addEventListener('click', loadSalesReports);

loadOverview();
