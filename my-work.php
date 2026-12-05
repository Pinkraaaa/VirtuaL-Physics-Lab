<?php
/**
 * My work: experiments saved to the account and in this browser, with open, copy and delete.
 */
require __DIR__ . '/includes/bootstrap.php';

$user = current_user();
$serverRuns = [];
if ($user && db_available()) {
    $stmt = db()->prepare('SELECT r.id, r.title, r.mode, r.area, r.updated_at, e.slug AS experiment,
                                  (SELECT COUNT(*) FROM readings x WHERE x.run_id = r.id) AS reading_count
                           FROM saved_runs r LEFT JOIN experiments e ON e.id = r.experiment_id
                           WHERE r.user_id = ? ORDER BY r.updated_at DESC LIMIT 100');
    $stmt->execute([$user['id']]);
    $serverRuns = $stmt->fetchAll();
}
$areaNames = array_column(all_areas(), 'name', 'slug');

/** Lab address that reopens a saved run. */
function run_link(array $r): string
{
    $base = $r['mode'] === 'guided' ? 'lab.php?exp=' . urlencode((string) $r['experiment']) : 'lab.php?area=' . urlencode($r['area']) . '&mode=independent';
    return $base . '&run=' . (int) $r['id'];
}

page_header('My work', ['active' => 'mywork']);
?>
<main id="main">
  <section class="page-hero">
    <div class="container">
      <p class="eyebrow">My work</p>
      <h1><?= $user ? (isset($_GET['welcome']) ? 'Welcome, ' : 'Welcome back, ') . e($user['name']) . '.' : 'Your saved experiments' ?></h1>
      <p class="lead"><?= $user ? 'Experiments saved to your account, plus anything saved in this browser.' : 'You are using the lab as a guest. Work you save is kept in this browser only, so it will not appear on another computer or if you clear your browser data.' ?></p>
      <?php if (!$user): ?><div class="cluster"><a class="btn btn-primary" href="register.php">Create an account</a><a class="btn" href="login.php">Log in</a></div><?php endif; ?>
    </div>
  </section>

  <div class="container section">
    <?php if (isset($_GET['welcome'])): ?><div class="alert alert-info" role="status">Your account is ready. Anything you save in the lab now goes to your account.</div><?php endif; ?>
    <?php if ($user && !db_available()): ?><div class="alert alert-warn" role="status">The database is not available right now, so account work cannot be shown.</div><?php endif; ?>

    <?php if ($user): ?>
      <h2>Saved to your account</h2>
      <?php if (!$serverRuns): ?>
        <p class="empty-state">Nothing saved to your account yet. In the lab, press <strong>Save</strong> in the top bar.</p>
      <?php else: ?>
        <div class="work-grid" id="server-runs">
          <?php foreach ($serverRuns as $r): ?>
            <article class="work-item" data-area="<?= e($r['area']) ?>" data-run="<?= (int) $r['id'] ?>">
              <div>
                <h3><?= e($r['title']) ?></h3>
                <p><?= e($areaNames[$r['area']] ?? '') ?> · <?= $r['mode'] === 'guided' ? 'Guided experiment' : 'Independent lab' ?> · <?= (int) $r['reading_count'] ?> reading<?= (int) $r['reading_count'] === 1 ? '' : 's' ?> · saved <?= e(date('j M Y, H:i', strtotime($r['updated_at']))) ?></p>
              </div>
              <div class="exp-actions">
                <a class="btn btn-sm btn-primary" href="<?= e(run_link($r)) ?>">Open<span class="visually-hidden">: <?= e($r['title']) ?></span></a>
                <button class="btn btn-sm btn-danger" type="button" data-delete-run="<?= (int) $r['id'] ?>">Delete<span class="visually-hidden">: <?= e($r['title']) ?></span></button>
              </div>
            </article>
          <?php endforeach; ?>
        </div>
      <?php endif; ?>
      <hr>
    <?php endif; ?>

    <h2>Saved in this browser</h2>
    <div class="work-grid" id="local-runs"><p class="empty-state">Loading…</p></div>

    <h2 style="margin-top:var(--s7)">Continue where you left off</h2>
    <p class="muted">The lab also remembers your bench automatically, even if you did not press Save.</p>
    <div class="work-grid" id="autosaves"></div>
  </div>
</main>
<script>
window.VPL_AREAS = <?= json_encode($areaNames, JSON_HEX_TAG) ?>;
window.VPL_EXPERIMENTS = <?= json_encode(array_column(all_experiments(), 'title', 'slug'), JSON_HEX_TAG) ?>;
</script>
<?php page_footer(['scripts' => ['assets/js/core/my-work.js']]);
