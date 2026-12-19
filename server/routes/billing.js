/**
 * File: server/routes/billing.js
 * Purpose: Express router for the Billing Dashboard backed by MongoDB.
 */

var express = require('express');
var models = require('../models');
var auth = require('../middleware/auth');
var helpers = require('../utils/helpers');

var router = express.Router();
var VALID_PAYMENT_METHODS = ['cash', 'upi', 'card'];
var OPEN_STATUSES = ['pending', 'sent_to_kitchen', 'preparing', 'served'];

async function buildLookupMaps() {
  var tables = await models.RestaurantTable.find().lean();
  var areas = await models.RestaurantArea.find().lean();
  var menuItems = await models.MenuItem.find().lean();

  var areaMap = {};
  areas.forEach(function (a) { areaMap[a.id] = a; });
  var tableMap = {};
  tables.forEach(function (t) { tableMap[t.id] = t; });
  var menuMap = {};
  menuItems.forEach(function (m) { menuMap[m.id] = m; });

  return { areaMap: areaMap, tableMap: tableMap, menuMap: menuMap };
}

function calcOrderSubtotal(items) {
  var totalItems = 0;
  var subtotal = 0;
  for (var i = 0; i < (items || []).length; i++) {
    totalItems += Number(items[i].quantity || 0);
    subtotal += Number(items[i].quantity || 0) * Number(items[i].unit_price || 0);
  }
  return { totalItems: totalItems, subtotal: helpers.roundMoney(subtotal) };
}

// 1. ORDERS AWAITING BILLING
router.get('/orders', auth.requireApiRole(['admin', 'billing', 'management']), async function (req, res) {
  try {
    var maps = await buildLookupMaps();
    var orders = await models.Order.find({ status: { $in: OPEN_STATUSES } })
      .sort({ created_at: -1, id: -1 })
      .lean();
    var orderIds = orders.map(function (o) { return o.id; });
    var bills = await models.Bill.find({ order_id: { $in: orderIds } }).lean();
    var billByOrder = {};
    bills.forEach(function (b) { billByOrder[b.order_id] = b; });

    var rows = [];
    orders.forEach(function (o) {
      var bill = billByOrder[o.id] || null;
      if (bill && bill.payment_status === 'paid') return;

      var tbl = maps.tableMap[o.table_id] || {};
      var area = maps.areaMap[tbl.area_id] || {};
      var sums = calcOrderSubtotal(o.items);

      rows.push({
        id: o.id,
        table_id: o.table_id,
        status: o.status,
        created_at: o.created_at,
        table_number: tbl.table_number || '-',
        area_name: area.name || '-',
        bill_id: bill ? bill.id : null,
        payment_status: bill ? bill.payment_status : null,
        total_items: sums.totalItems,
        subtotal: sums.subtotal
      });
    });

    res.status(200).json({ success: true, data: rows });
  } catch (err) {
    console.error('Error loading billable orders:', err.message);
    res.status(500).json({ success: false, message: 'Failed to load orders for billing.' });
  }
});

router.get('/orders/:id', auth.requireApiRole(['admin', 'billing', 'management']), async function (req, res) {
  try {
    var orderId = Number(req.params.id);
    if (!orderId) {
      return res.status(400).json({ success: false, message: 'Valid order ID is required.' });
    }

    var order = await models.Order.findOne({ id: orderId }).lean();
    if (!order) return res.status(404).json({ success: false, message: 'Order not found.' });

    var maps = await buildLookupMaps();
    var tbl = maps.tableMap[order.table_id] || {};
    var area = maps.areaMap[tbl.area_id] || {};

    var itemRows = (order.items || []).map(function (it) {
      var m = maps.menuMap[it.menu_item_id] || {};
      var lineTotal = helpers.roundMoney(Number(it.quantity) * Number(it.unit_price));
      return {
        id: it.id,
        item_name: m.name || ('Item #' + it.menu_item_id),
        quantity: it.quantity,
        unit_price: it.unit_price,
        line_total: lineTotal
      };
    });

    var sums = calcOrderSubtotal(order.items);
    var existingBill = await models.Bill.findOne({ order_id: orderId }).lean();
    var settings = await helpers.readRestaurantSettings();

    res.status(200).json({
      success: true,
      data: {
        order: {
          id: order.id,
          table_id: order.table_id,
          status: order.status,
          created_at: order.created_at,
          table_number: tbl.table_number || '-',
          area_name: area.name || '-'
        },
        items: itemRows,
        subtotal: sums.subtotal,
        defaultTaxPercent: settings.defaultTaxPercent,
        existingBill: existingBill || null
      }
    });
  } catch (err) {
    console.error('Error loading billing order details:', err.message);
    res.status(500).json({ success: false, message: 'Failed to load order.' });
  }
});

