<?php
/** Helpers for JSON endpoints in /api. */
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';

/** Sends a JSON answer with a status code and stops. */
function json_out(array $data, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

/** Sends a JSON error message with a status code and stops. */
function json_error(string $message, int $status = 400): never
{
    json_out(['ok' => false, 'error' => $message], $status);
}

/** Read and decode the JSON request body (limited to 1 MB). */
function json_body(): array
{
    $raw = file_get_contents('php://input', false, null, 0, 1_048_576 + 1);
    if ($raw === false || strlen($raw) > 1_048_576) {
        json_error('The data sent is too large.', 413);
    }
    $data = json_decode($raw, true);
    if (!is_array($data)) {
        json_error('The data sent is not valid JSON.');
    }
    return $data;
}

/** Endpoints that change data need a signed-in user, a working database and a valid CSRF token. */
function require_api_user(bool $write): array
{
    $user = current_user();
    if (!$user) {
        json_error('Please log in to save work to your account.', 401);
    }
    if (!db_available()) {
        json_error('The database is not available. Your work is still saved in this browser.', 503);
    }
    if ($write && !csrf_valid($_SERVER['HTTP_X_CSRF_TOKEN'] ?? null)) {
        json_error('Your session has expired. Reload the page and try again.', 419);
    }
    return $user;
}
