/**
 * File: server/routes/admin.js
 * Purpose: Express router for all Admin Dashboard API endpoints backed by MongoDB.
 */

var express = require('express');
var bcrypt = require('bcryptjs');
var models = require('../models');
var auth = require('../middleware/auth');
var helpers = require('../utils/helpers');

var router = express.Router();

var VALID_ROLES = ['admin', 'waiter', 'billing', 'management'];
var VALID_TABLE_STATUSES = ['available', 'occupied', 'reserved'];
var VALID_RESERVATION_STATUSES = ['confirmed', 'seated', 'completed', 'cancelled'];
var OPEN_ORDER_STATUSES = ['pending', 'sent_to_kitchen', 'preparing', 'served'];

router.use(auth.requireApiRole(['admin']));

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

function formatDurationLabel(inDate, outDate) {
  if (!inDate || !outDate) return 'Active Shift';
  var diffMs = Math.max(0, new Date(outDate).getTime() - new Date(inDate).getTime());
  var totalMins = Math.round(diffMs / 60000);
  var hrs = Math.floor(totalMins / 60);
  var mins = totalMins % 60;
  return hrs > 0 ? (hrs + 'h ' + mins + 'm') : (mins + 'm');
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

// 0. RESTAURANT & INVOICE SETTINGS
router.get('/settings', async function (req, res) {
  var data = await helpers.readRestaurantSettings();
  res.status(200).json({ success: true, data: data });
});

router.put('/settings', async function (req, res) {
  try {
    var restaurantName = helpers.cleanString(req.body.restaurantName, 120);
    var defaultTaxPercent = Number(req.body.defaultTaxPercent);

    if (!restaurantName) {
      return res.status(400).json({ success: false, message: 'Restaurant name is required.' });
    }

    if (isNaN(defaultTaxPercent) || defaultTaxPercent < 0 || defaultTaxPercent > 100) {
      return res.status(400).json({ success: false, message: 'Default tax rate must be between 0 and 100.' });
    }

    var saved = await helpers.saveRestaurantSettings(req.body);
    res.status(200).json({
      success: true,
      message: 'Restaurant settings saved successfully.',
      data: saved
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to save restaurant settings.' });
  }
});

// 1. OVERVIEW
router.get('/overview', async function (req, res) {
  try {
    var now = new Date();
    var totalMenuItems = await models.MenuItem.countDocuments();
    var totalCategories = await models.Category.countDocuments();
    var totalEmployees = await models.User.countDocuments();
    var tables = await models.RestaurantTable.find().lean();
    var orders = await models.Order.find().lean();
    var totalReservations = await models.Reservation.countDocuments();
    var paidBills = await models.Bill.find({ payment_status: 'paid' }).lean();

    var availableTables = tables.filter(function (t) { return t.status === 'available'; }).length;
    var occupiedTables = tables.filter(function (t) { return t.status === 'occupied'; }).length;
    var activeOrders = orders.filter(function (o) { return OPEN_ORDER_STATUSES.indexOf(o.status) !== -1; }).length;
    var completedOrders = orders.filter(function (o) { return o.status === 'billed'; }).length;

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
        totalMenuItems: totalMenuItems,
        totalCategories: totalCategories,
        totalEmployees: totalEmployees,
        totalTables: tables.length,
        availableTables: availableTables,
        occupiedTables: occupiedTables,
        totalOrders: orders.length,
        activeOrders: activeOrders,
        completedOrders: completedOrders,
        totalReservations: totalReservations,
        todayRevenue: helpers.roundMoney(todayRevenue),
        monthlyRevenue: helpers.roundMoney(monthlyRevenue)
      }
    });
  } catch (err) {
    console.error('Error loading admin overview:', err.message);
    res.status(500).json({ success: false, message: 'Failed to load restaurant statistics.' });
  }
});

// 2. STAFF ACCOUNT MANAGEMENT
router.get('/staff', async function (req, res) {
  try {
    var rows = await models.User.find()
      .sort({ id: 1 })
      .select('id name username role is_active created_at -_id')
      .lean();
    res.status(200).json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to load staff accounts from database.' });
  }
});

