<?php
/**
 * Area page (e.g. Waves and Optics): lists the experiments in one subject area, each with Start lab, Introduction and Tutorial.
 */
require __DIR__ . '/includes/bootstrap.php';

$area = find_area(get_slug('slug'));
if (!$area) {
    not_found('That Physics area does not exist.');
}
$exps = experiments_in_area($area['slug']);

page_header($area['name'], ['active' => 'areas', 'description' => $area['intro'], 'back' => ['href' => 'index.php#areas', 'label' => 'Physics areas']]);
?>
<main id="main" data-area="<?= e($area['slug']) ?>">
  <section class="area-hero">
    <div class="container">
      <div>
      <nav class="breadcrumbs" aria-label="Breadcrumb">
        <ol><li><a href="index.php">Home</a></li><li><a href="index.php#areas">Physics areas</a></li><li><span aria-current="page"><?= e($area['name']) ?></span></li></ol>
      </nav>
      <span class="area-badge" aria-hidden="true"><?= e($area['symbol']) ?></span>
      <h1><?= e($area['name']) ?></h1>
      <p class="lead"><?= e($area['intro']) ?></p>
      </div>
      <div class="area-hero-media"><img src="<?= e($area['image']) ?>" alt="<?= e($area['image_alt']) ?>" width="400" height="300"></div>
    </div>
  </section>

  <div class="container section area-layout">
    <div>
      <div class="option-heading"><h2>Experiments</h2><span class="option-tag">Start the lab, read the introduction or take the 5-minute tutorial</span></div>
      <ul class="exp-list">
        <?php foreach ($exps as $x): ?>
          <li class="exp-row">
            <div>
              <h3><a href="experiment.php?slug=<?= e($x['slug']) ?>"><?= e($x['full_title']) ?></a></h3>
              <p><?= e($x['summary']) ?></p>
              <div class="cluster">
                <span class="chip"><?= e($x['level']) ?></span>
                <span class="chip"><?= e($x['difficulty']) ?></span>
                <span class="chip"><?= e($x['duration']) ?></span>
                <?php if ($x['lab_ready']): ?><span class="chip chip-ready"><span class="dot"></span>Lab ready</span>
                <?php else: ?><span class="chip chip-soon">Lab in development</span><?php endif; ?>
              </div>
            </div>
            <div class="exp-actions">
              <?php if ($x['lab_ready']): ?>
                <a class="btn btn-sm btn-primary" href="lab.php?exp=<?= e($x['slug']) ?>">Start lab<span class="visually-hidden">: <?= e($x['title']) ?></span></a>
              <?php endif; ?>
              <a class="btn btn-sm" href="experiment.php?slug=<?= e($x['slug']) ?>">Introduction<span class="visually-hidden">: <?= e($x['title']) ?></span></a>
              <a class="btn btn-sm" href="tutorial.php?slug=<?= e($x['slug']) ?>">Tutorial<span class="visually-hidden">: <?= e($x['title']) ?></span></a>
            </div>
          </li>
        <?php endforeach; ?>
      </ul>
    </div>

    <aside class="indie-panel" aria-labelledby="indie-title">
      <p class="eyebrow">Independent lab</p>
      <h2 id="indie-title">Your own <?= e($area['name']) ?> bench</h2>
      <p>No fixed steps. Take <?= e(strtolower($area['name'])) ?> apparatus from the cabinet, set it up your way and record what you find.</p>
      <ul aria-label="Apparatus in this lab">
        <?php foreach ($area['apparatus'] as $ap): ?><li><?= e($ap) ?></li><?php endforeach; ?>
      </ul>
      <?php if ($area['independent_ready']): ?>
        <a class="btn btn-primary" href="lab.php?area=<?= e($area['slug']) ?>&amp;mode=independent">Enter the <?= e($area['name']) ?> lab</a>
      <?php else: ?>
        <p><span class="chip chip-soon">In development</span></p>
        <p style="font-size:var(--text-sm);margin:0">This bench is being built in the next stage. The Waves and Optics lab is open now.</p>
      <?php endif; ?>
    </aside>
  </div>
</main>
<?php page_footer();
