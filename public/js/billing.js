/**
 * File: public/js/billing.js
 * Purpose: Billing Dashboard logic (orders awaiting billing, backend-calculated
 *          bill generation, duplicate-safe payments, billing/payment history,
 *          and A4 / 80mm printable invoice preview).
 */

var alertBox = document.getElementById('billing-alert');
var selectedOrderData = null;
var currentBillId = null;
var receiptMode = false;

DineFlow.bindLogout('logout-btn');
DineFlow.initNavigation(function (tab) {
  DineFlow.hideAlert(alertBox);
  if (tab === 'checkout') loadBillableOrders();
  if (tab === 'bills-history') loadBillingHistory();
  if (tab === 'payments-history') loadPaymentHistory();
});

function loadBillableOrders() {
  var body = document.getElementById('billable-orders-body');
  body.innerHTML = '<tr><td colspan="7" class="text-muted">Loading orders...</td></tr>';

  DineFlow.api('/api/billing/orders', null, function (err, res) {
    if (err || !res.success) {
      DineFlow.notify(alertBox, err || res.message, 'error');
      return;
    }

    var rows = res.data || [];
    if (rows.length === 0) {
      body.innerHTML = DineFlow.emptyTableRow(7, 'No orders awaiting billing.', 'Orders created by waiters will appear here.');
      return;
    }

    var html = '';
    for (var i = 0; i < rows.length; i++) {
      var o = rows[i];
      var billBadge = o.bill_id
        ? '<span class="badge badge-' + DineFlow.escapeHtml(o.payment_status) + '">Bill #' + o.bill_id + '</span>'
        : '<span class="badge badge-pending">Pending</span>';

      html +=
        '<tr>' +
        '<td>#' + o.id + '</td>' +
        '<td>' + DineFlow.escapeHtml(o.area_name) + ' — ' + DineFlow.escapeHtml(o.table_number) + '</td>' +
        '<td>' + DineFlow.formatDateTime(o.created_at) + '</td>' +
        '<td>' + DineFlow.formatMoney(o.subtotal) + '</td>' +
        '<td><span class="badge badge-' + DineFlow.escapeHtml(o.status) + '">' + DineFlow.escapeHtml(DineFlow.formatStatus(o.status)) + '</span></td>' +
        '<td>' + billBadge + '</td>' +
        '<td><button type="button" class="btn btn-primary btn-sm" onclick="selectOrderForBilling(' + o.id + ')">Select</button></td>' +
        '</tr>';
    }
    body.innerHTML = html;
  });
}

function selectOrderForBilling(orderId) {
  DineFlow.hideAlert(alertBox);
  DineFlow.api('/api/billing/orders/' + orderId, null, function (err, res) {
    if (err || !res.success) {
      DineFlow.notify(alertBox, err || res.message, 'error');
      return;
    }

    selectedOrderData = res.data;
    document.getElementById('bill-workspace').classList.remove('hidden');
    document.getElementById('bill-panel-title').textContent =
      'Order #' + selectedOrderData.order.id + ' — ' + selectedOrderData.order.area_name + ' (' + selectedOrderData.order.table_number + ')';
    document.getElementById('bill-panel-subtitle').textContent =
      'Order Time: ' + DineFlow.formatDateTime(selectedOrderData.order.created_at);

    var items = selectedOrderData.items || [];
    var itemsHtml = '';
    for (var i = 0; i < items.length; i++) {
      itemsHtml +=
        '<tr>' +
        '<td>' + DineFlow.escapeHtml(items[i].item_name) + '</td>' +
        '<td>' + items[i].quantity + '</td>' +
        '<td>' + DineFlow.formatMoney(items[i].unit_price) + '</td>' +
        '<td>' + DineFlow.formatMoney(items[i].line_total) + '</td>' +
        '</tr>';
    }
    document.getElementById('bill-items-body').innerHTML =
      itemsHtml || DineFlow.emptyTableRow(4, 'No items in this order.');

    if (selectedOrderData.existingBill) {
      showExistingBillPanel(selectedOrderData.existingBill);
    } else {
      currentBillId = null;
      document.getElementById('generate-bill-form').classList.remove('hidden');
      document.getElementById('payment-section').classList.add('hidden');
      document.getElementById('tax-percent').value = selectedOrderData.defaultTaxPercent !== undefined ? selectedOrderData.defaultTaxPercent : 5;
      document.getElementById('discount-percent').value = 0;
      updateBillPreview();
    }
  });
}