// 2. GENERATE BILL
router.post('/bills', auth.requireApiRole(['admin', 'billing']), async function (req, res) {
  try {
    var settings = await helpers.readRestaurantSettings();
    var orderId = Number(req.body.order_id);
    var taxPercent = req.body.tax_percent !== undefined && req.body.tax_percent !== ''
      ? Number(req.body.tax_percent)
      : settings.defaultTaxPercent;
    var discountPercent = req.body.discount_percent !== undefined && req.body.discount_percent !== ''
      ? Number(req.body.discount_percent)
      : 0;

    if (!orderId || isNaN(taxPercent) || taxPercent < 0 || taxPercent > 100 || isNaN(discountPercent) || discountPercent < 0 || discountPercent > 100) {
      return res.status(400).json({
        success: false,
        message: 'Valid order ID, tax percentage (0-100), and discount percentage (0-100) are required.'
      });
    }

    var order = await models.Order.findOne({ id: orderId }).lean();
    if (!order) return res.status(404).json({ success: false, message: 'Order not found.' });
    if (order.status === 'cancelled') {
      return res.status(400).json({ success: false, message: 'Cannot generate a bill for a cancelled order.' });
    }

    var existingBill = await models.Bill.findOne({ order_id: orderId }).lean();
    if (existingBill) {
      return res.status(409).json({
        success: false,
        message: 'A bill (#' + existingBill.id + ') has already been generated for this order.'
      });
    }

    if (!order.items || order.items.length === 0) {
      return res.status(400).json({ success: false, message: 'Cannot bill an order with zero items.' });
    }

    var sums = calcOrderSubtotal(order.items);
    var calc = helpers.calculateBillAmounts(sums.subtotal, taxPercent, discountPercent);
    var billId = await models.getNextId('bill_id');

    var created = await models.Bill.create({
      id: billId,
      order_id: orderId,
      billed_by: req.currentUser.id,
      subtotal: calc.subtotal,
      tax_amount: calc.taxAmount,
      discount_amount: calc.discountAmount,
      total_amount: calc.totalAmount,
      payment_status: 'unpaid'
    });

    res.status(201).json({
      success: true,
      message: 'Bill #' + created.id + ' generated successfully.',
      data: {
        id: created.id,
        order_id: created.order_id,
        subtotal: created.subtotal,
        tax_amount: created.tax_amount,
        discount_amount: created.discount_amount,
        total_amount: created.total_amount,
        payment_status: created.payment_status
      }
    });
  } catch (err) {
    console.error('Error creating bill:', err.message);
    res.status(500).json({ success: false, message: 'Failed to generate bill.' });
  }
});

