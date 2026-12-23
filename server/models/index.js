/**
 * File: server/models/index.js
 * Purpose: Mongoose schemas and models for DineFlow on MongoDB Atlas.
 *          Uses a `counters` collection for sequential numeric `id` fields
 *          so all REST payloads and UI templates stay clean and consistent.
 */

var mongoose = require('mongoose');

var counterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  seq: { type: Number, default: 0 }
});

var Counter = mongoose.model('Counter', counterSchema);

async function getNextId(sequenceName) {
  var doc = await Counter.findByIdAndUpdate(
    sequenceName,
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );
  return doc.seq;
}

var userSchema = new mongoose.Schema({
  id: { type: Number, required: true, unique: true, index: true },
  name: { type: String, required: true, trim: true },
  username: { type: String, required: true, unique: true, trim: true },
  password_hash: { type: String, required: true },
  role: { type: String, enum: ['admin', 'waiter', 'billing', 'management'], required: true },
  is_active: { type: Boolean, default: true },
  created_at: { type: Date, default: Date.now }
});

var categorySchema = new mongoose.Schema({
  id: { type: Number, required: true, unique: true, index: true },
  name: { type: String, required: true, unique: true, trim: true },
  description: { type: String, default: null }
});

var menuItemSchema = new mongoose.Schema({
  id: { type: Number, required: true, unique: true, index: true },
  category_id: { type: Number, required: true, index: true },
  name: { type: String, required: true, trim: true },
  price: { type: Number, required: true, min: 0 },
  is_available: { type: Boolean, default: true },
  is_veg: { type: Boolean, default: true }
});

var areaSchema = new mongoose.Schema({
  id: { type: Number, required: true, unique: true, index: true },
  name: { type: String, required: true, unique: true, trim: true },
  description: { type: String, default: null },
  is_active: { type: Boolean, default: true }
});

var tableSchema = new mongoose.Schema({
  id: { type: Number, required: true, unique: true, index: true },
  area_id: { type: Number, required: true, index: true },
  table_number: { type: String, required: true, trim: true },
  capacity: { type: Number, required: true, min: 1 },
  status: { type: String, enum: ['available', 'occupied', 'reserved'], default: 'available' }
});
tableSchema.index({ area_id: 1, table_number: 1 }, { unique: true });

var customerSchema = new mongoose.Schema({
  id: { type: Number, required: true, unique: true, index: true },
  name: { type: String, required: true, trim: true },
  phone: { type: String, required: true, unique: true, trim: true },
  email: { type: String, default: null }
});

var orderItemSubSchema = new mongoose.Schema({
  id: { type: Number, required: true },
  menu_item_id: { type: Number, required: true },
  quantity: { type: Number, required: true, min: 1 },
  unit_price: { type: Number, required: true, min: 0 }
}, { _id: false });

var orderSchema = new mongoose.Schema({
  id: { type: Number, required: true, unique: true, index: true },
  table_id: { type: Number, required: true, index: true },
  waiter_id: { type: Number, required: true, index: true },
  customer_id: { type: Number, default: null },
  status: {
    type: String,
    enum: ['pending', 'sent_to_kitchen', 'preparing', 'served', 'billed', 'cancelled'],
    default: 'pending'
  },
  items: { type: [orderItemSubSchema], default: [] },
  created_at: { type: Date, default: Date.now }
});

var reservationSchema = new mongoose.Schema({
  id: { type: Number, required: true, unique: true, index: true },
  customer_id: { type: Number, required: true },
  table_id: { type: Number, default: null },
  reservation_time: { type: Date, required: true },
  party_size: { type: Number, required: true, min: 1 },
  status: { type: String, enum: ['confirmed', 'seated', 'completed', 'cancelled'], default: 'confirmed' },
  notes: { type: String, default: null }
});

var billSchema = new mongoose.Schema({
  id: { type: Number, required: true, unique: true, index: true },
  order_id: { type: Number, required: true, unique: true, index: true },
  billed_by: { type: Number, required: true },
  subtotal: { type: Number, required: true, min: 0 },
  tax_amount: { type: Number, required: true, min: 0 },
  discount_amount: { type: Number, required: true, min: 0 },
  total_amount: { type: Number, required: true, min: 0 },
  payment_status: { type: String, enum: ['unpaid', 'paid'], default: 'unpaid' },
  created_at: { type: Date, default: Date.now }
});

var paymentSchema = new mongoose.Schema({
  id: { type: Number, required: true, unique: true, index: true },
  bill_id: { type: Number, required: true, unique: true, index: true },
  received_by: { type: Number, required: true },
  payment_method: { type: String, enum: ['cash', 'upi', 'card'], required: true },
  amount: { type: Number, required: true, min: 0 },
  paid_at: { type: Date, default: Date.now }
});

var sessionSchema = new mongoose.Schema({
  sessionId: { type: String, required: true, unique: true, index: true },
  userId: { type: Number, required: true, index: true },
  username: { type: String, required: true },
  role: { type: String, required: true },
  expiresAt: { type: Date, required: true }
});
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

var settingSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true, default: 'default' },
  restaurantName: { type: String, default: 'DineFlow' },
  address: { type: String, default: '' },
  phone: { type: String, default: '' },
  gstin: { type: String, default: '' },
  defaultTaxPercent: { type: Number, default: 5 },
  invoiceFooter: { type: String, default: 'Thank you for dining with us!' }
});

var waiterAttendanceSchema = new mongoose.Schema({
  id: { type: Number, required: true, unique: true, index: true },
  waiter_id: { type: Number, required: true, index: true },
  shift_date: { type: String, required: true, index: true },
  in_time: { type: Date, required: true },
  out_time: { type: Date, default: null },
  status: { type: String, enum: ['on_duty', 'completed'], default: 'on_duty' },
  notes: { type: String, default: null },
  recorded_by: { type: Number, required: true },
  created_at: { type: Date, default: Date.now }
});

module.exports = {
  Counter: Counter,
  getNextId: getNextId,
  User: mongoose.model('User', userSchema),
  Category: mongoose.model('Category', categorySchema),
  MenuItem: mongoose.model('MenuItem', menuItemSchema),
  RestaurantArea: mongoose.model('RestaurantArea', areaSchema),
  RestaurantTable: mongoose.model('RestaurantTable', tableSchema),
  Customer: mongoose.model('Customer', customerSchema),
  Order: mongoose.model('Order', orderSchema),
  Reservation: mongoose.model('Reservation', reservationSchema),
  Bill: mongoose.model('Bill', billSchema),
  Payment: mongoose.model('Payment', paymentSchema),
  Session: mongoose.model('Session', sessionSchema),
  RestaurantSetting: mongoose.model('RestaurantSetting', settingSchema),
  WaiterAttendance: mongoose.model('WaiterAttendance', waiterAttendanceSchema)
};
