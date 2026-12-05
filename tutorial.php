<?php
/**
 * Tutorial: a short walk-through of one experiment before starting the lab.
 */
require __DIR__ . '/includes/bootstrap.php';

$x = find_experiment(get_slug('slug'));
if (!$x) {
    not_found('That tutorial does not exist.');
}
$area = find_area($x['area']);
page_header($x['title'] . ' tutorial', ['active' => 'tutorials', 'description' => $x['summary'], 'back' => ['href' => 'tutorials.php', 'label' => 'Tutorials']]);
?>
<main id="main" data-area="<?= e($x['area']) ?>">
  <section class="exp-hero">
    <div class="container narrow">
      <nav class="breadcrumbs" aria-label="Breadcrumb">
        <ol><li><a href="index.php">Home</a></li><li><a href="area.php?slug=<?= e($area['slug']) ?>"><?= e($area['name']) ?></a></li><li><a href="tutorials.php">Tutorials</a></li><li><span aria-current="page"><?= e($x['title']) ?></span></li></ol>
      </nav>
      <p class="eyebrow area-label"><?= e($area['name']) ?> · Tutorial</p>
      <h1><?= e($x['full_title']) ?></h1>
      <p class="lead"><?= e($x['theory']) ?></p>
    </div>
  </section>

  <div class="container narrow section">
    <section class="doc-section" aria-labelledby="h-obj">
      <h2 id="h-obj">What you will learn</h2>
      <ul class="objectives"><?php foreach ($x['objectives'] as $o): ?><li><?= e($o) ?></li><?php endforeach; ?></ul>
    </section>

    <section class="doc-section" aria-labelledby="h-con">
      <h2 id="h-con">Key ideas</h2>
      <div class="concepts">
        <?php foreach ($x['concepts'] as $c): ?>
          <div class="concept"><h3><?= e($c['title']) ?></h3><p><?= e($c['body']) ?></p></div>
        <?php endforeach; ?>
      </div>
    </section>

    <section class="doc-section" aria-labelledby="h-app">
      <h2 id="h-app">Meet the apparatus</h2>
      <ul class="apparatus-grid">
        <?php foreach ($x['apparatus'] as $ap): ?>
          <li>
            <?php if (!empty($ap['icon'])): ?><span class="app-thumb"><?= apparatus_icon($ap['icon']) ?></span><?php else: ?><span class="app-bullet" aria-hidden="true"></span><?php endif; ?>
            <div><strong><?= e($ap['name']) ?></strong><span><?= e($ap['note']) ?></span></div>
          </li>
        <?php endforeach; ?>
      </ul>
    </section>

    <section class="doc-section" aria-labelledby="h-how">
      <h2 id="h-how">How the experiment works</h2>
      <ol class="procedure"><?php foreach ($x['procedure'] as $p): ?><li><span><?= e($p) ?></span></li><?php endforeach; ?></ol>
    </section>

    <section class="doc-section" aria-labelledby="h-exp">
      <h2 id="h-exp">What you should find</h2>
      <ul><?php foreach ($x['expected'] as $o): ?><li><?= e($o) ?></li><?php endforeach; ?></ul>
      <div class="formula-list">
        <?php foreach ($x['formulae'] as $f): ?>
          <div class="formula-card"><span class="formula" aria-label="<?= e($f['say']) ?>"><?= e($f['expr']) ?></span><p><?= e($f['meaning']) ?></p></div>
        <?php endforeach; ?>
      </div>
    </section>

    <div class="cta-band">
      <?php if ($x['lab_ready']): ?>
        <div><h2>Try it in the guided lab</h2><p>The bench is set up and the steps appear as you work.</p></div>
        <a class="btn btn-primary btn-lg" href="lab.php?exp=<?= e($x['slug']) ?>">Enter the guided lab</a>
      <?php else: ?>
        <div><h2>Guided lab in development</h2><p>Read the full experiment introduction while the bench is being built.</p></div>
        <a class="btn btn-lg" href="experiment.php?slug=<?= e($x['slug']) ?>">View the experiment</a>
      <?php endif; ?>
    </div>
  </div>
</main>
<?php page_footer();