router.post('/staff', async function (req, res) {
  try {
    var name = req.body.name ? String(req.body.name).trim() : '';
    var username = req.body.username ? String(req.body.username).trim() : '';
    var password = req.body.password ? String(req.body.password) : '';
    var role = req.body.role ? String(req.body.role).trim() : '';

    if (!name || !username || !password || !role) {
      return res.status(400).json({ success: false, message: 'Name, username, password, and role are required.' });
    }
    if (username.length < 3 || username.length > 50) {
      return res.status(400).json({ success: false, message: 'Username must be between 3 and 50 characters.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ success: false, message: 'Initial password must be at least 6 characters long.' });
    }
    if (VALID_ROLES.indexOf(role) === -1) {
      return res.status(400).json({ success: false, message: 'Invalid role selected.' });
    }

    var existing = await models.User.findOne({ username: username }).lean();
    if (existing) {
      return res.status(409).json({ success: false, message: 'Username already exists. Please choose another username.' });
    }

    var passwordHash = await bcrypt.hash(password, 10);
    var userId = await models.getNextId('user_id');

    await models.User.create({
      id: userId,
      name: name,
      username: username,
      password_hash: passwordHash,
      role: role,
      is_active: true
    });

    res.status(201).json({
      success: true,
      message: 'Staff account created successfully.',
      data: { id: userId, name: name, username: username, role: role, is_active: 1 }
    });
  } catch (err) {
    console.error('Error creating staff account:', err.message);
    res.status(500).json({ success: false, message: 'Failed to create staff account.' });
  }
});

router.put('/staff/:id', async function (req, res) {
  try {
    var staffId = Number(req.params.id);
    var name = req.body.name ? String(req.body.name).trim() : '';
    var username = req.body.username ? String(req.body.username).trim() : '';
    var role = req.body.role ? String(req.body.role).trim() : '';

    if (!staffId || !name || !username || !role) {
      return res.status(400).json({ success: false, message: 'Valid staff ID, name, username, and role are required.' });
    }
    if (VALID_ROLES.indexOf(role) === -1) {
      return res.status(400).json({ success: false, message: 'Invalid role selected.' });
    }

    var currentRecord = await models.User.findOne({ id: staffId });
    if (!currentRecord) return res.status(404).json({ success: false, message: 'Staff account not found.' });

    var dup = await models.User.findOne({ username: username, id: { $ne: staffId } }).lean();
    if (dup) {
      return res.status(409).json({ success: false, message: 'Another account already uses this username.' });
    }

    if (currentRecord.role === 'admin' && currentRecord.is_active && role !== 'admin') {
      var otherAdmins = await models.User.countDocuments({ role: 'admin', is_active: true, id: { $ne: staffId } });
      if (otherAdmins === 0) {
        return res.status(400).json({
          success: false,
          message: 'At least one active Admin account must remain in the system.'
        });
      }
    }

    var roleChanged = currentRecord.role !== role;
    currentRecord.name = name;
    currentRecord.username = username;
    currentRecord.role = role;
    await currentRecord.save();

    if (roleChanged) {
      await auth.destroyUserSessions(staffId);
    }

    res.status(200).json({ success: true, message: 'Staff account updated successfully.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to update staff account.' });
  }
});

router.patch('/staff/:id/password', async function (req, res) {
  try {
    var staffId = Number(req.params.id);
    var password = req.body.password ? String(req.body.password) : '';

    if (!staffId || !password || password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Valid staff ID and a new password (at least 6 characters) are required.'
      });
    }

    var passwordHash = await bcrypt.hash(password, 10);
    var updated = await models.User.updateOne({ id: staffId }, { $set: { password_hash: passwordHash } });
    if (updated.matchedCount === 0) {
      return res.status(404).json({ success: false, message: 'Staff account not found.' });
    }

    res.status(200).json({ success: true, message: 'Password updated successfully.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to update password.' });
  }
});

