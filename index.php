<?php
/**
 * Home page: the welcome banner with a live reflection demo, the subject areas and how the lab works.
 */
require __DIR__ . '/includes/bootstrap.php';

$areas = all_areas();
$experiments = all_experiments();
$readyLab = 'laws-of-reflection';

page_header(APP_NAME, ['active' => 'home', 'body_class' => 'page-home']);
?>
<main id="main">

  <!-- Hero -->
  <section class="hero" aria-labelledby="hero-title">
    <div class="container hero-inner">
      <div class="hero-copy">
        <p class="eyebrow hero-eyebrow"><span class="dot"></span> For SHS 1–3 Physics students in Ghana</p>
        <h1 id="hero-title">A real practical bench, wherever you study.</h1>
        <p class="lead">Set up real apparatus, take readings and practise your WASSCE practicals.</p>
        <div class="cluster hero-actions">
          <a class="btn btn-primary btn-lg" href="experiments.php?ready=1">
            Choose a lab to start
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </a>
          <a class="btn btn-lg" href="lab.php?exp=<?= e($readyLab) ?>">Try Laws of Reflection</a>
        </div>
        <p class="hero-note">No account needed. Guest work is saved in this browser.</p>
      </div>

      <!-- Real apparatus, photographed in a school laboratory -->
      <figure class="hero-photos" aria-label="Real school laboratory apparatus">
        <div class="hero-photo hero-photo-main">
          <img src="assets/img/areas/optics-reflection.jpg" width="800" height="537" alt="A ray of light from a ray box reflecting off a plane mirror placed on a protractor disc." fetchpriority="high">
          <span class="hero-photo-tag">Laws of reflection</span>
        </div>
        <div class="hero-photo">
          <img src="assets/img/areas/mechanics-hookes-law.jpg" width="1536" height="1024" alt="A spring hanging from a retort stand with slotted masses beside a metre rule." loading="lazy">
          <span class="hero-photo-tag">Hooke's law</span>
        </div>
        <div class="hero-photo">
          <img src="assets/img/areas/heat-beaker-thermometer.jpg" width="800" height="800" alt="A beaker of water with a thermometer, heated on a hot plate." loading="lazy">
          <span class="hero-photo-tag">Heating rates</span>
        </div>
      </figure>
    </div>
  </section>

  <!-- Three ways to learn -->
  <section class="section" aria-labelledby="modes-title">
    <div class="container">
      <p class="eyebrow">Three ways to learn</p>
      <h2 id="modes-title">Learn it, practise it, then explore it.</h2>
      <div class="modes">
        <a class="mode-card" href="tutorials.php">
          <span class="mode-icon" aria-hidden="true">
            <svg viewBox="0 0 32 32"><path d="M6 6.5c3-1.3 6.5-1.3 10 .8 3.5-2.1 7-2.1 10-.8v18c-3-1.3-6.5-1.3-10 .8-3.5-2.1-7-2.1-10-.8z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M16 7.3v18" stroke="currentColor" stroke-width="1.8"/></svg>
          </span>
          <span class="mode-step">1</span>
          <h3>Tutorials</h3>
          <p>Short guides to the idea behind each practical, the apparatus and the procedure.</p>
          <span class="mode-link">Open tutorials</span>
        </a>
        <a class="mode-card" href="experiments.php">
          <span class="mode-icon" aria-hidden="true">
            <svg viewBox="0 0 32 32"><path d="M12 4h8M13 4v8L6.5 24.5A2.5 2.5 0 0 0 8.7 28h14.6a2.5 2.5 0 0 0 2.2-3.5L19 12V4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M9.5 20h13" stroke="currentColor" stroke-width="1.8"/></svg>
          </span>
          <span class="mode-step">2</span>
          <h3>Guided experiments</h3>
          <p>Follow the WASSCE procedure step by step on a set-up bench, take readings and plot your graph.</p>
          <span class="mode-link">Choose an experiment</span>
        </a>
        <a class="mode-card" href="independent.php">
          <span class="mode-icon" aria-hidden="true">
            <svg viewBox="0 0 32 32"><rect x="4" y="18" width="24" height="5" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8 23v5M24 23v5M10 18v-7h5v7M19 18V8h4v10" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>
          </span>
          <span class="mode-step">3</span>
          <h3>Independent lab</h3>
          <p>Your own bench with a full cabinet of apparatus. Try your own set-ups with no fixed steps.</p>
          <span class="mode-link">Open your bench</span>
        </a>
      </div>
    </div>
  </section>

  <!-- Areas -->
  <section class="section areas-section" id="areas" aria-labelledby="areas-title">
    <div class="container">
      <div class="section-head">
        <div>
          <p class="eyebrow">Four Physics areas</p>
          <h2 id="areas-title">Choose where to start.</h2>
        </div>
      </div>
      <div class="area-grid">
        <?php foreach ($areas as $area):
            $inArea = experiments_in_area($area['slug']);
            $count = count($inArea);
            $readyCount = count(array_filter($inArea, fn ($x) => $x['lab_ready'])); ?>
          <a class="area-card" data-area="<?= e($area['slug']) ?>" href="area.php?slug=<?= e($area['slug']) ?>">
            <div class="area-media">
              <img src="<?= e($area['image']) ?>" alt="" loading="lazy" width="800" height="600">
              <span class="area-symbol" aria-hidden="true"><?= e($area['symbol']) ?></span>
            </div>
            <div class="area-body">
              <h3><?= e($area['name']) ?></h3>
              <p><?= e($area['tagline']) ?></p>
              <span class="area-meta"><?= $count ?> experiment<?= $count === 1 ? '' : 's' ?>
                <?php if ($readyCount): ?><span class="chip chip-ready"><span class="dot"></span><?= $readyCount ?> lab<?= $readyCount === 1 ? '' : 's' ?> ready</span>
                <?php else: ?><span class="chip chip-soon">Labs coming soon</span><?php endif; ?></span>
            </div>
          </a>
        <?php endforeach; ?>
      </div>
    </div>
  </section>

  <!-- How a practical works -->
  <section class="section workflow-section" aria-labelledby="flow-title">
    <div class="container">
      <p class="eyebrow">Inside the laboratory</p>
      <h2 id="flow-title">Everything a practical needs, on one bench.</h2>
      <ol class="workflow">
        <li><strong>Set up</strong><span>Take apparatus from the storage cabinet and place it on the bench. Drag it, or use the keyboard.</span></li>
        <li><strong>Observe</strong><span>Change one variable at a time. Rays, readings and instruments respond using real physics models.</span></li>
        <li><strong>Measure</strong><span>Read instruments yourself or let the lab show the value. Record each reading in your results table.</span></li>
        <li><strong>Conclude</strong><span>Plot your graph, write in your notebook and ask Nova, the lab assistant, when you are stuck.</span></li>
      </ol>
    </div>
  </section>

  <!-- Saved work -->
  <section class="section-tight" aria-labelledby="save-title">
    <div class="container">
      <div class="save-band card">
        <div>
          <h2 id="save-title">Your work stays with you.</h2>
          <p class="muted">As a guest, your bench, readings and notebook are saved in this browser only. Create a free account to keep your saved experiments on any computer.</p>
        </div>
        <div class="cluster">
          <a class="btn" href="my-work.php">Open my work</a>
          <?php if (!is_logged_in()): ?><a class="btn btn-primary" href="register.php">Create an account</a><?php endif; ?>
        </div>
      </div>
    </div>
  </section>
</main>
<?php page_footer();
