<?php
/**
 * Shared page layout: <head>, site header with navigation, and footer.
 * Usage: page_header('Title', ['active' => 'experiments', 'body_class' => '...']); ... page_footer();
 */
declare(strict_types=1);

require_once __DIR__ . '/auth.php';
require_once __DIR__ . '/content.php';
require_once __DIR__ . '/helpers.php';

/** The site logo as inline SVG. */
function logo_svg(): string
{
    // Mark: a ray of light reflecting off a mirror line, inside a rounded tile.
    return '<svg class="logo-mark" viewBox="0 0 40 40" aria-hidden="true" focusable="false">'
        . '<rect x="1" y="1" width="38" height="38" rx="11" fill="currentColor"/>'
        . '<path d="M9 30h22" stroke="#fff" stroke-width="2.6" stroke-linecap="round" opacity=".55"/>'
        . '<path d="M10 9l10 21 10-21" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>'
        . '<circle cx="20" cy="30" r="2.6" fill="#ffd77a"/>'
        . '</svg>';
}

/** One link in the main menu, marked as the current page when it is. */
function nav_link(string $href, string $label, string $key, string $active): string
{
    $current = $key === $active ? ' aria-current="page"' : '';
    return '<li><a href="' . e($href) . '"' . $current . '>' . e($label) . '</a></li>';
}

/** Prints the top of every page: head, skip link, header and menu. */
function page_header(string $title, array $opts = []): void
{
    $active = $opts['active'] ?? '';
    $bodyClass = $opts['body_class'] ?? '';
    $desc = $opts['description'] ?? 'An interactive virtual physics laboratory for Senior High School students in Ghana.';
    $user = current_user();
    $fullTitle = $title === APP_NAME ? APP_NAME : $title . ' · ' . APP_NAME;
    ?><!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title><?= e($fullTitle) ?></title>
<meta name="description" content="<?= e($desc) ?>">
<meta name="csrf-token" content="<?= e(csrf_token()) ?>">
<link rel="icon" href="assets/img/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="<?= e(asset_v('assets/css/tokens.css')) ?>">
<link rel="stylesheet" href="<?= e(asset_v('assets/css/base.css')) ?>">
<link rel="stylesheet" href="<?= e(asset_v('assets/css/site.css')) ?>">
<?php if (!empty($opts['importmap'])): ?>
<script type="importmap"><?= json_encode(['imports' => $opts['importmap']], JSON_UNESCAPED_SLASHES) ?></script>
<?php endif; ?>
<?php foreach ($opts['styles'] ?? [] as $css): ?>
<link rel="stylesheet" href="<?= e(asset_v($css)) ?>">
<?php endforeach; ?>
<script>
  // Apply a saved theme before paint (no flash). Stored per browser only.
  try { var t = localStorage.getItem('vpl.theme'); if (t) document.documentElement.setAttribute('data-theme', t); } catch (e) {}
</script>
</head>
<body class="<?= e($bodyClass) ?>" data-logged-in="<?= $user ? '1' : '0' ?>">
<a class="skip-link" href="#main">Skip to main content</a>
<?php if (empty($opts['no_header'])): ?>
<header class="site-header">
  <div class="container header-inner">
    <a class="brand" href="index.php" aria-label="<?= e(APP_NAME) ?>, home">
      <?= logo_svg() ?>
      <span class="brand-text"><span>Virtual Physics</span> <strong>Lab</strong></span>
    </a>
    <button class="nav-toggle btn btn-quiet" type="button" aria-expanded="false" aria-controls="site-nav">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
      <span>Menu</span>
    </button>
    <nav id="site-nav" class="site-nav" aria-label="Main">
      <ul>
        <?= nav_link('index.php#areas', 'Physics areas', 'areas', $active) ?>
        <?= nav_link('tutorials.php', 'Tutorials', 'tutorials', $active) ?>
        <?= nav_link('experiments.php', 'Experiments', 'experiments', $active) ?>
        <?= nav_link('independent.php', 'Independent lab', 'independent', $active) ?>
        <?= nav_link('my-work.php', 'My work', 'mywork', $active) ?>
      </ul>
      <div class="nav-account">
        <button type="button" class="btn btn-quiet btn-sm theme-toggle" aria-label="Switch colour theme" title="Switch colour theme">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 0 0 0 18c1.1 0 1.7-.8 1.7-1.7 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-.9.8-1.7 1.7-1.7H16a5 5 0 0 0 5-5c0-4-4-7.2-9-7.2z" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="7.5" cy="11" r="1.4" fill="currentColor"/><circle cx="10.5" cy="7.2" r="1.4" fill="currentColor"/><circle cx="15" cy="7.8" r="1.4" fill="currentColor"/></svg>
        </button>
        <?php if ($user): ?>
          <span class="nav-user" title="Signed in"><?= e($user['name']) ?></span>
          <form method="post" action="logout.php" class="inline-form">
            <input type="hidden" name="csrf" value="<?= e(csrf_token()) ?>">
            <button class="btn btn-sm" type="submit">Log out</button>
          </form>
        <?php else: ?>
          <a class="btn btn-sm btn-quiet" href="login.php">Log in</a>
          <a class="btn btn-sm" href="register.php">Create account</a>
        <?php endif; ?>
      </div>
    </nav>
  </div>
</header>
<?php if (($opts['active'] ?? '') !== 'home'): $back = $opts['back'] ?? ['href' => 'index.php', 'label' => 'Home']; ?>
<nav class="back-bar" aria-label="Back">
  <div class="container">
    <a class="back-link" href="<?= e($back['href']) ?>" data-back>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
      <span>Back</span><span class="visually-hidden">to <?= e($back['label']) ?></span>
    </a>
  </div>
</nav>
<?php endif; ?>
<?php endif;
}

/** Prints the bottom of every page: footer and scripts. */
function page_footer(array $opts = []): void
{
    if (empty($opts['no_footer'])): ?>
<footer class="site-footer">
  <div class="container footer-inner">
    <div>
      <a class="brand brand-footer" href="index.php"><?= logo_svg() ?><span class="brand-text"><span>Virtual Physics</span> <strong>Lab</strong></span></a>
      <p class="muted">Practise WASSCE Physics practicals anywhere. The virtual lab supports your school laboratory sessions; it does not replace them.</p>
    </div>
    <nav aria-label="Footer">
      <ul class="footer-links">
        <?php foreach (all_areas() as $a): ?>
          <li><a href="area.php?slug=<?= e($a['slug']) ?>"><?= e($a['name']) ?></a></li>
        <?php endforeach; ?>
      </ul>
    </nav>
    <p class="footer-note muted">A university web technologies project for SHS students in Ghana.</p>
  </div>
</footer>
<?php endif; ?>
<script src="<?= e(asset_v('assets/js/core/site.js')) ?>"></script>
<?php foreach ($opts['scripts'] ?? [] as $js): ?>
<script src="<?= e(asset_v($js)) ?>"></script>
<?php endforeach; ?>
<?php foreach ($opts['modules'] ?? [] as $js): ?>
<script type="module" src="<?= e(asset_v($js)) ?>"></script>
<?php endforeach; ?>
</body>
</html>
<?php
}