// 3. BILLING HISTORY, INVOICE DETAILS & PAYMENTS
router.get('/bills', auth.requireApiRole(['admin', 'billing', 'management']), async function (req, res) {
  try {
    var maps = await buildLookupMaps();
    var bills = await models.Bill.find().sort({ created_at: -1, id: -1 }).lean();
    var orders = await models.Order.find().lean();
    var payments = await models.Payment.find().lean();

    var orderMap = {};
    orders.forEach(function (o) { orderMap[o.id] = o; });
    var payByBill = {};
    payments.forEach(function (p) { payByBill[p.bill_id] = p; });

    var rows = bills.map(function (b) {
      var ord = orderMap[b.order_id] || {};
      var tbl = maps.tableMap[ord.table_id] || {};
      var area = maps.areaMap[tbl.area_id] || {};
      var pay = payByBill[b.id] || null;
      return {
        id: b.id,
        order_id: b.order_id,
        subtotal: b.subtotal,
        tax_amount: b.tax_amount,
        discount_amount: b.discount_amount,
        total_amount: b.total_amount,
        payment_status: b.payment_status,
        created_at: b.created_at,
        table_number: tbl.table_number || '-',
        area_name: area.name || '-',
        payment_method: pay ? pay.payment_method : null,
        paid_at: pay ? pay.paid_at : null
      };
    });

    res.status(200).json({ success: true, data: rows });
  } catch (err) {
    console.error('Error fetching bills:', err.message);
    res.status(500).json({ success: false, message: 'Failed to load billing history.' });
  }
});

router.get('/bills/:id', auth.requireApiRole(['admin', 'billing', 'management']), async function (req, res) {
  try {
    var billId = Number(req.params.id);
    if (!billId) {
      return res.status(400).json({ success: false, message: 'Valid bill ID is required.' });
    }

    var b = await models.Bill.findOne({ id: billId }).lean();
    if (!b) return res.status(404).json({ success: false, message: 'Bill not found.' });

    var ord = await models.Order.findOne({ id: b.order_id }).lean();
    var pay = await models.Payment.findOne({ bill_id: b.id }).lean();
    var maps = await buildLookupMaps();
    var tbl = ord ? (maps.tableMap[ord.table_id] || {}) : {};
    var area = maps.areaMap[tbl.area_id] || {};

    var itemRows = ord ? (ord.items || []).map(function (it) {
      var m = maps.menuMap[it.menu_item_id] || {};
      return {
        item_name: m.name || ('Item #' + it.menu_item_id),
        quantity: it.quantity,
        unit_price: it.unit_price,
        line_total: helpers.roundMoney(Number(it.quantity) * Number(it.unit_price))
      };
    }) : [];

    var settings = await helpers.readRestaurantSettings();

    res.status(200).json({
      success: true,
      data: {
        bill: {
          id: b.id,
          order_id: b.order_id,
          subtotal: b.subtotal,
          tax_amount: b.tax_amount,
          discount_amount: b.discount_amount,
          total_amount: b.total_amount,
          payment_status: b.payment_status,
          created_at: b.created_at,
          table_number: tbl.table_number || '-',
          area_name: area.name || '-',
          payment_method: pay ? pay.payment_method : null,
          amount_paid: pay ? pay.amount : null,
          paid_at: pay ? pay.paid_at : null
        },
        items: itemRows,
        restaurant: settings
      }
    });
  } catch (err) {
    console.error('Error loading invoice:', err.message);
    res.status(500).json({ success: false, message: 'Failed to load invoice.' });
  }
});

router.get('/payments', auth.requireApiRole(['admin', 'billing', 'management']), async function (req, res) {
  try {
    var maps = await buildLookupMaps();
    var payments = await models.Payment.find().sort({ paid_at: -1, id: -1 }).lean();
    var bills = await models.Bill.find().lean();
    var orders = await models.Order.find().lean();

    var billMap = {};
    bills.forEach(function (b) { billMap[b.id] = b; });
    var orderMap = {};
    orders.forEach(function (o) { orderMap[o.id] = o; });

    var rows = payments.map(function (p) {
      var bill = billMap[p.bill_id] || {};
      var ord = orderMap[bill.order_id] || {};
      var tbl = maps.tableMap[ord.table_id] || {};
      return {
        id: p.id,
        bill_id: p.bill_id,
        order_id: bill.order_id || null,
        payment_method: p.payment_method,
        amount: p.amount,
        paid_at: p.paid_at,
        table_number: tbl.table_number || '-'
      };
    });

    res.status(200).json({ success: true, data: rows });
  } catch (err) {
    console.error('Error loading payment history:', err.message);
    res.status(500).json({ success: false, message: 'Failed to load payment history.' });
  }
});