function updateBillPreview() {
  if (!selectedOrderData) return;
  var subtotal = Number(selectedOrderData.subtotal) || 0;
  var taxPct = Math.max(0, Math.min(100, Number(document.getElementById('tax-percent').value) || 0));
  var discPct = Math.max(0, Math.min(100, Number(document.getElementById('discount-percent').value) || 0));

  var estTax = (subtotal * taxPct) / 100;
  var estDisc = (subtotal * discPct) / 100;
  var estTotal = Math.max(0, subtotal + estTax - estDisc);

  document.getElementById('preview-subtotal').textContent = DineFlow.formatMoney(subtotal);
  document.getElementById('preview-tax').textContent = DineFlow.formatMoney(estTax);
  document.getElementById('preview-discount').textContent = '-' + DineFlow.formatMoney(estDisc);
  document.getElementById('preview-total').textContent = DineFlow.formatMoney(estTotal);
}

function showExistingBillPanel(bill) {
  currentBillId = bill.id;
  document.getElementById('generate-bill-form').classList.add('hidden');
  document.getElementById('payment-section').classList.remove('hidden');
  document.getElementById('saved-bill-number').textContent = 'INV-' + String(bill.id).padStart(4, '0');
  document.getElementById('saved-subtotal').textContent = DineFlow.formatMoney(bill.subtotal);
  document.getElementById('saved-tax').textContent = DineFlow.formatMoney(bill.tax_amount);
  document.getElementById('saved-discount').textContent = '-' + DineFlow.formatMoney(bill.discount_amount);
  document.getElementById('saved-total').textContent = DineFlow.formatMoney(bill.total_amount);
}

document.getElementById('tax-percent').addEventListener('input', updateBillPreview);
document.getElementById('discount-percent').addEventListener('input', updateBillPreview);
document.getElementById('refresh-billable-btn').addEventListener('click', loadBillableOrders);

document.getElementById('generate-bill-form').addEventListener('submit', function (event) {
  event.preventDefault();
  if (!selectedOrderData) return;

  var taxPercent = Number(document.getElementById('tax-percent').value);
  var discountPercent = Number(document.getElementById('discount-percent').value);

  if (isNaN(taxPercent) || taxPercent < 0 || taxPercent > 100 || isNaN(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    DineFlow.notify(alertBox, 'Tax and discount percentages must be between 0 and 100.', 'error');
    return;
  }

  DineFlow.api(
    '/api/billing/bills',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        order_id: selectedOrderData.order.id,
        tax_percent: taxPercent,
        discount_percent: discountPercent
      })
    },
    function (err, res) {
      if (err || !res.success) {
        DineFlow.notify(alertBox, err || res.message, 'error');
        return;
      }
      DineFlow.notify(alertBox, res.message, 'success');
      showExistingBillPanel(res.data);
      loadBillableOrders();
    }
  );
});

document.getElementById('payment-form').addEventListener('submit', function (event) {
  event.preventDefault();
  if (!currentBillId) return;

  var method = document.getElementById('payment-method').value;
  DineFlow.api(
    '/api/billing/payments',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bill_id: currentBillId, payment_method: method })
    },
    function (err, res) {
      if (err || !res.success) {
        DineFlow.notify(alertBox, err || res.message, 'error');
        return;
      }
      DineFlow.notify(alertBox, res.message, 'success');
      var paidBillId = currentBillId;
      currentBillId = null;
      selectedOrderData = null;
      document.getElementById('bill-workspace').classList.add('hidden');
      document.getElementById('bill-panel-title').textContent = 'Select an Order';
      document.getElementById('bill-panel-subtitle').textContent = 'Order items, tax, and payment options will appear here.';
      loadBillableOrders();
      openInvoiceModal(paidBillId);
    }
  );
});

document.getElementById('preview-invoice-btn').addEventListener('click', function () {
  if (currentBillId) openInvoiceModal(currentBillId);
});

