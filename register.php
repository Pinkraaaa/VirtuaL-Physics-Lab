<?php
require __DIR__ . '/includes/bootstrap.php';

// Where to go afterwards: only a lab page on this site is accepted, so the link cannot send people elsewhere.
$return = (string) ($_GET['return'] ?? $_POST['return'] ?? '');
$safe_return = preg_match('/^lab\.php\?[A-Za-z0-9=&:_.-]{1,120}$/', $return) ? $return : '';

if (is_logged_in()) {
    redirect('my-work.php');
}
$errors = [];
$name = '';
$email = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $name = trim((string) ($_POST['name'] ?? ''));
    $email = trim((string) ($_POST['email'] ?? ''));
    $password = (string) ($_POST['password'] ?? '');
    $confirm = (string) ($_POST['confirm'] ?? '');

    if (!csrf_valid($_POST['csrf'] ?? null)) {
        $errors['form'] = 'Your session expired. Please try again.';
    }
    if ($name === '' || mb_strlen($name) > 80) {
        $errors['name'] = 'Enter your name (up to 80 characters).';
    }
    if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 190) {
        $errors['email'] = 'Enter a valid email address, for example ama@example.com.';
    }
    if (strlen($password) < 8) {
        $errors['password'] = 'Use at least 8 characters for your password.';
    } elseif (strlen($password) > 200) {
        $errors['password'] = 'That password is too long.';
    }
    if ($password !== $confirm) {
        $errors['confirm'] = 'The two passwords do not match.';
    }
    if (!$errors && !db_available()) {
        $errors['form'] = db_help();
    }
    if (!$errors && find_user_by_email($email)) {
        $errors['email'] = 'An account with this email already exists. Try logging in.';
    }
    if (!$errors) {
        try {
            $id = create_user($name, $email, $password);
            login_user(['id' => $id, 'name' => $name, 'email' => strtolower($email)]);
            redirect($safe_return ? $safe_return . '&welcome=1' : 'my-work.php?welcome=1');
        } catch (PDOException $e) {
            error_log('Register failed: ' . $e->getMessage());
            $errors['form'] = 'Your account could not be created. Please try again.';
        }
    }
}

/** The error message under a form field, if that field has one. */
function field_error(array $errors, string $key): string
{
    return isset($errors[$key]) ? '<p class="field-error" id="err-' . $key . '">' . e($errors[$key]) . '</p>' : '';
}
/** The aria-describedby attribute linking a field to its error message. */
function described(array $errors, string $key): string
{
    return isset($errors[$key]) ? ' aria-invalid="true" aria-describedby="err-' . $key . '"' : '';
}

page_header('Create an account');
?>
<main id="main" class="auth-wrap">
  <div class="card auth-card">
    <h1>Create an account</h1>
    <p class="muted">Save your experiments and notebook so you can open them on any computer. You can always use the lab as a guest instead.</p>
    <?php if (!empty($errors['form'])): ?><div class="alert alert-error" role="alert"><?= e($errors['form']) ?></div><?php endif; ?>
    <?php if ($errors && empty($errors['form'])): ?><div class="alert alert-error" role="alert">Please correct the highlighted fields.</div><?php endif; ?>
    <form method="post" novalidate>
      <input type="hidden" name="csrf" value="<?= e(csrf_token()) ?>">
      <?php if ($safe_return): ?><input type="hidden" name="return" value="<?= e($safe_return) ?>"><?php endif; ?>
      <div class="field">
        <label for="name">Name</label>
        <input id="name" name="name" type="text" autocomplete="name" required maxlength="80" value="<?= e($name) ?>"<?= described($errors, 'name') ?>>
        <?= field_error($errors, 'name') ?>
      </div>
      <div class="field">
        <label for="email">Email</label>
        <input id="email" name="email" type="email" autocomplete="email" required value="<?= e($email) ?>"<?= described($errors, 'email') ?>>
        <?= field_error($errors, 'email') ?>
      </div>
      <div class="field">
        <label for="password">Password</label>
        <span class="hint" id="pw-hint">At least 8 characters.</span>
        <input id="password" name="password" type="password" autocomplete="new-password" required minlength="8"<?= described($errors, 'password') ?: ' aria-describedby="pw-hint"' ?>>
        <?= field_error($errors, 'password') ?>
      </div>
      <div class="field">
        <label for="confirm">Confirm password</label>
        <input id="confirm" name="confirm" type="password" autocomplete="new-password" required<?= described($errors, 'confirm') ?>>
        <?= field_error($errors, 'confirm') ?>
      </div>
      <button class="btn btn-primary" type="submit">Create account</button>
    </form>
    <p class="auth-alt">Already have an account? <a href="login.php">Log in</a></p>
  </div>
</main>
<?php page_footer(['no_footer' => true]);
