<?php
/**
 * Tutorials list: every experiment tutorial, grouped by area.
 */
require __DIR__ . '/includes/bootstrap.php';
page_header('Tutorials', ['active' => 'tutorials']);
?>
<main id="main">
  <section class="page-hero">
    <div class="container">
      <p class="eyebrow">Tutorials</p>
      <h1>Understand the practical before you start.</h1>
      <p class="lead">Five-minute guides to each experiment.</p>
    </div>
  </section>
  <div class="container section">
    <?php foreach (all_areas() as $a): ?>
      <section data-area="<?= e($a['slug']) ?>" aria-labelledby="t-<?= e($a['slug']) ?>" style="margin-bottom:var(--s7)">
        <div class="option-heading"><h2 id="t-<?= e($a['slug']) ?>"><?= e($a['name']) ?></h2><span class="option-tag"><?= e($a['symbol']) ?></span></div>
        <ul class="exp-list">
          <?php foreach (experiments_in_area($a['slug']) as $x): ?>
            <li class="exp-row">
              <div>
                <h3><a href="tutorial.php?slug=<?= e($x['slug']) ?>"><?= e($x['title']) ?></a></h3>
                <p><?= e($x['objectives'][0]) ?></p>
              </div>
              <div class="exp-actions"><a class="btn btn-sm" href="tutorial.php?slug=<?= e($x['slug']) ?>">Open tutorial<span class="visually-hidden">: <?= e($x['title']) ?></span></a></div>
            </li>
          <?php endforeach; ?>
        </ul>
      </section>
    <?php endforeach; ?>
  </div>
</main>
<?php page_footer();
