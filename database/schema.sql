-- =============================================================================
-- File: database/schema.sql
-- Purpose: Defines the `dineflow` relational MySQL 8.0 database and all 11 tables
--          required by the DineFlow Restaurant Management System.
-- Safety: Uses `CREATE DATABASE IF NOT EXISTS` and `CREATE TABLE IF NOT EXISTS`
--         so an existing database or table is never accidentally dropped.
-- =============================================================================

CREATE DATABASE IF NOT EXISTS dineflow
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE dineflow;

-- -----------------------------------------------------------------------------
-- 1. users
-- Purpose: Stores staff login accounts and role assignments for all 4 dashboards.
-- Relationship: Referenced by orders (waiter_id), bills (billed_by), payments (received_by).
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  username VARCHAR(50) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('admin', 'waiter', 'billing', 'management') NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- -----------------------------------------------------------------------------
-- 2. categories
-- Purpose: Organizes menu dishes into logical sections (e.g., Starters, Mains).
-- Relationship: 1 Category -> Many Menu Items (menu_items.category_id).
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS categories (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80) NOT NULL UNIQUE,
  description VARCHAR(255) NULL
) ENGINE=InnoDB;

-- -----------------------------------------------------------------------------
-- 3. menu_items
-- Purpose: Stores dishes, prices, vegetarian flag, and current availability.
-- Relationship: Many Menu Items -> 1 Category; referenced by order_items.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS menu_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  category_id INT NOT NULL,
  name VARCHAR(120) NOT NULL,
  price DECIMAL(10, 2) NOT NULL CHECK (price >= 0),
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  is_veg BOOLEAN NOT NULL DEFAULT TRUE,
  CONSTRAINT fk_menu_items_category
    FOREIGN KEY (category_id) REFERENCES categories(id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT
) ENGINE=InnoDB;

-- -----------------------------------------------------------------------------
-- 4. restaurant_areas
-- Purpose: Stores configurable dining areas/floors (never hardcoded in UI).
-- Relationship: 1 Area -> Many Tables (restaurant_tables.area_id).
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS restaurant_areas (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80) NOT NULL UNIQUE,
  description VARCHAR(255) NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
) ENGINE=InnoDB;

-- -----------------------------------------------------------------------------
-- 5. restaurant_tables
-- Purpose: Stores physical tables, seating capacity, and live table status.
-- Relationship: Many Tables -> 1 Area; 1 Table -> Many Orders / Reservations.
-- Constraint: Table numbers must be unique within the same dining area.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS restaurant_tables (
  id INT AUTO_INCREMENT PRIMARY KEY,
  area_id INT NOT NULL,
  table_number VARCHAR(20) NOT NULL,
  capacity INT NOT NULL CHECK (capacity > 0),
  status ENUM('available', 'occupied', 'reserved') NOT NULL DEFAULT 'available',
  CONSTRAINT uq_area_table UNIQUE (area_id, table_number),
  CONSTRAINT fk_tables_area
    FOREIGN KEY (area_id) REFERENCES restaurant_areas(id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT
) ENGINE=InnoDB;

-- -----------------------------------------------------------------------------
-- 6. customers
-- Purpose: Stores customer contact details for table reservations and orders.
-- Relationship: 1 Customer -> Many Reservations / Orders.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS customers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  phone VARCHAR(20) NOT NULL UNIQUE,
  email VARCHAR(120) NULL
) ENGINE=InnoDB;