function loadBillingHistory() {
  var body = document.getElementById('bills-history-body');
  body.innerHTML = '<tr><td colspan="10" class="text-muted">Loading billing history...</td></tr>';

  DineFlow.api('/api/billing/bills', null, function (err, res) {
    if (err || !res.success) {
      DineFlow.notify(alertBox, err || res.message, 'error');
      return;
    }

    var rows = res.data || [];
    if (rows.length === 0) {
      body.innerHTML = DineFlow.emptyTableRow(10, 'No bills generated yet.');
      return;
    }

    var html = '';
    for (var i = 0; i < rows.length; i++) {
      var b = rows[i];
      html +=
        '<tr>' +
        '<td>INV-' + String(b.id).padStart(4, '0') + '</td>' +
        '<td>#' + b.order_id + '</td>' +
        '<td>' + DineFlow.escapeHtml(b.area_name) + ' — ' + DineFlow.escapeHtml(b.table_number) + '</td>' +
        '<td>' + DineFlow.formatMoney(b.subtotal) + '</td>' +
        '<td>' + DineFlow.formatMoney(b.tax_amount) + '</td>' +
        '<td>' + DineFlow.formatMoney(b.discount_amount) + '</td>' +
        '<td><strong>' + DineFlow.formatMoney(b.total_amount) + '</strong></td>' +
        '<td>' + DineFlow.escapeHtml(b.payment_method ? b.payment_method.toUpperCase() : '-') + '</td>' +
        '<td><span class="badge badge-' + DineFlow.escapeHtml(b.payment_status) + '">' + DineFlow.escapeHtml(b.payment_status) + '</span></td>' +
        '<td><div class="btn-row">' +
        '<button type="button" class="btn btn-secondary btn-sm" onclick="openInvoiceModal(' + b.id + ')">Invoice</button>' +
        '<button type="button" class="btn btn-danger btn-sm" onclick="deleteBill(' + b.id + ')">Delete</button>' +
        '</div></td>' +
        '</tr>';
    }
    body.innerHTML = html;
  });
}

function deleteBill(billId) {
  DineFlow.confirmAction(
    'Delete Bill',
    'Are you sure you want to delete bill INV-' + String(billId).padStart(4, '0') + '? Any linked payment record will also be removed.',
    function () {
      DineFlow.api('/api/billing/bills/' + billId, { method: 'DELETE' }, function (err, res) {
        if (err || !res.success) {
          DineFlow.notify(alertBox, err || res.message, 'error');
          return;
        }
        DineFlow.notify(alertBox, res.message, 'success');
        if (currentBillId === billId) {
          currentBillId = null;
          selectedOrderData = null;
          document.getElementById('bill-workspace').classList.add('hidden');
          document.getElementById('bill-panel-title').textContent = 'Select an Order';
          document.getElementById('bill-panel-subtitle').textContent = 'Order items, tax, and payment options will appear here.';
        }
        loadBillingHistory();
        loadBillableOrders();
      });
    }
  );
}

function loadPaymentHistory() {
  var body = document.getElementById('payments-history-body');
  body.innerHTML = '<tr><td colspan="7" class="text-muted">Loading payment records...</td></tr>';

  DineFlow.api('/api/billing/payments', null, function (err, res) {
    if (err || !res.success) {
      DineFlow.notify(alertBox, err || res.message, 'error');
      return;
    }

    var rows = res.data || [];
    if (rows.length === 0) {
      body.innerHTML = DineFlow.emptyTableRow(7, 'No payments recorded yet.');
      return;
    }

    var html = '';
    for (var i = 0; i < rows.length; i++) {
      var p = rows[i];
      html +=
        '<tr>' +
        '<td>#' + p.id + '</td>' +
        '<td>INV-' + String(p.bill_id).padStart(4, '0') + '</td>' +
        '<td>#' + p.order_id + '</td>' +
        '<td>' + DineFlow.escapeHtml(p.table_number) + '</td>' +
        '<td>' + DineFlow.escapeHtml(p.payment_method.toUpperCase()) + '</td>' +
        '<td><strong>' + DineFlow.formatMoney(p.amount) + '</strong></td>' +
        '<td>' + DineFlow.formatDateTime(p.paid_at) + '</td>' +
        '</tr>';
    }
    body.innerHTML = html;
  });
}

