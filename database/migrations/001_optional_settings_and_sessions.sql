-- =============================================================================
-- File: database/migrations/001_optional_settings_and_sessions.sql
-- Purpose: Optional migration script (requires MySQL administrator/root privileges)
--          if you later want to store restaurant invoice settings and sessions
--          inside MySQL tables instead of server/config/restaurant-settings.json
--          and in-memory session storage.
-- Note: Do NOT execute with the restricted `dineflow_app` account.
-- =============================================================================

USE dineflow;

CREATE TABLE IF NOT EXISTS restaurant_settings (
  id INT PRIMARY KEY DEFAULT 1,
  restaurant_name VARCHAR(120) NOT NULL DEFAULT 'DineFlow',
  address VARCHAR(255) NOT NULL DEFAULT '',
  phone VARCHAR(30) NOT NULL DEFAULT '',
  gstin VARCHAR(30) NOT NULL DEFAULT '',
  default_tax_percent DECIMAL(5, 2) NOT NULL DEFAULT 5.00,
  invoice_footer VARCHAR(255) NOT NULL DEFAULT 'Thank you for dining with us!',
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS user_sessions (
  session_id VARCHAR(64) PRIMARY KEY,
  user_id INT NOT NULL,
  role ENUM('admin', 'waiter', 'billing', 'management') NOT NULL,
  expires_at DATETIME NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_sessions_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE
) ENGINE=InnoDB;
