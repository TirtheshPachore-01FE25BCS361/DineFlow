-- =============================================================================
-- File: database/verify_database.sql
-- Purpose: Read-only verification queries for the `dineflow` MySQL 8.0 database.
--          Checks that all 11 tables, primary keys, foreign keys, sample row
--          counts, and bcrypt-hashed demo staff accounts are present.
-- Safety: Contains ONLY SELECT and SHOW statements (never modifies or drops data).
-- =============================================================================

USE dineflow;

-- -----------------------------------------------------------------------------
-- 1. List all tables in the `dineflow` database (expected: 11 tables)
-- -----------------------------------------------------------------------------
SHOW TABLES;

-- -----------------------------------------------------------------------------
-- 2. Verify Primary Key constraints for every table in `dineflow`
-- -----------------------------------------------------------------------------
SELECT
  kcu.TABLE_NAME,
  kcu.CONSTRAINT_NAME,
  kcu.COLUMN_NAME
FROM information_schema.TABLE_CONSTRAINTS tc
JOIN information_schema.KEY_COLUMN_USAGE kcu
  ON tc.CONSTRAINT_SCHEMA = kcu.CONSTRAINT_SCHEMA
 AND tc.TABLE_NAME = kcu.TABLE_NAME
 AND tc.CONSTRAINT_NAME = kcu.CONSTRAINT_NAME
WHERE tc.TABLE_SCHEMA = 'dineflow'
  AND tc.CONSTRAINT_TYPE = 'PRIMARY KEY'
ORDER BY kcu.TABLE_NAME;

-- -----------------------------------------------------------------------------
-- 3. Verify Foreign Key relationships and update/delete rules
-- -----------------------------------------------------------------------------
SELECT
  kcu.TABLE_NAME AS child_table,
  kcu.COLUMN_NAME AS fk_column,
  kcu.CONSTRAINT_NAME,
  kcu.REFERENCED_TABLE_NAME AS parent_table,
  kcu.REFERENCED_COLUMN_NAME AS parent_column,
  rc.UPDATE_RULE,
  rc.DELETE_RULE
FROM information_schema.KEY_COLUMN_USAGE kcu
JOIN information_schema.REFERENTIAL_CONSTRAINTS rc
  ON kcu.CONSTRAINT_SCHEMA = rc.CONSTRAINT_SCHEMA
 AND kcu.CONSTRAINT_NAME = rc.CONSTRAINT_NAME
WHERE kcu.TABLE_SCHEMA = 'dineflow'
  AND kcu.REFERENCED_TABLE_NAME IS NOT NULL
ORDER BY kcu.TABLE_NAME, kcu.COLUMN_NAME;

-- -----------------------------------------------------------------------------
-- 4. Check sample record counts across all 11 expected tables
-- -----------------------------------------------------------------------------
SELECT 'users' AS table_name, COUNT(*) AS row_count FROM users
UNION ALL SELECT 'categories', COUNT(*) FROM categories
UNION ALL SELECT 'menu_items', COUNT(*) FROM menu_items
UNION ALL SELECT 'restaurant_areas', COUNT(*) FROM restaurant_areas
UNION ALL SELECT 'restaurant_tables', COUNT(*) FROM restaurant_tables
UNION ALL SELECT 'customers', COUNT(*) FROM customers
UNION ALL SELECT 'orders', COUNT(*) FROM orders
UNION ALL SELECT 'order_items', COUNT(*) FROM order_items
UNION ALL SELECT 'reservations', COUNT(*) FROM reservations
UNION ALL SELECT 'bills', COUNT(*) FROM bills
UNION ALL SELECT 'payments', COUNT(*) FROM payments;

-- -----------------------------------------------------------------------------
-- 5. Verify demo staff accounts and bcrypt password hash format ($2a$/$2b$/$2y$, length 60)
--    Uses LEFT() and CHAR_LENGTH() so full hashes are not exposed in output.
-- -----------------------------------------------------------------------------
SELECT
  id,
  name,
  username,
  role,
  is_active,
  LEFT(password_hash, 4) AS hash_prefix,
  CHAR_LENGTH(password_hash) AS hash_length
FROM users
ORDER BY id;
