<?php
/**
 * Laboratory workspace.
 *   lab.php?exp=laws-of-reflection             guided experiment
 *   lab.php?area=optics&mode=independent       independent lab for one Physics area
 *   ...&run=12  or  ...&local=abc               reopen saved work (server / this browser)
 */
require __DIR__ . '/includes/bootstrap.php';

$expSlug = get_slug('exp');
$areaSlug = get_slug('area');
$mode = ($_GET['mode'] ?? '') === 'independent' ? 'independent' : 'guided';

$experiment = null;
if ($expSlug !== '') {
    $experiment = find_experiment($expSlug);
    if (!$experiment) {
        not_found('That experiment does not exist.');
    }
    $areaSlug = $experiment['area'];
    $mode = 'guided';
}
$area = find_area($areaSlug);
if (!$area) {
    not_found('Choose an experiment or a Physics area to open the laboratory.');
}

// Only labs that have been built can be opened; others show an honest message.
$ready = $mode === 'guided' ? (bool) $experiment['lab_ready'] : (bool) $area['independent_ready'];
if (!$ready) {
    page_header('Laboratory in development');
    ?>
    <main id="main" class="container section narrow">
      <p class="eyebrow"><?= e($area['name']) ?></p>
      <h1>This laboratory is still being built</h1>
      <p class="lead">The <?= e($mode === 'guided' ? $experiment['title'] : $area['name'] . ' independent') ?> lab is part of the next build stage. Its introduction and tutorial are ready to read.</p>
      <div class="cluster">
        <?php if ($experiment): ?><a class="btn btn-primary" href="experiment.php?slug=<?= e($experiment['slug']) ?>">Read the introduction</a><?php endif; ?>
        <a class="btn" href="lab.php?exp=laws-of-reflection">Open the Laws of Reflection lab</a>
      </div>
    </main>
    <?php
    page_footer();
    exit;
}

$runId = isset($_GET['run']) && ctype_digit((string) $_GET['run']) ? (int) $_GET['run'] : null;
$localId = isset($_GET['local']) && preg_match('/^[a-z0-9]{6,40}$/', (string) $_GET['local']) ? (string) $_GET['local'] : null;

$user = current_user();
$config = [
    'mode'        => $mode,
    'area'        => $area['slug'],
    'areaName'    => $area['name'],
    'experiment'  => $experiment ? [
        'slug' => $experiment['slug'], 'title' => $experiment['title'], 'fullTitle' => $experiment['full_title'],
        'aim' => $experiment['aim'], 'theory' => $experiment['theory'], 'assumptions' => $experiment['assumptions'],
        'procedure' => $experiment['procedure'], 'formulae' => $experiment['formulae'],
    ] : null,
    'loggedIn'    => (bool) $user,
    'userName'    => $user['name'] ?? null,
    'dbAvailable' => db_available(),
    'runId'       => $runId,
    'localId'     => $localId,
];

