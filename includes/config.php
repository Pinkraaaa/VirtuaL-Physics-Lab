<?php
/**
 * Site configuration.
 * Defaults match a fresh XAMPP install (MySQL user "root" with no password).
 * To use different settings without editing this file, create includes/config.local.php
 * and define the constants there, e.g.  define('DB_PASS', 'secret');
 * This file is server-side only; credentials are never sent to the browser.
 */
declare(strict_types=1);

if (is_file(__DIR__ . '/config.local.php')) {
    require __DIR__ . '/config.local.php';
}

defined('APP_NAME') || define('APP_NAME', 'Virtual Physics Lab');
defined('DB_HOST')  || define('DB_HOST', '127.0.0.1');
defined('DB_PORT')  || define('DB_PORT', 3306);
defined('DB_NAME')  || define('DB_NAME', 'physics_lab');
defined('DB_USER')  || define('DB_USER', 'root');
defined('DB_PASS')  || define('DB_PASS', '');
// Show PHP errors while developing; keep false for demonstrations and testing with students.
defined('APP_DEBUG') || define('APP_DEBUG', false);

ini_set('display_errors', APP_DEBUG ? '1' : '0');
error_reporting(E_ALL);