router.post('/payments', auth.requireApiRole(['admin', 'billing']), async function (req, res) {
  try {
    var billId = Number(req.body.bill_id);
    var paymentMethod = req.body.payment_method ? String(req.body.payment_method).trim() : '';

    if (!billId || VALID_PAYMENT_METHODS.indexOf(paymentMethod) === -1) {
      return res.status(400).json({
        success: false,
        message: 'Valid bill ID and payment method (cash, upi, or card) are required.'
      });
    }

    var bill = await models.Bill.findOne({ id: billId });
    if (!bill) return res.status(404).json({ success: false, message: 'Bill not found.' });

    if (bill.payment_status === 'paid') {
      return res.status(409).json({
        success: false,
        message: 'Bill #' + bill.id + ' is already paid. Duplicate payment blocked.'
      });
    }

    var existingPay = await models.Payment.findOne({ bill_id: billId }).lean();
    if (existingPay) {
      return res.status(409).json({
        success: false,
        message: 'A payment already exists for Bill #' + bill.id + '.'
      });
    }

    var order = await models.Order.findOne({ id: bill.order_id });
    if (!order) return res.status(404).json({ success: false, message: 'Linked order not found.' });

    // Atomically mark bill unpaid -> paid first to prevent race-condition double payments
    var updatedBill = await models.Bill.findOneAndUpdate(
      { id: bill.id, payment_status: 'unpaid' },
      { $set: { payment_status: 'paid' } },
      { new: true }
    );
    if (!updatedBill) {
      return res.status(409).json({
        success: false,
        message: 'Bill #' + bill.id + ' is already paid.'
      });
    }

    var paymentId = await models.getNextId('payment_id');
    await models.Payment.create({
      id: paymentId,
      bill_id: bill.id,
      received_by: req.currentUser.id,
      payment_method: paymentMethod,
      amount: bill.total_amount
    });

    await models.Order.updateOne({ id: order.id }, { $set: { status: 'billed' } });
    await models.RestaurantTable.updateOne({ id: order.table_id }, { $set: { status: 'available' } });

    res.status(201).json({
      success: true,
      message: 'Payment recorded for Bill #' + bill.id + '. Table is now available.',
      data: {
        paymentId: paymentId,
        billId: bill.id,
        amount: bill.total_amount,
        paymentMethod: paymentMethod
      }
    });
  } catch (err) {
    console.error('Error recording payment:', err.message);
    res.status(500).json({ success: false, message: 'Failed to record payment.' });
  }
});

router.delete('/bills/:id', auth.requireApiRole(['admin', 'billing']), async function (req, res) {
  try {
    var billId = Number(req.params.id);
    if (!billId) {
      return res.status(400).json({ success: false, message: 'Valid bill ID is required.' });
    }

    var bill = await models.Bill.findOne({ id: billId });
    if (!bill) return res.status(404).json({ success: false, message: 'Bill not found.' });

    var wasPaid = bill.payment_status === 'paid';
    await models.Payment.deleteMany({ bill_id: billId });
    await models.Bill.deleteOne({ id: billId });

    if (wasPaid) {
      await models.Order.updateOne(
        { id: bill.order_id, status: 'billed' },
        { $set: { status: 'cancelled' } }
      );
    }

    res.status(200).json({
      success: true,
      message: 'Bill INV-' + String(billId).padStart(4, '0') + ' deleted successfully.'
    });
  } catch (err) {
    console.error('Error deleting bill:', err.message);
    res.status(500).json({ success: false, message: 'Failed to delete bill.' });
  }
});

module.exports = router;
