-- =============================================================================
-- File: database/seed.sql
-- Purpose: Initializes only the single starter Administrator account (`admin`)
--          so the system can be accessed for initial configuration.
--          All other staff accounts (waiters, billing, managers), categories,
--          menu items, seating areas, tables, and orders are created by the
--          administrator or staff through the application dashboards.
-- Safety: Uses `INSERT IGNORE` so existing records are never overwritten.
-- =============================================================================

USE dineflow;

-- Initial Administrator Account (admin / admin123, hashed with bcryptjs)
INSERT IGNORE INTO users (id, name, username, password_hash, role, is_active) VALUES
  (1, 'Administrator', 'admin', '$2a$10$bo82Lh0TUEEHeJuaVb6T1ubikMGn503z/RSyPQ3Gj5jjOJ6i2EfPe', 'admin', TRUE);