router.patch('/staff/:id/status', async function (req, res) {
  try {
    var staffId = Number(req.params.id);
    var isActive = Boolean(req.body.is_active);

    if (!staffId) {
      return res.status(400).json({ success: false, message: 'Valid staff ID is required.' });
    }
    if (!isActive && staffId === req.currentUser.id) {
      return res.status(400).json({
        success: false,
        message: 'You cannot deactivate your own currently logged-in account.'
      });
    }

    var user = await models.User.findOne({ id: staffId });
    if (!user) return res.status(404).json({ success: false, message: 'Staff account not found.' });

    if (!isActive && user.role === 'admin') {
      var otherAdmins = await models.User.countDocuments({ role: 'admin', is_active: true, id: { $ne: staffId } });
      if (otherAdmins === 0) {
        return res.status(400).json({ success: false, message: 'At least one active Admin account must remain.' });
      }
    }

    user.is_active = isActive;
    await user.save();

    if (!isActive) {
      await auth.destroyUserSessions(staffId);
    }

    res.status(200).json({
      success: true,
      message: isActive ? 'Staff account activated.' : 'Staff account deactivated.'
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to change account status.' });
  }
});

router.delete('/staff/:id', async function (req, res) {
  try {
    var staffId = Number(req.params.id);
    if (!staffId) {
      return res.status(400).json({ success: false, message: 'Valid staff ID is required.' });
    }
    if (staffId === req.currentUser.id) {
      return res.status(400).json({
        success: false,
        message: 'You cannot delete your own currently logged-in account.'
      });
    }

    var user = await models.User.findOne({ id: staffId });
    if (!user) return res.status(404).json({ success: false, message: 'Staff account not found.' });

    if (user.role === 'admin' && user.is_active) {
      var otherAdmins = await models.User.countDocuments({ role: 'admin', is_active: true, id: { $ne: staffId } });
      if (otherAdmins === 0) {
        return res.status(400).json({
          success: false,
          message: 'At least one active Admin account must remain.'
        });
      }
    }

    await auth.destroyUserSessions(staffId);
    await models.User.deleteOne({ id: staffId });

    res.status(200).json({
      success: true,
      message: 'Staff account deleted successfully.'
    });
  } catch (err) {
    console.error('Error deleting staff account:', err.message);
    res.status(500).json({ success: false, message: 'Failed to delete staff account.' });
  }
});

// 2B. WAITER IN/OUT ATTENDANCE MANAGEMENT
router.get('/waiter-attendance', async function (req, res) {
  try {
    var filterDate = req.query.date ? String(req.query.date).trim() : '';
    var filterWaiterId = req.query.waiterId ? Number(req.query.waiterId) : null;

    var waiters = await models.User.find({ role: 'waiter' })
      .sort({ id: 1 })
      .select('id name username role is_active -_id')
      .lean();
    var allUsers = await models.User.find().select('id name username role is_active -_id').lean();
    var userMap = {};
    allUsers.forEach(function (u) { userMap[u.id] = u; });

    var query = {};
    if (filterDate) query.shift_date = filterDate;
    if (filterWaiterId) query.waiter_id = filterWaiterId;

    var allDocs = await models.WaiterAttendance.find().lean();
    var todayKey = formatDateKey(new Date());
    var onDutyCount = 0;
    var completedCount = 0;
    var todayCount = 0;
    allDocs.forEach(function (doc) {
      if (doc.status === 'on_duty') onDutyCount += 1;
      if (doc.status === 'completed') completedCount += 1;
      if (doc.shift_date === todayKey) todayCount += 1;
    });

    var docs = await models.WaiterAttendance.find(query).sort({ in_time: -1, id: -1 }).lean();
    var records = docs.map(function (doc) {
      var w = userMap[doc.waiter_id] || {};
      var durationMins = doc.out_time
        ? Math.max(0, Math.round((new Date(doc.out_time).getTime() - new Date(doc.in_time).getTime()) / 60000))
        : null;
      return {
        id: doc.id,
        waiter_id: doc.waiter_id,
        waiter_name: w.name || ('Waiter #' + doc.waiter_id),
        waiter_username: w.username || '-',
        waiter_active: w.is_active !== undefined ? Boolean(w.is_active) : false,
        shift_date: doc.shift_date,
        in_time: doc.in_time,
        out_time: doc.out_time || null,
        duration_minutes: durationMins,
        duration_label: formatDurationLabel(doc.in_time, doc.out_time),
        status: doc.status,
        notes: doc.notes || ''
      };
    });

    res.status(200).json({
      success: true,
      data: {
        records: records,
        waiters: waiters,
        summary: {
          totalLogs: allDocs.length,
          onDutyCount: onDutyCount,
          completedCount: completedCount,
          todayCount: todayCount
        }
      }
    });
  } catch (err) {
    console.error('Error loading waiter attendance:', err.message);
    res.status(500).json({ success: false, message: 'Failed to load waiter in/out logs.' });
  }
});

router.post('/waiter-attendance', async function (req, res) {
  try {
    var waiterId = Number(req.body.waiter_id);
    var inTimeRaw = req.body.in_time ? String(req.body.in_time).trim() : '';
    var outTimeRaw = req.body.out_time ? String(req.body.out_time).trim() : '';
    var notes = helpers.cleanString(req.body.notes, 200) || null;

    if (!waiterId) {
      return res.status(400).json({ success: false, message: 'Please select a waiter.' });
    }

    var waiter = await models.User.findOne({ id: waiterId, role: 'waiter' }).lean();
    if (!waiter) {
      return res.status(404).json({ success: false, message: 'Selected waiter account not found.' });
    }

    var inDate = inTimeRaw ? new Date(inTimeRaw) : new Date();
    if (isNaN(inDate.getTime())) {
      return res.status(400).json({ success: false, message: 'Invalid In Time value.' });
    }

    var outDate = null;
    if (outTimeRaw) {
      outDate = new Date(outTimeRaw);
      if (isNaN(outDate.getTime())) {
        return res.status(400).json({ success: false, message: 'Invalid Out Time value.' });
      }
      if (outDate.getTime() < inDate.getTime()) {
        return res.status(400).json({ success: false, message: 'Out Time cannot be earlier than In Time.' });
      }
    } else {
      var openShift = await models.WaiterAttendance.findOne({
        waiter_id: waiterId,
        status: 'on_duty'
      }).lean();
      if (openShift) {
        return res.status(409).json({
          success: false,
          message: waiter.name + ' is already marked On Duty (Log #' + openShift.id + '). Mark Out Time first.'
        });
      }
    }

    var attId = await models.getNextId('attendance_id');
    var status = outDate ? 'completed' : 'on_duty';
    await models.WaiterAttendance.create({
      id: attId,
      waiter_id: waiterId,
      shift_date: formatDateKey(inDate),
      in_time: inDate,
      out_time: outDate,
      status: status,
      notes: notes,
      recorded_by: req.currentUser.id
    });

    res.status(201).json({
      success: true,
      message: outDate
        ? 'Waiter shift log #' + attId + ' saved.'
        : waiter.name + ' marked In (Log #' + attId + ').',
      data: { id: attId }
    });
  } catch (err) {
    console.error('Error recording waiter attendance:', err.message);
    res.status(500).json({ success: false, message: 'Failed to record waiter in/out time.' });
  }
});

router.patch('/waiter-attendance/:id/clock-out', async function (req, res) {
  try {
    var attId = Number(req.params.id);
    var outTimeRaw = req.body.out_time ? String(req.body.out_time).trim() : '';
    if (!attId) {
      return res.status(400).json({ success: false, message: 'Valid attendance log ID is required.' });
    }

    var doc = await models.WaiterAttendance.findOne({ id: attId });
    if (!doc) {
      return res.status(404).json({ success: false, message: 'Attendance log not found.' });
    }

    var outDate = outTimeRaw ? new Date(outTimeRaw) : new Date();
    if (isNaN(outDate.getTime())) {
      return res.status(400).json({ success: false, message: 'Invalid Out Time value.' });
    }
    if (outDate.getTime() < new Date(doc.in_time).getTime()) {
      return res.status(400).json({ success: false, message: 'Out Time cannot be earlier than In Time.' });
    }

    doc.out_time = outDate;
    doc.status = 'completed';
    await doc.save();

    res.status(200).json({
      success: true,
      message: 'Out Time recorded for log #' + attId + '.'
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to record Out Time.' });
  }
});

router.put('/waiter-attendance/:id', async function (req, res) {
  try {
    var attId = Number(req.params.id);
    var waiterId = Number(req.body.waiter_id);
    var inTimeRaw = req.body.in_time ? String(req.body.in_time).trim() : '';
    var outTimeRaw = req.body.out_time ? String(req.body.out_time).trim() : '';
    var notes = helpers.cleanString(req.body.notes, 200) || null;

    if (!attId || !waiterId || !inTimeRaw) {
      return res.status(400).json({ success: false, message: 'Valid log ID, waiter, and In Time are required.' });
    }

    var waiter = await models.User.findOne({ id: waiterId, role: 'waiter' }).lean();
    if (!waiter) {
      return res.status(404).json({ success: false, message: 'Selected waiter account not found.' });
    }

    var inDate = new Date(inTimeRaw);
    if (isNaN(inDate.getTime())) {
      return res.status(400).json({ success: false, message: 'Invalid In Time value.' });
    }

    var outDate = null;
    if (outTimeRaw) {
      outDate = new Date(outTimeRaw);
      if (isNaN(outDate.getTime()) || outDate.getTime() < inDate.getTime()) {
        return res.status(400).json({ success: false, message: 'Out Time must be valid and after In Time.' });
      }
    }

    var status = outDate ? 'completed' : 'on_duty';
    var upd = await models.WaiterAttendance.updateOne(
      { id: attId },
      {
        $set: {
          waiter_id: waiterId,
          shift_date: formatDateKey(inDate),
          in_time: inDate,
          out_time: outDate,
          status: status,
          notes: notes
        }
      }
    );
    if (upd.matchedCount === 0) {
      return res.status(404).json({ success: false, message: 'Attendance log not found.' });
    }

    res.status(200).json({ success: true, message: 'Waiter shift log #' + attId + ' updated.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to update waiter shift log.' });
  }
});

router.delete('/waiter-attendance/:id', async function (req, res) {
  try {
    var attId = Number(req.params.id);
    if (!attId) {
      return res.status(400).json({ success: false, message: 'Valid attendance log ID is required.' });
    }

    var del = await models.WaiterAttendance.deleteOne({ id: attId });
    if (del.deletedCount === 0) {
      return res.status(404).json({ success: false, message: 'Attendance log not found.' });
    }

    res.status(200).json({ success: true, message: 'Waiter shift log #' + attId + ' deleted.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to delete waiter shift log.' });
  }
});

// 3. FOOD CATEGORY MANAGEMENT
router.get('/categories', async function (req, res) {
  try {
    var cats = await models.Category.find().sort({ id: 1 }).lean();
    var items = await models.MenuItem.find().lean();
    var countByCat = {};
    items.forEach(function (m) { countByCat[m.category_id] = (countByCat[m.category_id] || 0) + 1; });

    var rows = cats.map(function (c) {
      return {
        id: c.id,
        name: c.name,
        description: c.description,
        item_count: countByCat[c.id] || 0
      };
    });

    res.status(200).json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to load categories.' });
  }
});

router.post('/categories', async function (req, res) {
  try {
    var name = req.body.name ? String(req.body.name).trim() : '';
    var description = req.body.description ? String(req.body.description).trim() : null;

    if (!name) return res.status(400).json({ success: false, message: 'Category name is required.' });

    var existing = await models.Category.findOne({ name: name }).lean();
    if (existing) {
      return res.status(409).json({ success: false, message: 'A category with this name already exists.' });
    }

    var catId = await models.getNextId('category_id');
    await models.Category.create({ id: catId, name: name, description: description });

    res.status(201).json({
      success: true,
      message: 'Category added successfully.',
      data: { id: catId, name: name, description: description }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to create category.' });
  }
});

router.put('/categories/:id', async function (req, res) {
  try {
    var categoryId = Number(req.params.id);
    var name = req.body.name ? String(req.body.name).trim() : '';
    var description = req.body.description ? String(req.body.description).trim() : null;

    if (!categoryId || !name) {
      return res.status(400).json({ success: false, message: 'Valid category ID and name are required.' });
    }

    var dup = await models.Category.findOne({ name: name, id: { $ne: categoryId } }).lean();
    if (dup) {
      return res.status(409).json({ success: false, message: 'Another category already uses this name.' });
    }

    var upd = await models.Category.updateOne({ id: categoryId }, { $set: { name: name, description: description } });
    if (upd.matchedCount === 0) return res.status(404).json({ success: false, message: 'Category not found.' });

    res.status(200).json({ success: true, message: 'Category updated successfully.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to update category.' });
  }
});

router.delete('/categories/:id', async function (req, res) {
  try {
    var categoryId = Number(req.params.id);
    if (!categoryId) return res.status(400).json({ success: false, message: 'Valid category ID is required.' });

    var itemCount = await models.MenuItem.countDocuments({ category_id: categoryId });
    if (itemCount > 0) {
      return res.status(400).json({
        success: false,
        message: 'Cannot delete this category because ' + itemCount + ' menu item(s) belong to it.'
      });
    }

    var del = await models.Category.deleteOne({ id: categoryId });
    if (del.deletedCount === 0) return res.status(404).json({ success: false, message: 'Category not found.' });

    res.status(200).json({ success: true, message: 'Category deleted successfully.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to delete category.' });
  }
});

// 4. MENU ITEM MANAGEMENT
router.get('/menu', async function (req, res) {
  try {
    var cats = await models.Category.find().lean();
    var catMap = {};
    cats.forEach(function (c) { catMap[c.id] = c.name; });

    var items = await models.MenuItem.find().lean();
    var rows = items.map(function (m) {
      return {
        id: m.id,
        category_id: m.category_id,
        category_name: catMap[m.category_id] || '-',
        name: m.name,
        price: m.price,
        is_available: m.is_available,
        is_veg: m.is_veg
      };
    }).sort(function (a, b) {
      return a.category_name.localeCompare(b.category_name) || a.name.localeCompare(b.name);
    });

    res.status(200).json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to load menu items.' });
  }
});

router.post('/menu', async function (req, res) {
  try {
    var categoryId = Number(req.body.category_id);
    var name = req.body.name ? String(req.body.name).trim() : '';
    var price = Number(req.body.price);
    var isVeg = req.body.is_veg !== undefined ? Boolean(req.body.is_veg) : true;
    var isAvailable = req.body.is_available !== undefined ? Boolean(req.body.is_available) : true;

    if (!categoryId || !name || isNaN(price) || price < 0) {
      return res.status(400).json({
        success: false,
        message: 'Valid category, item name, and non-negative price are required.'
      });
    }

    var cat = await models.Category.findOne({ id: categoryId }).lean();
    if (!cat) return res.status(404).json({ success: false, message: 'Selected category does not exist.' });

    var itemId = await models.getNextId('menu_item_id');
    await models.MenuItem.create({
      id: itemId,
      category_id: categoryId,
      name: name,
      price: helpers.roundMoney(price),
      is_available: isAvailable,
      is_veg: isVeg
    });

    res.status(201).json({
      success: true,
      message: 'Menu item added successfully.',
      data: { id: itemId }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to add menu item.' });
  }
});

router.put('/menu/:id', async function (req, res) {
  try {
    var itemId = Number(req.params.id);
    var categoryId = Number(req.body.category_id);
    var name = req.body.name ? String(req.body.name).trim() : '';
    var price = Number(req.body.price);
    var isAvailable = Boolean(req.body.is_available);

    if (!itemId || !categoryId || !name || isNaN(price) || price < 0) {
      return res.status(400).json({
        success: false,
        message: 'Valid item ID, category, name, and non-negative price are required.'
      });
    }

    var setFields = {
      category_id: categoryId,
      name: name,
      price: helpers.roundMoney(price),
      is_available: isAvailable
    };
    if (req.body.is_veg !== undefined) {
      setFields.is_veg = Boolean(req.body.is_veg);
    }

    var upd = await models.MenuItem.updateOne(
      { id: itemId },
      { $set: setFields }
    );
    if (upd.matchedCount === 0) return res.status(404).json({ success: false, message: 'Menu item not found.' });

    res.status(200).json({ success: true, message: 'Menu item updated successfully.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to update menu item.' });
  }
});

router.delete('/menu/:id', async function (req, res) {
  try {
    var itemId = Number(req.params.id);
    if (!itemId) return res.status(400).json({ success: false, message: 'Valid menu item ID is required.' });

    var usageCount = await models.Order.countDocuments({ 'items.menu_item_id': itemId });
    if (usageCount > 0) {
      return res.status(400).json({
        success: false,
        message: 'Cannot delete this item because it is referenced in ' + usageCount + ' order record(s). Mark it unavailable instead.'
      });
    }

    var del = await models.MenuItem.deleteOne({ id: itemId });
    if (del.deletedCount === 0) return res.status(404).json({ success: false, message: 'Menu item not found.' });

    res.status(200).json({ success: true, message: 'Menu item deleted successfully.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to delete menu item.' });
  }
});

// 5. SEATING AREA & TABLE MANAGEMENT
router.get('/areas', async function (req, res) {
  try {
    var areas = await models.RestaurantArea.find().sort({ id: 1 }).lean();
    var tables = await models.RestaurantTable.find().lean();
    var countByArea = {};
    tables.forEach(function (t) { countByArea[t.area_id] = (countByArea[t.area_id] || 0) + 1; });

    var rows = areas.map(function (a) {
      return {
        id: a.id,
        name: a.name,
        description: a.description,
        is_active: a.is_active,
        table_count: countByArea[a.id] || 0
      };
    });

    res.status(200).json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to load seating areas.' });
  }
});

router.post('/areas', async function (req, res) {
  try {
    var name = req.body.name ? String(req.body.name).trim() : '';
    var description = req.body.description ? String(req.body.description).trim() : null;

    if (!name) return res.status(400).json({ success: false, message: 'Seating area name is required.' });

    var existing = await models.RestaurantArea.findOne({ name: name }).lean();
    if (existing) {
      return res.status(409).json({ success: false, message: 'A seating area with this name already exists.' });
    }

    var areaId = await models.getNextId('area_id');
    await models.RestaurantArea.create({ id: areaId, name: name, description: description, is_active: true });

    res.status(201).json({
      success: true,
      message: 'Seating area added successfully.',
      data: { id: areaId }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to add seating area.' });
  }
});

router.put('/areas/:id', async function (req, res) {
  try {
    var areaId = Number(req.params.id);
    var name = req.body.name ? String(req.body.name).trim() : '';
    var description = req.body.description ? String(req.body.description).trim() : null;
    var isActive = req.body.is_active !== undefined ? Boolean(req.body.is_active) : true;

    if (!areaId || !name) {
      return res.status(400).json({ success: false, message: 'Valid area ID and name are required.' });
    }

    var dup = await models.RestaurantArea.findOne({ name: name, id: { $ne: areaId } }).lean();
    if (dup) {
      return res.status(409).json({ success: false, message: 'Another seating area already uses this name.' });
    }

    var upd = await models.RestaurantArea.updateOne(
      { id: areaId },
      { $set: { name: name, description: description, is_active: isActive } }
    );
    if (upd.matchedCount === 0) return res.status(404).json({ success: false, message: 'Seating area not found.' });

    res.status(200).json({ success: true, message: 'Seating area updated successfully.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to update seating area.' });
  }
});

router.get('/tables', async function (req, res) {
  try {
    var areas = await models.RestaurantArea.find().lean();
    var areaMap = {};
    areas.forEach(function (a) { areaMap[a.id] = a; });

    var tables = await models.RestaurantTable.find().sort({ area_id: 1, table_number: 1 }).lean();
    var rows = tables.map(function (t) {
      var a = areaMap[t.area_id] || {};
      return {
        id: t.id,
        area_id: t.area_id,
        area_name: a.name || '-',
        area_active: a.is_active !== undefined ? a.is_active : true,
        table_number: t.table_number,
        capacity: t.capacity,
        status: t.status
      };
    });

    res.status(200).json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to load tables.' });
  }
});

router.post('/tables', async function (req, res) {
  try {
    var areaId = Number(req.body.area_id);
    var tableNumber = req.body.table_number ? String(req.body.table_number).trim() : '';
    var capacity = Number(req.body.capacity);

    if (!areaId || !tableNumber || !capacity || capacity <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Valid seating area, table number, and positive capacity are required.'
      });
    }

    var dup = await models.RestaurantTable.findOne({ area_id: areaId, table_number: tableNumber }).lean();
    if (dup) {
      return res.status(409).json({
        success: false,
        message: 'That table number already exists in the selected seating area.'
      });
    }

    var tableId = await models.getNextId('table_id');
    await models.RestaurantTable.create({
      id: tableId,
      area_id: areaId,
      table_number: tableNumber,
      capacity: capacity,
      status: 'available'
    });

    res.status(201).json({
      success: true,
      message: 'Table added successfully.',
      data: { id: tableId }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to add table.' });
  }
});

router.put('/tables/:id', async function (req, res) {
  try {
    var tableId = Number(req.params.id);
    var areaId = Number(req.body.area_id);
    var tableNumber = req.body.table_number ? String(req.body.table_number).trim() : '';
    var capacity = Number(req.body.capacity);
    var status = req.body.status ? String(req.body.status).trim() : 'available';

    if (!tableId || !areaId || !tableNumber || !capacity || capacity <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Valid table ID, area, table number, and capacity are required.'
      });
    }
    if (VALID_TABLE_STATUSES.indexOf(status) === -1) {
      return res.status(400).json({ success: false, message: 'Invalid table status.' });
    }

    var dup = await models.RestaurantTable.findOne({
      area_id: areaId,
      table_number: tableNumber,
      id: { $ne: tableId }
    }).lean();
    if (dup) {
      return res.status(409).json({
        success: false,
        message: 'Another table in this area already has that table number.'
      });
    }

    var upd = await models.RestaurantTable.updateOne(
      { id: tableId },
      { $set: { area_id: areaId, table_number: tableNumber, capacity: capacity, status: status } }
    );
    if (upd.matchedCount === 0) return res.status(404).json({ success: false, message: 'Table not found.' });

    res.status(200).json({ success: true, message: 'Table updated successfully.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to update table.' });
  }
});

// 6. ORDER OVERVIEW & RESERVATIONS
router.get('/orders', async function (req, res) {
  try {
    var orders = await models.Order.find().sort({ created_at: -1, id: -1 }).lean();
    var tables = await models.RestaurantTable.find().lean();
    var areas = await models.RestaurantArea.find().lean();
    var users = await models.User.find().lean();

    var areaMap = {};
    areas.forEach(function (a) { areaMap[a.id] = a; });
    var tableMap = {};
    tables.forEach(function (t) { tableMap[t.id] = t; });
    var userMap = {};
    users.forEach(function (u) { userMap[u.id] = u; });

    var rows = orders.map(function (o) {
      var tbl = tableMap[o.table_id] || {};
      var area = areaMap[tbl.area_id] || {};
      var waiter = userMap[o.waiter_id] || {};
      var sums = calcOrderSummary(o.items);
      return {
        id: o.id,
        status: o.status,
        created_at: o.created_at,
        table_number: tbl.table_number || '-',
        area_name: area.name || '-',
        waiter_name: waiter.name || '-',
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
    var waiter = await models.User.findOne({ id: order.waiter_id }).lean();
    var menuItems = await models.MenuItem.find().lean();
    var menuMap = {};
    menuItems.forEach(function (m) { menuMap[m.id] = m; });

    var itemRows = (order.items || []).map(function (it) {
      var m = menuMap[it.menu_item_id] || {};
      return {
        id: it.id,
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
          area_name: area ? area.name : '-',
          waiter_name: waiter ? waiter.name : '-'
        },
        items: itemRows,
        subtotal: sums.subtotal
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to load order details.' });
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

router.put('/reservations/:id', async function (req, res) {
  try {
    var reservationId = Number(req.params.id);
    var status = req.body.status ? String(req.body.status).trim() : '';

    if (!reservationId || VALID_RESERVATION_STATUSES.indexOf(status) === -1) {
      return res.status(400).json({ success: false, message: 'Valid reservation ID and status are required.' });
    }

    var upd = await models.Reservation.updateOne({ id: reservationId }, { $set: { status: status } });
    if (upd.matchedCount === 0) return res.status(404).json({ success: false, message: 'Reservation not found.' });

    res.status(200).json({ success: true, message: 'Reservation status updated.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to update reservation status.' });
  }
});

module.exports = router;
