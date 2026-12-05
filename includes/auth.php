<?php
/**
 * Sessions, authentication and CSRF protection.
 * Passwords are hashed with password_hash() (bcrypt/argon) and never stored in plain text.
 */
declare(strict_types=1);

require_once __DIR__ . '/db.php';

/** Starts the login session with safe cookie settings. */
function start_session(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    session_name('vpl_session');
    session_set_cookie_params([
        'lifetime' => 0,
        'path'     => '/',
        'secure'   => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
}

/** The logged-in user's details, or null for a guest. */
function current_user(): ?array
{
    start_session();
    return $_SESSION['user'] ?? null;
}

/** True when someone is logged in. */
function is_logged_in(): bool
{
    return current_user() !== null;
}

/** Logs a user in and gives them a new session id (stops session theft). */
function login_user(array $user): void
{
    start_session();
    session_regenerate_id(true); // prevent session fixation
    $_SESSION['user'] = ['id' => (int) $user['id'], 'name' => $user['name'], 'email' => $user['email']];
}

/** Logs the user out and clears the session. */
function logout_user(): void
{
    start_session();
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        $p = session_get_cookie_params();
        setcookie(session_name(), '', time() - 42000, $p['path'], $p['domain'] ?? '', $p['secure'], $p['httponly']);
    }
    session_destroy();
}

/** The security token put in every form to block forged requests (CSRF). */
function csrf_token(): string
{
    start_session();
    if (empty($_SESSION['csrf'])) {
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf'];
}

/** Checks a submitted security token against the session's one. */
function csrf_valid(?string $token): bool
{
    start_session();
    return is_string($token) && !empty($_SESSION['csrf']) && hash_equals($_SESSION['csrf'], $token);
}

/** Find a user by email; returns the row including password_hash, or null. */
function find_user_by_email(string $email): ?array
{
    $pdo = db();
    if (!$pdo) {
        return null;
    }
    $stmt = $pdo->prepare('SELECT id, name, email, password_hash FROM users WHERE email = ?');
    $stmt->execute([strtolower($email)]);
    $row = $stmt->fetch();
    return $row ?: null;
}

/** Creates an account with a hashed password and returns its id. */
function create_user(string $name, string $email, string $password): int
{
    $stmt = db()->prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)');
    $stmt->execute([$name, strtolower($email), password_hash($password, PASSWORD_DEFAULT)]);
    return (int) db()->lastInsertId();
}