$title = $experiment ? $experiment['title'] : $area['name'] . ' independent lab';
$backHref = 'area.php?slug=' . $area['slug'];
page_header($title, [
    'no_header' => true, 'body_class' => 'lab-body', 'styles' => ['assets/css/lab.css'],
    // Three.js is stored in the project (assets/vendor/three), so the 3D lab works offline on XAMPP.
    'importmap' => ['three' => './assets/vendor/three/three.module.min.js', 'three/addons/' => './assets/vendor/three/'],
]);
?>
<div class="lab" id="lab" data-area="<?= e($area['slug']) ?>">
  <nav class="skip-links-lab" aria-label="Skip links">
    <a href="#bench">Skip to the workbench</a>
    <?php if ($mode === 'guided'): ?><a href="#guide">Skip to the procedure</a><?php endif; ?>
    <a href="#hud">Skip to readings</a>
  </nav>

  <header class="lab-topbar">
    <a class="lab-back" href="<?= e($backHref) ?>" data-back aria-label="Back to <?= e($area['name']) ?>">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
      <span>Back</span>
    </a>
    <div class="lab-title">
      <span class="kicker"><?= $mode === 'guided' ? 'Guided experiment' : 'Independent lab' ?></span>
      <h1 id="lab-title"><?= e($title) ?></h1>
    </div>
    <div class="lab-top-actions">
      <span class="timer" id="timer" hidden aria-live="off"></span>
      <span class="save-status" id="save-status" aria-live="polite"></span>
      <?php if ($mode === 'guided'): ?>
      <button class="lbtn" type="button" id="btn-procedure" aria-pressed="true" aria-label="Procedure" title="Show or hide the procedure">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h11M9 12h11M9 18h11" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M4 6h1M4 12h1M4 18h1" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>
        <span class="hide-narrow">Procedure</span>
      </button>
      <?php endif; ?>
      <button class="lbtn" type="button" id="btn-focus" aria-pressed="false" aria-label="Clear view" title="Hide the procedure and readings to see the bench (H)">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>
        <span class="hide-narrow">Clear view</span>
      </button>
      <button class="lbtn" type="button" id="btn-save" aria-label="Save">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h11l3 3v13H5z M8 4v5h7V4 M8 20v-6h8v6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>
        <span class="hide-narrow">Save</span>
      </button>
      <div class="more-wrap">
        <button class="lbtn" type="button" id="btn-more" aria-expanded="false" aria-controls="more-menu" aria-label="More" title="More: about, timer, describe the setup, reset">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.9" fill="currentColor"/><circle cx="12" cy="12" r="1.9" fill="currentColor"/><circle cx="19" cy="12" r="1.9" fill="currentColor"/></svg>
          <span class="hide-narrow">More</span>
        </button>
        <div class="more-menu float-card" id="more-menu" hidden>
          <button class="more-item" type="button" id="btn-about">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 11v6M12 7.5v.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
            About this <?= $mode === 'guided' ? 'experiment' : 'lab' ?>
          </button>
          <button class="more-item" type="button" id="btn-describe">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
            Describe the setup in words
          </button>
          <button class="more-item" type="button" id="btn-timer">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13" r="8" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 9v4l2.5 2M9.5 2.5h5M19 6l1.5-1.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
            Practice timer
          </button>
          <button class="more-item more-danger" type="button" id="btn-reset">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v5h5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
            Reset the experiment
          </button>
        </div>
      </div>
    </div>
  </header>

  <main class="lab-stage" id="main">
    <div class="bench-wrap">
      <svg id="bench" tabindex="-1" role="application" aria-roledescription="workbench" aria-label="Workbench. Apparatus on the bench can be reached with the Tab key." aria-describedby="bench-help"></svg>
      <p id="bench-help" class="visually-hidden">Select apparatus with Tab. Move it with the arrow keys, hold Shift for larger steps. Turn it with the square bracket keys. Press Delete to return it to storage. Press Escape to deselect.</p>
    </div>

    <?php if ($mode === 'guided'): ?>
    <section class="float-card guide" id="guide" aria-labelledby="guide-title">
      <div class="guide-head">
        <h2 id="guide-title">Procedure</h2>
        <span class="guide-head-btns">
        <button class="lbtn lbtn-icon guide-grip" type="button" id="guide-move" aria-label="Move the procedure card" aria-describedby="guide-move-help" title="Drag to move. Double-click to put it back.">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </button>
        <span class="visually-hidden" id="guide-move-help">Use the arrow keys to move the card. Hold Shift with the arrow keys to make it bigger or smaller. Press Home to put it back.</span>
        <button class="lbtn lbtn-icon" type="button" id="guide-toggle" aria-expanded="true" aria-controls="guide-body" aria-label="Fold the procedure" title="Fold">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 15l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
        </button>
        <button class="lbtn lbtn-icon" type="button" id="guide-close" aria-label="Close the procedure (the Procedure button brings it back)" title="Close">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
        </button>
        </span>
      </div>
      <div class="guide-body" id="guide-body"></div>
    </section>
    <?php endif; ?>

    <p class="tool-banner" id="tool-banner" hidden></p>

    <section class="float-card hud" id="hud" aria-label="Readings" tabindex="-1"></section>

    <?php if ($area['slug'] === 'optics'): ?>
    <section class="float-card sight" id="sight" aria-labelledby="sight-title" hidden>
      <div class="sight-head">
        <h2 id="sight-title">Eye level: looking through the glass</h2>
        <button class="lbtn lbtn-icon" type="button" data-sight="close" aria-label="Stand up and close this view"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>
      </div>
      <canvas id="sight-canvas" tabindex="0" role="img" aria-label="Eye-level view through the glass"></canvas>
      <p class="sight-status" id="sight-status" aria-live="polite"></p>
      <div class="sight-controls" id="sight-controls"></div>
    </section>
    <?php endif; ?>

    <section class="float-card inspector" id="inspector" aria-label="Selected apparatus controls" tabindex="-1" hidden></section>

    <div class="float-card tools" id="tools" role="toolbar" aria-label="Drawing tools" aria-orientation="vertical">
      <button class="lbtn lbtn-icon" type="button" data-tool="move" aria-pressed="true" title="Move apparatus" aria-label="Move apparatus"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11m0-1.5a1.5 1.5 0 0 1 3 0V11m0-.5a1.5 1.5 0 0 1 3 0V12m0-.5a1.5 1.5 0 0 1 3 0V16a6 6 0 0 1-6 6h-1.5c-2 0-3.3-.8-4.4-2.2L4.3 15.6a1.6 1.6 0 0 1 2.4-2.1L8 15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
      <button class="lbtn lbtn-icon" type="button" data-tool="pencil" aria-pressed="false" title="Pencil: draw freehand on the paper (P)" aria-label="Pencil"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1.2-4.6L15.8 4.8a2 2 0 0 1 2.8 0l.6.6a2 2 0 0 1 0 2.8L8.6 18.8z M14.5 6.1l3.4 3.4 M4 20l4.6-1.2" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg></button>
      <button class="lbtn lbtn-icon" type="button" data-tool="line" aria-pressed="false" title="Straight line: drag along the paper, like drawing against a ruler (L)" aria-label="Straight line"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19L19 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="5" cy="19" r="2" fill="currentColor"/><circle cx="19" cy="5" r="2" fill="currentColor"/></svg></button>
      <button class="lbtn lbtn-icon" type="button" data-tool="cross" aria-pressed="false" title="Pencil cross: tap to mark a point on the ray" aria-label="Pencil cross"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>
      <button class="lbtn lbtn-icon" type="button" data-tool="eraser" aria-pressed="false" title="Eraser: rub out your own pencil marks (E)" aria-label="Eraser"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 19.5L3.8 14.8a1.8 1.8 0 0 1 0-2.6l8.4-8.4a1.8 1.8 0 0 1 2.6 0l5.4 5.4a1.8 1.8 0 0 1 0 2.6l-8.2 8.2z M9 9l7 7 M8.5 19.5H20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"/></svg></button>
      <?php if ($area['slug'] === 'optics' && (!$experiment || $experiment['slug'] !== 'laws-of-reflection')): ?>
      <button class="lbtn lbtn-icon" type="button" data-tool="pin" aria-pressed="false" title="Optical pin: tap the paper to stick a pin in (I)" aria-label="Optical pin"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="6" r="3.2" fill="#c8231b"/><path d="M12 9.2V21" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button>
      <button class="lbtn lbtn-icon" type="button" id="btn-sight" title="Look through the glass at eye level (G)" aria-label="Look through the glass at eye level"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="11" y="4" width="10" height="16" rx="1.2" fill="rgba(120,190,180,.35)" stroke="currentColor" stroke-width="1.6"/><path d="M2 12s1.6-3 4.5-3S11 12 11 12s-1.6 3-4.5 3S2 12 2 12z" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="6.5" cy="12" r="1.4" fill="currentColor"/></svg></button>
      <?php endif; ?>
      <span class="tools-sep" aria-hidden="true"></span>
      <button class="lbtn lbtn-icon" type="button" id="tool-undo-all" title="Undo (Ctrl+Z): moves, turns, marks and readings" aria-label="Undo"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
      <button class="lbtn lbtn-icon" type="button" id="tool-redo" title="Redo (Ctrl+Y)" aria-label="Redo"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
    </div>

    <div class="float-card camera" role="group" aria-label="View">
      <button class="lbtn view-mode" type="button" id="view-mode" aria-pressed="true" title="3D view. Press to switch to the flat top view (V)"><span>3D</span><span class="visually-hidden"> view, switch to the flat top view</span></button>
      <button class="lbtn lbtn-icon" type="button" id="view-slide" aria-pressed="false" title="Drag to slide the view instead of turning it (arrow keys also slide it)" aria-label="Slide the view"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
      <button class="lbtn lbtn-icon" type="button" id="view-top" title="Look straight down on the paper" aria-label="Look straight down on the paper"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v6M9 6l3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 14l8-3 8 3-8 3z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M4 14v3l8 3 8-3v-3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg></button>
      <button class="lbtn lbtn-icon" type="button" id="zoom-in" aria-label="Zoom in" title="Zoom in"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>
      <div class="zoom-level" id="zoom-level" aria-live="polite">100%</div>
      <button class="lbtn lbtn-icon" type="button" id="zoom-out" aria-label="Zoom out" title="Zoom out"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>
      <button class="lbtn lbtn-icon" type="button" id="zoom-fit" aria-label="Recentre the view" title="Recentre the view"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/></svg></button>
    </div>

    <!-- Storage cabinet -->
    <aside class="storage" id="storage" aria-labelledby="storage-title" tabindex="-1">
      <div class="panel-head">
        <div><h2 id="storage-title">Apparatus cabinet</h2></div>
        <button class="lbtn lbtn-icon" type="button" data-close="storage" aria-label="Close cabinet"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>
      </div>
      <div class="storage-search">
        <label class="visually-hidden" for="storage-q">Search apparatus</label>
        <input type="search" id="storage-q" placeholder="Search apparatus, e.g. mirror" autocomplete="off">
      </div>
      <div class="cat-chips" id="storage-cats" role="group" aria-label="Filter by category"></div>
      <p class="visually-hidden" id="storage-count" aria-live="polite"></p>
      <div class="shelf" id="shelf"></div>
    </aside>

    <!-- Side panel: one section visible at a time -->
    <aside class="side-panel" id="side-panel" aria-label="Lab tools" tabindex="-1">
      <section id="panel-notebook" aria-labelledby="nb-title" hidden>
        <div class="panel-head">
          <div><h2 id="nb-title">Notebook</h2><p id="nb-saved">Saved automatically</p></div>
          <button class="lbtn lbtn-icon" type="button" data-close="panel" aria-label="Close notebook"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>
        </div>
        <div class="panel-body">
          <div class="panel-tools">
            <button class="lbtn" type="button" id="nb-insert-reading">Insert current reading</button>
            <button class="lbtn" type="button" id="nb-insert-results">Insert results</button>
            <button class="lbtn" type="button" id="nb-insert-heading">Add observation</button>
          </div>
          <label class="visually-hidden" for="notebook">Laboratory notebook</label>
          <textarea id="notebook" class="notebook-paper" spellcheck="true" placeholder="Write your observations, readings and conclusion here."></textarea>
        </div>
      </section>

      <section id="panel-results" aria-labelledby="res-title" hidden>
        <div class="panel-head">
          <div><h2 id="res-title">Results</h2></div>
          <button class="lbtn lbtn-icon" type="button" data-close="panel" aria-label="Close results"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>
        </div>
        <div class="panel-body" id="results-body"></div>
      </section>

      <section id="panel-nova" aria-labelledby="nova-title" hidden>
        <div class="panel-head" style="padding-bottom:0">
          <span></span>
          <button class="lbtn lbtn-icon" type="button" data-close="panel" aria-label="Close Nova"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>
        </div>
        <div id="nova-root" style="display:flex;flex-direction:column;flex:1;min-height:0"></div>
      </section>

      <section id="panel-settings" aria-labelledby="set-title" hidden>
        <div class="panel-head">
          <div><h2 id="set-title">Lab settings</h2></div>
          <button class="lbtn lbtn-icon" type="button" data-close="panel" aria-label="Close settings"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>
        </div>
        <div class="panel-body" id="settings-body"></div>
      </section>
    </aside>

    <nav class="dock" aria-label="Lab tools">
      <button class="lbtn" type="button" id="dock-storage" aria-controls="storage" aria-expanded="false">
        <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3 12h18M10 8h4M10 16h4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
        Apparatus
      </button>
      <button class="lbtn" type="button" data-panel="notebook" aria-controls="side-panel" aria-expanded="false">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h11a2 2 0 0 1 2 2v16H8a2 2 0 0 1-2-2z" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M9 8h7M9 12h7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
        Notebook
      </button>
      <button class="lbtn record-btn" type="button" id="btn-record">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 8v8M8 12h8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
        Record
      </button>
      <button class="lbtn" type="button" data-panel="results" aria-controls="side-panel" aria-expanded="false">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V4M4 20h16" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="9" cy="14" r="1.6" fill="currentColor"/><circle cx="13" cy="10" r="1.6" fill="currentColor"/><circle cx="17" cy="7" r="1.6" fill="currentColor"/></svg>
        Results <span class="badge" id="results-badge" hidden>0</span>
      </button>
      <span class="dock-sep" aria-hidden="true"></span>
      <button class="lbtn" type="button" data-panel="nova" aria-controls="side-panel" aria-expanded="false">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="9" r="4" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M5 20c1-4 4-6 7-6s6 2 7 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
        Ask Nova
      </button>
      <button class="lbtn" type="button" data-panel="settings" aria-controls="side-panel" aria-expanded="false">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
        Settings
      </button>
    </nav>

    <div class="toast-zone" id="toasts" aria-live="polite"></div>
  </main>

  <!-- Screen reader announcements -->
  <div class="visually-hidden" id="sr-polite" aria-live="polite" aria-atomic="true"></div>
  <div class="visually-hidden" id="sr-assertive" aria-live="assertive" aria-atomic="true"></div>

  <dialog class="lab-dialog" id="dlg-describe" aria-labelledby="dlg-describe-title">
    <div class="dlg-body"><h2 id="dlg-describe-title">Current setup</h2><div id="describe-text"></div></div>
    <div class="dlg-foot"><button class="lbtn lbtn-primary" type="button" data-dialog-close>Close</button></div>
  </dialog>

  <dialog class="lab-dialog" id="dlg-save" aria-labelledby="dlg-save-title">
    <form method="dialog" id="save-form">
      <div class="dlg-body">
        <h2 id="dlg-save-title">Save to My work</h2>
        <p id="save-where"></p>
        <fieldset class="save-choice" id="save-choice" hidden>
          <legend>This experiment was saved before</legend>
          <label><input type="radio" name="save-how" value="update" checked> <span id="save-update-label">Update the saved copy</span></label>
          <label><input type="radio" name="save-how" value="new"> Save as a new copy</label>
        </fieldset>
        <div class="field"><label for="save-title">Name</label><input id="save-title" type="text" maxlength="120" required></div>
        <p class="form-error" id="save-error" role="alert"></p>
      </div>
      <div class="dlg-foot">
        <button class="lbtn" type="button" data-dialog-close>Cancel</button>
        <button class="lbtn lbtn-primary" type="submit" value="save">Save</button>
      </div>
    </form>
  </dialog>

  <dialog class="lab-dialog" id="dlg-about" aria-labelledby="dlg-about-title">
    <div class="dlg-body about">
      <p class="kicker"><?= $mode === 'guided' ? 'Guided experiment' : 'Independent lab' ?> · <?= e($area['name']) ?></p>
      <h2 id="dlg-about-title"><?= e($experiment ? $experiment['full_title'] : $title) ?></h2>
      <?php if ($experiment): ?>
        <h3>Aim</h3>
        <p><?= e($experiment['aim']) ?></p>
        <h3>What is on the bench</h3>
        <p><?= e($experiment['bench'] ?? 'A drawing board with paper, and the apparatus for this experiment.') ?></p>
        <h3>How to do it</h3>
        <ol>
          <?php foreach (($experiment['how'] ?? ['Follow the procedure card on the left. It ticks each step when you have done it.']) as $h): ?>
          <li><?= e($h) ?></li>
          <?php endforeach; ?>
        </ol>
      <?php else: ?>
        <h3>What you can do</h3>
        <p>This is an open bench for <?= e($area['name']) ?>. There are no fixed steps: take apparatus from the cabinet, set it up your way and record what you find.</p>
        <ol>
          <li>Open <strong>Apparatus</strong> and add what you need.</li>
          <li>Drag apparatus to move it, or select it and use its controls.</li>
          <li>Use the pencil, line and cross tools on the left to mark the paper.</li>
        </ol>
      <?php endif; ?>
      <p class="about-tip">Drag empty space to turn the view, scroll to zoom, and press <strong>Clear view</strong> to hide the cards. Undo with Ctrl+Z.</p>
    </div>
    <div class="dlg-foot"><button class="lbtn lbtn-primary" type="button" data-dialog-close>Start</button></div>
  </dialog>

  <dialog class="lab-dialog" id="dlg-confirm" aria-labelledby="dlg-confirm-title">
    <div class="dlg-body"><h2 id="dlg-confirm-title">Reset the experiment?</h2><p id="dlg-confirm-text">The bench returns to its starting setup. Your notebook is kept. You can undo straight after.</p></div>
    <div class="dlg-foot">
      <button class="lbtn" type="button" data-dialog-close>Cancel</button>
      <button class="lbtn lbtn-danger" type="button" id="confirm-ok">Reset</button>
    </div>
  </dialog>
</div>

<script type="application/json" id="lab-config"><?= json_encode($config, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE) ?></script>
<script src="assets/vendor/chart.umd.min.js"></script>
<?php page_footer(['no_footer' => true, 'modules' => ['assets/js/lab/app.js']]);
