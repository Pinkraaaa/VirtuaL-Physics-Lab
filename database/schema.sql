-- Virtual Physics Lab database schema (MySQL 8 / MariaDB 10.4+, XAMPP compatible)
-- Import in phpMyAdmin: Import > choose this file > Go. It creates the database `physics_lab`.

CREATE DATABASE IF NOT EXISTS physics_lab CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE physics_lab;

-- Students (and teachers) who create an account. Passwords are stored only as password_hash() output.
CREATE TABLE IF NOT EXISTS users (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(80)  NOT NULL,
  email         VARCHAR(190) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- The experiments the platform offers. Content (aim, procedure, ...) lives in data/experiments.json;
-- this table gives each experiment a stable id for saved work.
CREATE TABLE IF NOT EXISTS experiments (
  id    SMALLINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  slug  VARCHAR(60)  NOT NULL UNIQUE,
  area  ENUM('mechanics','optics','heat','electricity') NOT NULL,
  title VARCHAR(120) NOT NULL
) ENGINE=InnoDB;

-- A saved laboratory session: the bench setup and the calculated results.
-- experiment_id is NULL for an independent-lab session (area tells which lab).
CREATE TABLE IF NOT EXISTS saved_runs (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id       INT UNSIGNED NOT NULL,
  experiment_id SMALLINT UNSIGNED NULL,
  area          ENUM('mechanics','optics','heat','electricity') NOT NULL,
  mode          ENUM('guided','independent') NOT NULL,
  title         VARCHAR(120) NOT NULL,
  setup_json    MEDIUMTEXT   NOT NULL,          -- apparatus positions, pencil marks, settings
  results_json  TEXT         NULL,              -- calculated results and conclusion
  created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_runs_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_runs_exp  FOREIGN KEY (experiment_id) REFERENCES experiments(id) ON DELETE SET NULL,
  INDEX idx_runs_user (user_id, updated_at)
) ENGINE=InnoDB;

-- One row per recorded reading in a saved run (e.g. i and r for reflection).
CREATE TABLE IF NOT EXISTS readings (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  run_id      INT UNSIGNED NOT NULL,
  row_no      SMALLINT UNSIGNED NOT NULL,
  values_json VARCHAR(1000) NOT NULL,           -- e.g. {"i":30,"r":30}
  CONSTRAINT fk_readings_run FOREIGN KEY (run_id) REFERENCES saved_runs(id) ON DELETE CASCADE,
  UNIQUE KEY uq_run_row (run_id, row_no)
) ENGINE=InnoDB;

-- Notebook text for a saved run.
CREATE TABLE IF NOT EXISTS notebook_entries (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id       INT UNSIGNED NOT NULL,
  run_id        INT UNSIGNED NULL,
  experiment_id SMALLINT UNSIGNED NULL,
  body          TEXT NOT NULL,
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_notes_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_notes_run  FOREIGN KEY (run_id) REFERENCES saved_runs(id) ON DELETE CASCADE,
  CONSTRAINT fk_notes_exp  FOREIGN KEY (experiment_id) REFERENCES experiments(id) ON DELETE SET NULL
) ENGINE=InnoDB;

INSERT INTO experiments (slug, area, title) VALUES
  ('hookes-law', 'mechanics', 'Verification of Hooke''s Law'),
  ('density', 'mechanics', 'Determination of the Density of Solids'),
  ('laws-of-reflection', 'optics', 'Verification of the Laws of Reflection'),
  ('snells-law', 'optics', 'Determination of Refractive Index Using Snell''s Law'),
  ('apparent-depth', 'optics', 'Determination of Refractive Index by the Apparent Depth Method'),
  ('prism-deviation', 'optics', 'Deviation of Light by a Triangular Prism'),
  ('heating-rates', 'heat', 'Comparison of the Heating Rates of Different Materials'),
  ('specific-heat-capacity', 'heat', 'Specific Heat Capacity of a Solid by the Method of Mixtures'),
  ('ohms-law', 'electricity', 'Verification of Ohm''s Law')
ON DUPLICATE KEY UPDATE title = VALUES(title), area = VALUES(area);
