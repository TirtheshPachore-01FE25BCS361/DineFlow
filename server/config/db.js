/**
 * File: server/config/db.js
 * Purpose: Connects Express.js to MongoDB (MongoDB Atlas on Render or local MongoDB)
 *          via Mongoose and seeds the initial Administrator account & default
 *          restaurant settings if the database is empty.
 */

var mongoose = require('mongoose');
var bcrypt = require('bcryptjs');
var models = require('../models');

async function seedInitialData() {
  var userCount = await models.User.countDocuments();
  if (userCount === 0) {
    var adminId = await models.getNextId('user_id');
    var passwordHash = await bcrypt.hash('admin123', 10);
    await models.User.create({
      id: adminId,
      name: 'Administrator',
      username: 'admin',
      password_hash: passwordHash,
      role: 'admin',
      is_active: true
    });
    console.log('Seeded initial Administrator account (admin / admin123).');
  }

  var settings = await models.RestaurantSetting.findOne({ key: 'default' });
  if (!settings) {
    await models.RestaurantSetting.create({
      key: 'default',
      restaurantName: 'DineFlow',
      address: '',
      phone: '',
      gstin: '',
      defaultTaxPercent: 5,
      invoiceFooter: 'Thank you for dining with us!'
    });
  }
}

async function connectDB(uriOverride) {
  var uri = uriOverride || process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI environment variable is missing.');
  }

  await mongoose.connect(uri);
  console.log('Connected to MongoDB database:', mongoose.connection.name);
  await seedInitialData();
  return mongoose.connection;
}

module.exports = {
  connectDB: connectDB,
  mongoose: mongoose
};
