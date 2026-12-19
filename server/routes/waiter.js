/**
 * File: server/routes/waiter.js
 * Purpose: Express router for the Waiter Dashboard backed by MongoDB.
 */

var express = require('express');
var models = require('../models');
var auth = require('../middleware/auth');
var helpers = require('../utils/helpers');

var router = express.Router();

var WAITER_STATUSES = ['pending', 'sent_to_kitchen', 'preparing', 'served', 'cancelled'];
var OPEN_ORDER_STATUSES = ['pending', 'sent_to_kitchen', 'preparing', 'served'];

router.use(auth.requireApiRole(['admin', 'waiter']));

function calcOrderSummary(items) {
  var totalItems = 0;
  var subtotal = 0;
  for (var i = 0; i < (items || []).length; i++) {
    totalItems += Number(items[i].quantity || 0);
    subtotal += Number(items[i].quantity || 0) * Number(items[i].unit_price || 0);
  }
  return { totalItems: totalItems, subtotal: helpers.roundMoney(subtotal) };
}

// 1. AREAS, TABLES & AVAILABLE MENU
router.get('/areas', async function (req, res) {
  try {
    var rows = await models.RestaurantArea.find({ is_active: true })
      .sort({ id: 1 })
      .select('id name description -_id')
      .lean();
    res.status(200).json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to load seating areas.' });
  }
});

