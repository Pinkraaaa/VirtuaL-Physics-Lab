<?php
require __DIR__ . '/includes/bootstrap.php';

// Where to go afterwards: only a lab page on this site is accepted, so the link cannot send people elsewhere.
$return = (string) ($_GET['return'] ?? $_POST['return'] ?? '');
$safe_return = preg_match('/^lab\.php\?[A-Za-z0-9=&:_.-]{1,120}$/', $return) ? $return : '';

if (is_logged_in()) {
    redirect('my-work.php');
}
$error = '';
$email = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $email = trim((string) ($_POST['email'] ?? ''));
    $password = (string) ($_POST['password'] ?? '');
    // Slow down repeated guessing within one session
    $_SESSION['login_attempts'] = ($_SESSION['login_attempts'] ?? 0) + 1;
    if ($_SESSION['login_attempts'] > 5) {
        usleep(min(5, $_SESSION['login_attempts'] - 5) * 400000);
    }

    if (!csrf_valid($_POST['csrf'] ?? null)) {
        $error = 'Your session expired. Please try again.';
    } elseif ($email === '' || $password === '') {
        $error = 'Enter your email and password.';
    } elseif (!db_available()) {
        $error = db_help();
    } else {
        $user = find_user_by_email($email);
        if ($user && password_verify($password, $user['password_hash'])) {
            if (password_needs_rehash($user['password_hash'], PASSWORD_DEFAULT)) {
                db()->prepare('UPDATE users SET password_hash = ? WHERE id = ?')->execute([password_hash($password, PASSWORD_DEFAULT), $user['id']]);
            }
            $_SESSION['login_attempts'] = 0;
            login_user($user);
            redirect($safe_return ?: 'my-work.php');
        }
        $error = 'That email and password do not match an account.';
    }
}

page_header('Log in');
?>
<main id="main" class="auth-wrap">
  <div class="card auth-card">
    <h1>Log in</h1>
    <p class="muted">Open your saved experiments and notebook.</p>
    <?php if ($error): ?><div class="alert alert-error" role="alert"><?= e($error) ?></div><?php endif; ?>
    <form method="post" novalidate>
      <input type="hidden" name="csrf" value="<?= e(csrf_token()) ?>">
      <?php if ($safe_return): ?><input type="hidden" name="return" value="<?= e($safe_return) ?>"><?php endif; ?>
      <div class="field">
        <label for="email">Email</label>
        <input id="email" name="email" type="email" autocomplete="email" required value="<?= e($email) ?>">
      </div>
      <div class="field">
        <label for="password">Password</label>
        <input id="password" name="password" type="password" autocomplete="current-password" required>
      </div>
      <button class="btn btn-primary" type="submit">Log in</button>
    </form>
    <p class="muted" style="font-size:var(--text-sm)">Forgot your password? This site cannot email you a new one yet. Ask your teacher to reset it, or create a new account.</p>
    <p class="auth-alt">New here? <a href="register.php">Create an account</a> or <a href="lab.php?exp=laws-of-reflection">try the lab as a guest</a>.</p>
  </div>
</main>
<?php page_footer(['no_footer' => true]);