function openInvoiceModal(billId) {
  DineFlow.api('/api/billing/bills/' + billId, null, function (err, res) {
    if (err || !res.success) {
      DineFlow.notify(alertBox, err || res.message, 'error');
      return;
    }

    var b = res.data.bill;
    var items = res.data.items || [];
    var r = res.data.restaurant || { restaurantName: 'DineFlow' };
    var invoiceNo = 'INV-' + String(b.id).padStart(4, '0');
    var taxPctDisplay = Number(b.subtotal) > 0
      ? ((Number(b.tax_amount) / Number(b.subtotal)) * 100).toFixed(1).replace(/\.0$/, '') + '%'
      : '0%';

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

    var addressLine = r.address ? '<div class="text-muted">' + DineFlow.escapeHtml(r.address) + '</div>' : '';
    var contactParts = [];
    if (r.phone) contactParts.push('Tel: ' + DineFlow.escapeHtml(r.phone));
    if (r.gstin) contactParts.push('GSTIN: ' + DineFlow.escapeHtml(r.gstin));
    var contactLine = contactParts.length > 0 ? '<div class="text-muted">' + contactParts.join(' | ') + '</div>' : '';

    document.getElementById('invoice-content').innerHTML =
      '<div class="invoice-brand-header">' +
      '  <h2>' + DineFlow.escapeHtml(r.restaurantName || 'DineFlow') + '</h2>' +
         addressLine +
         contactLine +
      '</div>' +
      '<div class="invoice-meta">' +
      '  <div>' +
      '    <div><strong>Invoice #:</strong> ' + invoiceNo + '</div>' +
      '    <div><strong>Order #:</strong> #' + b.order_id + '</div>' +
      '    <div><strong>Table:</strong> ' + DineFlow.escapeHtml(b.area_name) + ' — ' + DineFlow.escapeHtml(b.table_number) + '</div>' +
      '  </div>' +
      '  <div style="text-align:right;">' +
      '    <div><strong>Date:</strong> ' + DineFlow.formatDateTime(b.created_at) + '</div>' +
      '    <div><strong>Status:</strong> ' + DineFlow.escapeHtml(b.payment_status.toUpperCase()) + '</div>' +
      '    <div><strong>Payment Method:</strong> ' + DineFlow.escapeHtml(b.payment_method ? b.payment_method.toUpperCase() : 'Unpaid') + '</div>' +
      '  </div>' +
      '</div>' +
      '<div class="table-responsive"><table class="data-table">' +
      '  <thead><tr><th>Item</th><th>Qty</th><th>Unit Price</th><th>Amount</th></tr></thead>' +
      '  <tbody>' + rowsHtml + '</tbody>' +
      '</table></div>' +
      '<div class="invoice-totals">' +
      '  <div class="invoice-row"><span>Subtotal:</span><span>' + DineFlow.formatMoney(b.subtotal) + '</span></div>' +
      '  <div class="invoice-row"><span>Tax (' + taxPctDisplay + '):</span><span>' + DineFlow.formatMoney(b.tax_amount) + '</span></div>' +
      '  <div class="invoice-row"><span>Discount:</span><span>-' + DineFlow.formatMoney(b.discount_amount) + '</span></div>' +
      '  <div class="invoice-row grand-total"><span>Grand Total:</span><span>' + DineFlow.formatMoney(b.total_amount) + '</span></div>' +
      '</div>' +
      '<div class="invoice-footer">' + DineFlow.escapeHtml(r.invoiceFooter || 'Thank you for dining with us!') + '</div>';

    document.getElementById('print-invoice-root').classList.remove('hidden');
  });
}

document.getElementById('toggle-receipt-mode').addEventListener('click', function () {
  receiptMode = !receiptMode;
  var sheet = document.getElementById('invoice-content');
  if (receiptMode) {
    sheet.classList.add('receipt-mode');
    this.textContent = 'Switch to A4 Layout';
  } else {
    sheet.classList.remove('receipt-mode');
    this.textContent = 'Switch to 80mm Receipt';
  }
});

document.getElementById('print-invoice-btn').addEventListener('click', function () {
  window.print();
});

document.getElementById('close-invoice-modal').addEventListener('click', function () {
  document.getElementById('print-invoice-root').classList.add('hidden');
});

document.getElementById('refresh-bills-btn').addEventListener('click', loadBillingHistory);
document.getElementById('refresh-payments-btn').addEventListener('click', loadPaymentHistory);

loadBillableOrders();