router.get('/tables', async function (req, res) {
  try {
    var areaId = req.query.areaId ? Number(req.query.areaId) : null;
    var activeAreas = await models.RestaurantArea.find({ is_active: true }).lean();
    var areaMap = {};
    var activeAreaIds = [];
    activeAreas.forEach(function (a) {
      areaMap[a.id] = a;
      activeAreaIds.push(a.id);
    });

    var filter = areaId ? { area_id: areaId } : { area_id: { $in: activeAreaIds } };
    if (areaId && !areaMap[areaId]) {
      return res.status(200).json({ success: true, data: [] });
    }

    var tables = await models.RestaurantTable.find(filter).sort({ area_id: 1, table_number: 1 }).lean();
    var openOrders = await models.Order.find({ status: { $in: OPEN_ORDER_STATUSES } }).lean();
    var activeOrderByTable = {};
    openOrders.forEach(function (o) { activeOrderByTable[o.table_id] = o; });

    var rows = tables.map(function (t) {
      var ord = activeOrderByTable[t.id] || null;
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
    console.error('Error loading waiter tables:', err.message);
    res.status(500).json({ success: false, message: 'Failed to load tables.' });
  }
});

router.get('/menu', async function (req, res) {
  try {
    var categories = await models.Category.find().sort({ id: 1 }).select('id name -_id').lean();
    var catMap = {};
    categories.forEach(function (c) { catMap[c.id] = c.name; });

    var itemsRaw = await models.MenuItem.find({ is_available: true }).lean();
    var items = itemsRaw.map(function (m) {
      return {
        id: m.id,
        category_id: m.category_id,
        category_name: catMap[m.category_id] || '-',
        name: m.name,
        price: m.price,
        is_veg: m.is_veg
      };
    }).sort(function (a, b) {
      return a.category_name.localeCompare(b.category_name) || a.name.localeCompare(b.name);
    });

    res.status(200).json({ success: true, data: { categories: categories, items: items } });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to load menu items.' });
  }
});

// 2. ORDERS LIST & DETAILS
router.get('/orders', async function (req, res) {
  try {
    var orders = await models.Order.find().sort({ created_at: -1, id: -1 }).lean();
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
        table_id: o.table_id,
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
    console.error('Error fetching orders:', err.message);
    res.status(500).json({ success: false, message: 'Failed to load orders.' });
  }
});

router.get('/orders/:id', async function (req, res) {
  try {
    var orderId = Number(req.params.id);
    if (!orderId) {
      return res.status(400).json({ success: false, message: 'Valid order ID is required.' });
    }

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
        id: it.id,
        menu_item_id: it.menu_item_id,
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
          table_id: order.table_id,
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

// 3. CREATE ORDER
router.post('/orders', async function (req, res) {
  try {
    var tableId = Number(req.body.table_id);
    var items = Array.isArray(req.body.items) ? req.body.items : [];
    var sendToKitchen = Boolean(req.body.send_to_kitchen);
    var initialStatus = sendToKitchen ? 'sent_to_kitchen' : 'pending';

    if (!tableId || items.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Please select a table and add at least one menu item.'
      });
    }

    for (var i = 0; i < items.length; i++) {
      if (!Number(items[i].menu_item_id) || !Number(items[i].quantity) || Number(items[i].quantity) <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Every order item must have a valid dish and positive quantity.'
        });
      }
    }

    var table = await models.RestaurantTable.findOne({ id: tableId });
    if (!table) return res.status(404).json({ success: false, message: 'Selected table not found.' });

    var openOrder = await models.Order.findOne({
      table_id: tableId,
      status: { $in: OPEN_ORDER_STATUSES }
    }).lean();

    if (openOrder) {
      return res.status(409).json({
        success: false,
        message: 'This table already has an active order (#' + openOrder.id + ').'
      });
    }

    var menuIds = items.map(function (it) { return Number(it.menu_item_id); });
    var menuRows = await models.MenuItem.find({ id: { $in: menuIds } }).lean();
    var priceMap = {};
    for (var k = 0; k < menuRows.length; k++) {
      if (!menuRows[k].is_available) {
        return res.status(400).json({
          success: false,
          message: 'One or more selected menu items are currently unavailable.'
        });
      }
      priceMap[menuRows[k].id] = Number(menuRows[k].price);
    }

    for (var m = 0; m < items.length; m++) {
      if (priceMap[Number(items[m].menu_item_id)] === undefined) {
        return res.status(400).json({ success: false, message: 'Selected menu item was not found.' });
      }
    }

    var orderId = await models.getNextId('order_id');
    var embeddedItems = [];
    for (var n = 0; n < items.length; n++) {
      var menuId = Number(items[n].menu_item_id);
      var qty = Number(items[n].quantity);
      var itemId = await models.getNextId('order_item_id');
      embeddedItems.push({
        id: itemId,
        menu_item_id: menuId,
        quantity: qty,
        unit_price: priceMap[menuId]
      });
    }

    await models.Order.create({
      id: orderId,
      table_id: tableId,
      waiter_id: req.currentUser.id,
      status: initialStatus,
      items: embeddedItems
    });

    await models.RestaurantTable.updateOne({ id: tableId }, { $set: { status: 'occupied' } });

    res.status(201).json({
      success: true,
      message: 'Order #' + orderId + ' created successfully.',
      data: { orderId: orderId, status: initialStatus }
    });
  } catch (err) {
    console.error('Error creating order:', err.message);
    res.status(500).json({ success: false, message: 'Failed to create order.' });
  }
});

// 4. MODIFY ITEMS IN AN OPEN ORDER
router.post('/orders/:id/items', async function (req, res) {
  try {
    var orderId = Number(req.params.id);
    var menuItemId = Number(req.body.menu_item_id);
    var quantity = Number(req.body.quantity) || 1;

    if (!orderId || !menuItemId || quantity <= 0) {
      return res.status(400).json({ success: false, message: 'Valid order ID, item, and quantity are required.' });
    }

    var order = await models.Order.findOne({ id: orderId });
    if (!order) return res.status(404).json({ success: false, message: 'Order not found.' });
    if (OPEN_ORDER_STATUSES.indexOf(order.status) === -1) {
      return res.status(400).json({ success: false, message: 'Cannot modify a billed or cancelled order.' });
    }

    var menu = await models.MenuItem.findOne({ id: menuItemId }).lean();
    if (!menu || !menu.is_available) {
      return res.status(400).json({ success: false, message: 'Menu item is not available.' });
    }

    var existingItem = null;
    for (var i = 0; i < order.items.length; i++) {
      if (order.items[i].menu_item_id === menuItemId) {
        existingItem = order.items[i];
        break;
      }
    }

    if (existingItem) {
      existingItem.quantity += quantity;
      await order.save();
      return res.status(200).json({ success: true, message: 'Item quantity updated.' });
    }

    var newItemId = await models.getNextId('order_item_id');
    order.items.push({
      id: newItemId,
      menu_item_id: menuItemId,
      quantity: quantity,
      unit_price: Number(menu.price)
    });
    await order.save();
    res.status(201).json({ success: true, message: 'Item added to order.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to add item to order.' });
  }
});

router.put('/orders/:id/items/:itemId', async function (req, res) {
  try {
    var orderId = Number(req.params.id);
    var itemId = Number(req.params.itemId);
    var quantity = Number(req.body.quantity);

    if (!orderId || !itemId || !quantity || quantity <= 0) {
      return res.status(400).json({ success: false, message: 'Valid order ID, item ID, and positive quantity are required.' });
    }

    var order = await models.Order.findOne({ id: orderId });
    if (!order) return res.status(404).json({ success: false, message: 'Order not found.' });
    if (OPEN_ORDER_STATUSES.indexOf(order.status) === -1) {
      return res.status(400).json({ success: false, message: 'Cannot modify a billed or cancelled order.' });
    }

    var target = null;
    for (var i = 0; i < order.items.length; i++) {
      if (order.items[i].id === itemId) {
        target = order.items[i];
        break;
      }
    }
    if (!target) return res.status(404).json({ success: false, message: 'Order item not found.' });

    target.quantity = quantity;
    await order.save();
    res.status(200).json({ success: true, message: 'Quantity updated.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to update quantity.' });
  }
});

router.delete('/orders/:id/items/:itemId', async function (req, res) {
  try {
    var orderId = Number(req.params.id);
    var itemId = Number(req.params.itemId);

    if (!orderId || !itemId) {
      return res.status(400).json({ success: false, message: 'Valid order ID and item ID are required.' });
    }

    var order = await models.Order.findOne({ id: orderId });
    if (!order) return res.status(404).json({ success: false, message: 'Order not found.' });
    if (OPEN_ORDER_STATUSES.indexOf(order.status) === -1) {
      return res.status(400).json({ success: false, message: 'Cannot modify a billed or cancelled order.' });
    }

    var beforeLen = order.items.length;
    order.items = order.items.filter(function (it) { return it.id !== itemId; });
    if (order.items.length === beforeLen) {
      return res.status(404).json({ success: false, message: 'Order item not found.' });
    }

    await order.save();
    res.status(200).json({ success: true, message: 'Item removed from order.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to remove item.' });
  }
});

// 5. UPDATE ORDER STATUS & VIEW RESERVATIONS
router.put('/orders/:id/status', async function (req, res) {
  try {
    var orderId = Number(req.params.id);
    var nextStatus = req.body.status ? String(req.body.status).trim() : '';

    if (!orderId || WAITER_STATUSES.indexOf(nextStatus) === -1) {
      return res.status(400).json({
        success: false,
        message: 'Valid order ID and permitted status are required.'
      });
    }

    var order = await models.Order.findOne({ id: orderId });
    if (!order) return res.status(404).json({ success: false, message: 'Order not found.' });
    if (order.status === 'billed' || order.status === 'cancelled') {
      return res.status(400).json({
        success: false,
        message: 'Cannot change status of an already ' + order.status + ' order.'
      });
    }

    order.status = nextStatus;
    await order.save();

    if (nextStatus === 'cancelled') {
      await models.RestaurantTable.updateOne({ id: order.table_id }, { $set: { status: 'available' } });
      return res.status(200).json({ success: true, message: 'Order cancelled and table released.' });
    }

    res.status(200).json({ success: true, message: 'Order status updated to ' + nextStatus.replace(/_/g, ' ') + '.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to update order status.' });
  }
});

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
        table_number: tbl.table_number || null,
        area_name: area.name || null
      };
    });

    res.status(200).json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to load reservations.' });
  }
});

module.exports = router;
