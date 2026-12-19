/**
 * File: server/routes/management.js
 * Purpose: Express router for the Management Dashboard backed by MongoDB.
 */

var express = require('express');
var models = require('../models');
var auth = require('../middleware/auth');
var helpers = require('../utils/helpers');

var router = express.Router();

var VALID_RESERVATION_STATUSES = ['confirmed', 'seated', 'completed', 'cancelled'];
var OPEN_ORDER_STATUSES = ['pending', 'sent_to_kitchen', 'preparing', 'served'];

router.use(auth.requireApiRole(['admin', 'management']));

function isSameLocalDay(d, ref) {
  return d.getFullYear() === ref.getFullYear() &&
    d.getMonth() === ref.getMonth() &&
    d.getDate() === ref.getDate();
}

function isSameLocalMonth(d, ref) {
  return d.getFullYear() === ref.getFullYear() && d.getMonth() === ref.getMonth();
}

function formatDateKey(d) {
  var y = d.getFullYear();
  var m = String(d.getMonth() + 1).padStart(2, '0');
  var day = String(d.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + day;
}

function calcOrderSummary(items) {
  var totalItems = 0;
  var subtotal = 0;
  for (var i = 0; i < (items || []).length; i++) {
    totalItems += Number(items[i].quantity || 0);
    subtotal += Number(items[i].quantity || 0) * Number(items[i].unit_price || 0);
  }
  return { totalItems: totalItems, subtotal: helpers.roundMoney(subtotal) };
}

// 1. OVERVIEW KPIs
router.get('/overview', async function (req, res) {
  try {
    var now = new Date();
    var orders = await models.Order.find().lean();
    var tables = await models.RestaurantTable.find().lean();
    var reservations = await models.Reservation.find().lean();
    var paidBills = await models.Bill.find({ payment_status: 'paid' }).lean();

    var totalOrdersToday = 0;
    var activeOrders = 0;
    var completedOrders = 0;
    orders.forEach(function (o) {
      if (isSameLocalDay(new Date(o.created_at), now)) totalOrdersToday++;
      if (OPEN_ORDER_STATUSES.indexOf(o.status) !== -1) activeOrders++;
      if (o.status === 'billed') completedOrders++;
    });

    var availableTables = 0;
    var occupiedTables = 0;
    var reservedTables = 0;
    tables.forEach(function (t) {
      if (t.status === 'available') availableTables++;
      if (t.status === 'occupied') occupiedTables++;
      if (t.status === 'reserved') reservedTables++;
    });

    var pendingReservations = reservations.filter(function (r) { return r.status === 'confirmed'; }).length;

    var todayRevenue = 0;
    var monthlyRevenue = 0;
    paidBills.forEach(function (b) {
      var d = new Date(b.created_at);
      if (isSameLocalDay(d, now)) todayRevenue += Number(b.total_amount || 0);
      if (isSameLocalMonth(d, now)) monthlyRevenue += Number(b.total_amount || 0);
    });

    res.status(200).json({
      success: true,
      data: {
        totalOrdersToday: totalOrdersToday,
        activeOrders: activeOrders,
        completedOrders: completedOrders,
        availableTables: availableTables,
        occupiedTables: occupiedTables,
        reservedTables: reservedTables,
        totalReservations: reservations.length,
        pendingReservations: pendingReservations,
        todayRevenue: helpers.roundMoney(todayRevenue),
        monthlyRevenue: helpers.roundMoney(monthlyRevenue)
      }
    });
  } catch (err) {
    console.error('Error fetching management overview:', err.message);
    res.status(500).json({ success: false, message: 'Failed to load restaurant overview.' });
  }
});

// 2. ORDER MONITORING
router.get('/orders', async function (req, res) {
  try {
    var status = req.query.status ? String(req.query.status).trim() : '';
    var date = req.query.date ? String(req.query.date).trim() : '';

    var query = {};
    if (status) query.status = status;

    var orders = await models.Order.find(query).sort({ created_at: -1, id: -1 }).lean();
    if (date) {
      orders = orders.filter(function (o) {
        return formatDateKey(new Date(o.created_at)) === date;
      });
    }

    var tables = await models.RestaurantTable.find().lean();
    var areas = await models.RestaurantArea.find().lean();
    var areaMap = {};
    areas.forEach(function (a) { areaMap[a.id] = a; });
    var tableMap = {};
    tables.forEach(function (t) { tableMap[t.id] = t; });

    var rows = orders.map(function (o) {
      var tbl = tableMap[o.table_id] || {};
      var area = areaMap[tbl.area_id] || {};
      var sums = calcOrderSummary(o.items);
      return {
        id: o.id,
        status: o.status,
        created_at: o.created_at,
        table_number: tbl.table_number || '-',
        area_name: area.name || '-',
        total_items: sums.totalItems,
        subtotal: sums.subtotal
      };
    });

    res.status(200).json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to load orders.' });
  }
});

router.get('/orders/:id', async function (req, res) {
  try {
    var orderId = Number(req.params.id);
    if (!orderId) return res.status(400).json({ success: false, message: 'Valid order ID is required.' });

    var order = await models.Order.findOne({ id: orderId }).lean();
    if (!order) return res.status(404).json({ success: false, message: 'Order not found.' });

    var tbl = await models.RestaurantTable.findOne({ id: order.table_id }).lean();
    var area = tbl ? await models.RestaurantArea.findOne({ id: tbl.area_id }).lean() : null;
    var menuItems = await models.MenuItem.find().lean();
    var menuMap = {};
    menuItems.forEach(function (m) { menuMap[m.id] = m; });

    var itemRows = (order.items || []).map(function (it) {
      var m = menuMap[it.menu_item_id] || {};
      return {
        item_name: m.name || ('Item #' + it.menu_item_id),
        quantity: it.quantity,
        unit_price: it.unit_price,
        line_total: helpers.roundMoney(Number(it.quantity) * Number(it.unit_price))
      };
    });

    var sums = calcOrderSummary(order.items);

    res.status(200).json({
      success: true,
      data: {
        order: {
          id: order.id,
          status: order.status,
          created_at: order.created_at,
          table_number: tbl ? tbl.table_number : '-',
          area_name: area ? area.name : '-'
        },
        items: itemRows,
        subtotal: sums.subtotal
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to load order.' });
  }
});

// 3. TABLE MONITORING
router.get('/tables', async function (req, res) {
  try {
    var activeAreas = await models.RestaurantArea.find({ is_active: true }).sort({ id: 1 }).lean();
    var areaMap = {};
    var areaIds = [];
    activeAreas.forEach(function (a) {
      areaMap[a.id] = a;
      areaIds.push(a.id);
    });

    var tables = await models.RestaurantTable.find({ area_id: { $in: areaIds } })
      .sort({ area_id: 1, table_number: 1 })
      .lean();
    var openOrders = await models.Order.find({ status: { $in: OPEN_ORDER_STATUSES } }).lean();
    var orderByTable = {};
    openOrders.forEach(function (o) { orderByTable[o.table_id] = o; });

    var rows = tables.map(function (t) {
      var ord = orderByTable[t.id] || null;
      return {
        id: t.id,
        area_id: t.area_id,
        area_name: areaMap[t.area_id] ? areaMap[t.area_id].name : '-',
        table_number: t.table_number,
        capacity: t.capacity,
        status: t.status,
        active_order_id: ord ? ord.id : null,
        active_order_status: ord ? ord.status : null
      };
    });

    res.status(200).json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to load table availability.' });
  }
});

// 4. RESERVATIONS MANAGEMENT
router.get('/reservations', async function (req, res) {
  try {
    var reservations = await models.Reservation.find().sort({ reservation_time: -1, id: -1 }).lean();
    var customers = await models.Customer.find().lean();
    var tables = await models.RestaurantTable.find().lean();
    var areas = await models.RestaurantArea.find().lean();

    var custMap = {};
    customers.forEach(function (c) { custMap[c.id] = c; });
    var tableMap = {};
    tables.forEach(function (t) { tableMap[t.id] = t; });
    var areaMap = {};
    areas.forEach(function (a) { areaMap[a.id] = a; });

    var rows = reservations.map(function (r) {
      var c = custMap[r.customer_id] || {};
      var tbl = r.table_id ? (tableMap[r.table_id] || {}) : {};
      var area = tbl.area_id ? (areaMap[tbl.area_id] || {}) : {};
      return {
        id: r.id,
        reservation_time: r.reservation_time,
        party_size: r.party_size,
        status: r.status,
        notes: r.notes,
        customer_name: c.name || '-',
        customer_phone: c.phone || '-',
        table_id: r.table_id || null,
        table_number: tbl.table_number || null,
        area_name: area.name || null
      };
    });

    res.status(200).json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to load reservations.' });
  }
});

router.post('/reservations', async function (req, res) {
  try {
    var customerName = req.body.customer_name ? String(req.body.customer_name).trim() : '';
    var customerPhone = req.body.customer_phone ? String(req.body.customer_phone).trim() : '';
    var tableId = req.body.table_id ? Number(req.body.table_id) : null;
    var reservationTime = req.body.reservation_time ? String(req.body.reservation_time).trim() : '';
    var partySize = Number(req.body.party_size);
    var notes = req.body.notes ? String(req.body.notes).trim() : null;

    if (!customerName || !customerPhone || !reservationTime || !partySize || partySize <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Customer name, phone number, reservation date/time, and guest count are required.'
      });
    }

    var parsedTime = new Date(reservationTime);
    if (isNaN(parsedTime.getTime())) {
      return res.status(400).json({ success: false, message: 'Invalid reservation date/time.' });
    }

    var customer = await models.Customer.findOne({ phone: customerPhone });
    if (!customer) {
      var custId = await models.getNextId('customer_id');
      customer = await models.Customer.create({
        id: custId,
        name: customerName,
        phone: customerPhone
      });
    }

    var resId = await models.getNextId('reservation_id');
    await models.Reservation.create({
      id: resId,
      customer_id: customer.id,
      table_id: tableId,
      reservation_time: parsedTime,
      party_size: partySize,
      status: 'confirmed',
      notes: notes
    });

    if (tableId) {
      await models.RestaurantTable.updateOne(
        { id: tableId, status: 'available' },
        { $set: { status: 'reserved' } }
      );
    }

    res.status(201).json({
      success: true,
      message: 'Reservation #' + resId + ' created.',
      data: { id: resId }
    });
  } catch (err) {
    console.error('Error creating reservation:', err.message);
    res.status(500).json({ success: false, message: 'Failed to create reservation.' });
  }
});

router.put('/reservations/:id', async function (req, res) {
  try {
    var reservationId = Number(req.params.id);
    var status = req.body.status ? String(req.body.status).trim() : '';

    if (!reservationId || VALID_RESERVATION_STATUSES.indexOf(status) === -1) {
      return res.status(400).json({ success: false, message: 'Valid reservation ID and status are required.' });
    }

    var reservation = await models.Reservation.findOne({ id: reservationId });
    if (!reservation) return res.status(404).json({ success: false, message: 'Reservation not found.' });

    reservation.status = status;
    await reservation.save();

    if (reservation.table_id && (status === 'completed' || status === 'cancelled')) {
      await models.RestaurantTable.updateOne(
        { id: reservation.table_id, status: 'reserved' },
        { $set: { status: 'available' } }
      );
    }

    res.status(200).json({ success: true, message: 'Reservation updated.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to update reservation.' });
  }
});

// 5. SALES REPORTS
router.get('/reports', async function (req, res) {
  try {
    var now = new Date();
    var allBills = await models.Bill.find().lean();
    var payments = await models.Payment.find().lean();

    var paidBills = allBills.filter(function (b) { return b.payment_status === 'paid'; });
    var totalRevenue = 0;
    var dailyRevenue = 0;
    var monthlyRevenue = 0;

    var dailyMap = {};
    var monthlyMap = {};

    paidBills.forEach(function (b) {
      var amt = Number(b.total_amount || 0);
      var d = new Date(b.created_at);
      totalRevenue += amt;
      if (isSameLocalDay(d, now)) dailyRevenue += amt;
      if (isSameLocalMonth(d, now)) monthlyRevenue += amt;

      var dayKey = formatDateKey(d);
      if (!dailyMap[dayKey]) dailyMap[dayKey] = { sale_date: dayKey, bill_count: 0, revenue: 0 };
      dailyMap[dayKey].bill_count += 1;
      dailyMap[dayKey].revenue = helpers.roundMoney(dailyMap[dayKey].revenue + amt);

      var monthKey = dayKey.slice(0, 7);
      if (!monthlyMap[monthKey]) monthlyMap[monthKey] = { sale_month: monthKey, bill_count: 0, revenue: 0 };
      monthlyMap[monthKey].bill_count += 1;
      monthlyMap[monthKey].revenue = helpers.roundMoney(monthlyMap[monthKey].revenue + amt);
    });

    var dailySales = Object.values(dailyMap).sort(function (a, b) {
      return b.sale_date.localeCompare(a.sale_date);
    }).slice(0, 14);

    var monthlySales = Object.values(monthlyMap).sort(function (a, b) {
      return b.sale_month.localeCompare(a.sale_month);
    }).slice(0, 12);

    var methodMap = {};
    payments.forEach(function (p) {
      if (!methodMap[p.payment_method]) {
        methodMap[p.payment_method] = { payment_method: p.payment_method, payment_count: 0, total_amount: 0 };
      }
      methodMap[p.payment_method].payment_count += 1;
      methodMap[p.payment_method].total_amount = helpers.roundMoney(methodMap[p.payment_method].total_amount + Number(p.amount || 0));
    });

    var paymentMethods = Object.values(methodMap).sort(function (a, b) {
      return b.total_amount - a.total_amount;
    });

    res.status(200).json({
      success: true,
      data: {
        summary: {
          totalBills: allBills.length,
          paidBills: paidBills.length,
          totalRevenue: helpers.roundMoney(totalRevenue),
          dailyRevenue: helpers.roundMoney(dailyRevenue),
          monthlyRevenue: helpers.roundMoney(monthlyRevenue)
        },
        dailySales: dailySales,
        monthlySales: monthlySales,
        paymentMethods: paymentMethods
      }
    });
  } catch (err) {
    console.error('Error loading sales reports:', err.message);
    res.status(500).json({ success: false, message: 'Failed to load sales summary.' });
  }
});

module.exports = router;
