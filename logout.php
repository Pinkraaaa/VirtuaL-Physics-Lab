<?php
require __DIR__ . '/includes/bootstrap.php';

// Log out only by POST with a valid token, so a link on another site cannot log a student out.
if ($_SERVER['REQUEST_METHOD'] === 'POST' && csrf_valid($_POST['csrf'] ?? null)) {
    logout_user();
}
redirect('index.php');
