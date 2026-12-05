<?php
/**
 * Database access (PDO, MySQL).
 * db() returns a shared PDO connection, or null if MySQL is not available, so the site
 * still works in guest mode. On the first visit it creates the database and tables by itself.
 */
declare(strict_types=1);

require_once __DIR__ . '/config.php';

/**
 * Why the database could not be used, for a helpful message:
 * 'server' = MySQL is not running, 'login' = wrong MySQL user or password, 'setup' = anything else.
 */
function db_problem(?string $set = null): ?string
{
    static $problem = null;
    if ($set !== null) {
        $problem = $set;
    }
    return $problem;
}

/** Opens a PDO connection; with no database name it connects to the MySQL server only. */
function db_connect(?string $name): PDO
{
    // Remembers which password worked, so later connections skip the failed tries.
    static $workingPass = null;
    $dsn = sprintf('mysql:host=%s;port=%d;charset=utf8mb4', DB_HOST, DB_PORT) . ($name ? ';dbname=' . $name : '');
    $options = [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => false,
    ];
    // Try the configured password first, then the defaults of common local servers:
    // XAMPP/WAMP use no password, AMPPS uses "mysql", MAMP uses "root".
    $passwords = $workingPass !== null ? [$workingPass] : array_values(array_unique([DB_PASS, '', 'mysql', 'root']));
    foreach ($passwords as $i => $pass) {
        try {
            $pdo = new PDO($dsn, DB_USER, $pass, $options);
            $workingPass = $pass;
            return $pdo;
        } catch (PDOException $e) {
            // 1045 = "Access denied": try the next password; anything else is a real error.
            $last = $i === count($passwords) - 1;
            if ((int) ($e->errorInfo[1] ?? $e->getCode()) !== 1045 || $last) {
                throw $e;
            }
        }
    }
    throw new RuntimeException('No MySQL password to try.');
}

/**
 * First-run setup: creates the database and its tables from database/schema.sql, so nobody
 * has to import anything in phpMyAdmin. Safe to run again (every statement is "IF NOT EXISTS").
 */
function db_install(): void
{
    $sql = (string) file_get_contents(__DIR__ . '/../database/schema.sql');
    $sql = str_replace('physics_lab', DB_NAME, $sql);
    $sql = preg_replace('/^\s*--.*$/m', '', $sql);           // drop comment lines
    $server = db_connect(null);
    foreach (array_filter(array_map('trim', explode(';', $sql))) as $statement) {
        $server->exec($statement);
    }
}

/** Makes sure every experiment in data/experiments.json has a row, so saved work can point to it. */
function db_sync_experiments(PDO $pdo): void
{
    $rows = $pdo->query('SELECT slug FROM experiments')->fetchAll(PDO::FETCH_COLUMN);
    $add = $pdo->prepare('INSERT INTO experiments (slug, area, title) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE title = VALUES(title)');
    foreach (all_experiments() as $x) {
        if (!in_array($x['slug'], $rows, true)) {
            $add->execute([$x['slug'], $x['area'], $x['title']]);
        }
    }
}

/** The database connection, or null when MySQL is not available (the site still works as guest). */
function db(): ?PDO
{
    static $pdo = null;
    static $failed = false;
    if ($pdo !== null || $failed) {
        return $pdo;
    }
    try {
        try {
            $pdo = db_connect(DB_NAME);
            // The database exists but the tables were never imported: create them now.
            if (!$pdo->query("SHOW TABLES LIKE 'saved_runs'")->fetch()) {
                db_install();
            }
        } catch (PDOException $e) {
            if ((int) ($e->errorInfo[1] ?? 0) !== 1049) {   // 1049 = "Unknown database"
                throw $e;
            }
            db_install();                                   // first run: create it
            $pdo = db_connect(DB_NAME);
        }
        if (function_exists('all_experiments')) {
            db_sync_experiments($pdo);
        }
    } catch (Throwable $e) {
        error_log('Physics Lab DB connection failed: ' . $e->getMessage());
        $code = $e instanceof PDOException ? (int) ($e->errorInfo[1] ?? $e->getCode()) : 0;
        db_problem(in_array($code, [2002, 2003, 2005, 2006], true) || str_contains($e->getMessage(), 'refused') ? 'server'
            : ($code === 1045 || $code === 1044 ? 'login' : 'setup'));
        $failed = true;
        $pdo = null;
    }
    return $pdo;
}

/** True when the database can be used. */
function db_available(): bool
{
    return db() !== null;
}

/** A plain-English explanation of why accounts are not working, with what to do about it. */
function db_help(): string
{
    switch (db_problem()) {
        case 'server':
            return 'Accounts need MySQL, and MySQL is not running. Open the XAMPP Control Panel and press Start next to MySQL, then try again. You can still use every lab as a guest.';
        case 'login':
            return 'MySQL refused the user name or password in includes/config.php. If your MySQL has a password, put it in includes/config.local.php (see the README). You can still use every lab as a guest.';
        default:
            return 'Accounts are not available because the database could not be set up. Check that MySQL is started in XAMPP, then try again. You can still use every lab as a guest.';
    }
}

/** Look up the numeric id of an experiment from its slug. */
function experiment_id(string $slug): ?int
{
    $pdo = db();
    if (!$pdo) {
        return null;
    }
    $stmt = $pdo->prepare('SELECT id FROM experiments WHERE slug = ?');
    $stmt->execute([$slug]);
    $id = $stmt->fetchColumn();
    return $id === false ? null : (int) $id;
}
