/**
 * File: server/utils/helpers.js
 * Purpose: Utility functions for input sanitization, authoritative backend
 *          billing calculations, and MongoDB-backed restaurant invoice settings.
 */

var models = require('../models');

var DEFAULT_SETTINGS = {
  restaurantName: 'DineFlow',
  address: '',
  phone: '',
  gstin: '',
  defaultTaxPercent: 5,
  invoiceFooter: 'Thank you for dining with us!'
};

function cleanString(value, maxLen) {
  if (value === null || value === undefined) return '';
  var str = String(value).trim();
  if (maxLen && str.length > maxLen) {
    return str.slice(0, maxLen);
  }
  return str;
}

function roundMoney(num) {
  return Math.round((Number(num) + Number.EPSILON) * 100) / 100;
}

function calculateBillAmounts(subtotal, taxPercent, discountPercent) {
  var safeSub = roundMoney(Math.max(0, Number(subtotal) || 0));
  var safeTaxPct = roundMoney(Math.max(0, Math.min(100, Number(taxPercent) || 0)));
  var safeDiscPct = roundMoney(Math.max(0, Math.min(100, Number(discountPercent) || 0)));

  var taxAmount = roundMoney((safeSub * safeTaxPct) / 100);
  var discountAmount = roundMoney((safeSub * safeDiscPct) / 100);
  var totalAmount = roundMoney(Math.max(0, safeSub + taxAmount - discountAmount));

  return {
    subtotal: safeSub,
    taxPercent: safeTaxPct,
    taxAmount: taxAmount,
    discountPercent: safeDiscPct,
    discountAmount: discountAmount,
    totalAmount: totalAmount
  };
}

async function readRestaurantSettings() {
  try {
    var doc = await models.RestaurantSetting.findOne({ key: 'default' }).lean();
    if (!doc) return Object.assign({}, DEFAULT_SETTINGS);
    return {
      restaurantName: cleanString(doc.restaurantName, 120) || DEFAULT_SETTINGS.restaurantName,
      address: cleanString(doc.address, 255),
      phone: cleanString(doc.phone, 30),
      gstin: cleanString(doc.gstin, 30),
      defaultTaxPercent:
        doc.defaultTaxPercent !== undefined && !isNaN(Number(doc.defaultTaxPercent))
          ? roundMoney(Math.max(0, Math.min(100, Number(doc.defaultTaxPercent))))
          : DEFAULT_SETTINGS.defaultTaxPercent,
      invoiceFooter: cleanString(doc.invoiceFooter, 255) || DEFAULT_SETTINGS.invoiceFooter
    };
  } catch (e) {
    return Object.assign({}, DEFAULT_SETTINGS);
  }
}

async function saveRestaurantSettings(data) {
  var current = await readRestaurantSettings();
  var updated = {
    restaurantName: cleanString(data.restaurantName, 120) || current.restaurantName,
    address: cleanString(data.address, 255),
    phone: cleanString(data.phone, 30),
    gstin: cleanString(data.gstin, 30),
    defaultTaxPercent:
      data.defaultTaxPercent !== undefined && !isNaN(Number(data.defaultTaxPercent))
        ? roundMoney(Math.max(0, Math.min(100, Number(data.defaultTaxPercent))))
        : current.defaultTaxPercent,
    invoiceFooter: cleanString(data.invoiceFooter, 255) || DEFAULT_SETTINGS.invoiceFooter
  };

  await models.RestaurantSetting.findOneAndUpdate(
    { key: 'default' },
    { $set: updated },
    { upsert: true, new: true }
  );
  return updated;
}

module.exports = {
  cleanString: cleanString,
  roundMoney: roundMoney,
  calculateBillAmounts: calculateBillAmounts,
  readRestaurantSettings: readRestaurantSettings,
  saveRestaurantSettings: saveRestaurantSettings
};