-- -----------------------------------------------------------------------------
-- 7. orders
-- Purpose: Tracks dining orders placed at a table by a waiter.
-- Relationships: Linked to restaurant_tables, users (waiter), and optional customers.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS orders (
  id INT AUTO_INCREMENT PRIMARY KEY,
  table_id INT NOT NULL,
  waiter_id INT NOT NULL,
  customer_id INT NULL,
  status ENUM('pending', 'sent_to_kitchen', 'preparing', 'served', 'billed', 'cancelled')
    NOT NULL DEFAULT 'pending',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_orders_table
    FOREIGN KEY (table_id) REFERENCES restaurant_tables(id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT fk_orders_waiter
    FOREIGN KEY (waiter_id) REFERENCES users(id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT fk_orders_customer
    FOREIGN KEY (customer_id) REFERENCES customers(id)
    ON UPDATE CASCADE
    ON DELETE SET NULL
) ENGINE=InnoDB;

-- -----------------------------------------------------------------------------
-- 8. order_items
-- Purpose: Stores each dish and quantity inside an order, preserving unit_price
--          at order time so historical bills stay accurate if menu prices change.
-- Relationship: Many Order Items -> 1 Order (cascade delete) and 1 Menu Item.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS order_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_id INT NOT NULL,
  menu_item_id INT NOT NULL,
  quantity INT NOT NULL CHECK (quantity > 0),
  unit_price DECIMAL(10, 2) NOT NULL CHECK (unit_price >= 0),
  CONSTRAINT fk_order_items_order
    FOREIGN KEY (order_id) REFERENCES orders(id)
    ON UPDATE CASCADE
    ON DELETE CASCADE,
  CONSTRAINT fk_order_items_menu_item
    FOREIGN KEY (menu_item_id) REFERENCES menu_items(id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT
) ENGINE=InnoDB;

-- -----------------------------------------------------------------------------
-- 9. reservations
-- Purpose: Stores advance table bookings with scheduled time and party size.
-- Relationships: Linked to customers and optionally assigned to a restaurant_table.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS reservations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  customer_id INT NOT NULL,
  table_id INT NULL,
  reservation_time DATETIME NOT NULL,
  party_size INT NOT NULL CHECK (party_size > 0),
  status ENUM('confirmed', 'seated', 'completed', 'cancelled') NOT NULL DEFAULT 'confirmed',
  notes VARCHAR(255) NULL,
  CONSTRAINT fk_reservations_customer
    FOREIGN KEY (customer_id) REFERENCES customers(id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT fk_reservations_table
    FOREIGN KEY (table_id) REFERENCES restaurant_tables(id)
    ON UPDATE CASCADE
    ON DELETE SET NULL
) ENGINE=InnoDB;

-- -----------------------------------------------------------------------------
-- 10. bills
-- Purpose: Stores backend-calculated subtotal, tax, discount, and final total.
-- Relationship: 1-to-1 with orders (enforced by UNIQUE order_id) and linked to billing staff.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS bills (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_id INT NOT NULL UNIQUE,
  billed_by INT NOT NULL,
  subtotal DECIMAL(10, 2) NOT NULL CHECK (subtotal >= 0),
  tax_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00 CHECK (tax_amount >= 0),
  discount_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00 CHECK (discount_amount >= 0),
  total_amount DECIMAL(10, 2) NOT NULL CHECK (total_amount >= 0),
  payment_status ENUM('unpaid', 'paid') NOT NULL DEFAULT 'unpaid',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_bills_order
    FOREIGN KEY (order_id) REFERENCES orders(id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT fk_bills_user
    FOREIGN KEY (billed_by) REFERENCES users(id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT
) ENGINE=InnoDB;

-- -----------------------------------------------------------------------------
-- 11. payments
-- Purpose: Records payment method (cash, upi, card) and amount paid for a bill.
-- Relationships: Linked to bills and the billing user who received payment.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS payments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  bill_id INT NOT NULL,
  received_by INT NOT NULL,
  payment_method ENUM('cash', 'upi', 'card') NOT NULL,
  amount DECIMAL(10, 2) NOT NULL CHECK (amount > 0),
  paid_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_payments_bill
    FOREIGN KEY (bill_id) REFERENCES bills(id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT fk_payments_user
    FOREIGN KEY (received_by) REFERENCES users(id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT
) ENGINE=InnoDB;
