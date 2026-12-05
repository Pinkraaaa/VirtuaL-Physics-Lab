# Virtual Physics Lab

An interactive virtual laboratory for SHS Physics students in Ghana. It is built with PHP 8, MySQL,
HTML, CSS and JavaScript, with Chart.js for graphs. It runs on XAMPP.

## What works in this build (Stages 1 to 3)

| Area | Status |
|---|---|
| Homepage, four area pages, experiment catalogue, 8 experiment introductions, 8 tutorials | Done |
| **Laws of Reflection guided lab** | Done: bench, cabinet, ray box, laser, mirrors, protractor, ruler, pins, live rays, angles, 6-step procedure, notebook, results table, graph, CSV export, Nova, settings, timed practice |
| **Waves and Optics independent lab** | Done: same bench, all optics apparatus, multiple mirrors, glass block and triangular prism, Snell's law and total internal reflection |
| **Refraction through a glass block (WASSCE pin method)** | Done: trace the block, draw the normal and incident ray, stick P1 and P2, put the block back, look through it at eye level to line up P3 and P4, draw the rays, measure i and r, graph sin i against sin r |
| **Deviation by a triangular prism (WASSCE pin method)** | Done: same pin method through a 60° prism, measure i and the deviation D, smooth D against i curve, minimum deviation and n |
| **WASSCE past questions** | Real WAEC practical questions (shortened, with links to the WAEC e-Learning pages and the Chief Examiner's comments) on the reflection, glass block and prism experiment pages |
| Accounts (register, log in, log out), saving runs, My work page | Done |
| Mechanics, Heat and Electricity labs; apparent depth guided lab | Stage 4. Their pages are complete and their lab buttons say "in development" |

## Run it with XAMPP

1. Copy the `physics-lab` folder into `C:\xampp\htdocs\` (Windows) or `/Applications/XAMPP/htdocs/` (Mac).
2. Start **Apache** and **MySQL** in the XAMPP Control Panel.
3. Open <http://localhost/physics-lab/>. On the first visit the site creates the `physics_lab` database
   and its 5 tables by itself (from `database/schema.sql`), so accounts work straight away. Importing
   `schema.sql` in phpMyAdmin still works too, if you prefer.

If "Create account" shows a message about MySQL, it says what to do: usually press **Start** next to
MySQL in the XAMPP Control Panel, or add your MySQL password (below).

The database settings in `includes/config.php` match a fresh XAMPP install (user `root`, no password).
If your MySQL has a password, create `includes/config.local.php` containing:

```php
<?php
define('DB_PASS', 'your-password');
```

The site still works without the database: guests can use every lab, and their work is saved in the browser.
Only accounts need MySQL.

## Project structure

```
index.php, area.php, experiments.php, experiment.php, tutorials.php, tutorial.php,
independent.php, lab.php, my-work.php, login.php, register.php, logout.php   pages
includes/      config, PDO database, sessions/auth/CSRF, layout, helpers, icons
api/runs.php   JSON API for saving, listing, opening and deleting saved runs
data/          areas.json and experiments.json: all page content, in one place
database/      schema.sql
assets/css/    tokens.css (design system), base.css, site.css, lab.css
assets/js/sims/        physics only, no drawing: vec.js, optics.js (ray tracer), reflection.js
assets/js/apparatus/   apparatus definitions and drawings (optics.js)
assets/js/lab/         workspace: app.js (controller), bench.js (SVG bench and camera),
                       panels.js (cabinet, controls, readings, procedure), records.js (notebook,
                       results, graph, save), nova.js, settings.js, experiments/*.js
tests/science.test.mjs unit tests of the physics against the worked values
docs/          PLAN.md (Stage 1 plan), SCIENCE.md (models and assumptions)
```

## Tests

With Node.js installed: `node tests/science.test.mjs` (16 tests: reflection, the 2α rule, the absorbing back
of the mirror, Snell's law worked values, the critical angle, rounding, validation, line of best fit, the pin
method through a glass block giving r = asin(sin i / 1.5), and a 60° prism's minimum deviation of 37.2°).

## Using the lab

- **Mouse or touch:** drag apparatus to move it; drag the round handle above a selected item to turn it;
  scroll or pinch to zoom; drag empty bench to pan; use the recentre button to reset the view.
- **Keyboard:** Tab to an item, arrow keys move it (Shift for 1 cm steps), `[` and `]` turn it, Delete
  returns it to the cabinet, Enter jumps to its controls, Escape deselects and closes drawers.
  Bench shortcuts (can be turned off): R records, A opens the cabinet, + and − zoom, 0 recentres.
- **Describe setup** gives a text description of the bench for screen reader users.
- **Readings come from the protractor.** The angle of reflection shows as "?" until you centre the protractor
  on O and press *Read protractor* (or M). Settings can turn automatic angles back on.
- **Undo and redo** (Ctrl+Z, Ctrl+Y) cover moves, turns, pencil marks and readings. Deleting a reading asks first.
- **Clear view** (H) hides the procedure and readings. The procedure card can be folded or closed, and the
  Procedure button brings it back. *About* explains the experiment and opens on the first visit.
- **View:** drag to turn, right-drag or the Slide button to slide the view, arrow keys slide it when nothing
  is selected. Selected apparatus also has move and turn buttons, for students who cannot drag.
- **Ruler:** a pencil or line started near the ruler's edge rules a straight line along it; you cannot draw
  under the ruler.
- **Pin method (glass block and prism):** the pin tool (I) sticks optical pins (P1, P2, ...) into the paper.
  Select the block or prism to draw round it, lift it off, or put it back on its outline. You cannot draw under
  the glass. The eye button (G) brings your eye down to the paper: move your head (arrow keys, Shift for bigger
  steps, or drag) until the images of P1 and P2 line up, then stick P3 and P4 so they hide the images. Pins
  behind the glass look "broken": the bottom (seen through the glass) is shifted from the top (seen over it),
  as on a real bench. Settings can turn the lining-up hints off for exam practice. Lines started at a pin or
  at N lock through the next pin; the protractor reads from your own lines, so careless lines give wrong
  readings. Every step has a "Show me" button that does it for you.

### Changes from the heuristic reviews (Afia, Filby, Mavis)

Hideable procedure and Clear view, full undo/redo, delete confirmation, protractor-first readings, a short
explanation of each action, apparatus name tags (can be turned off), an About note, sliding the view,
nudge/turn buttons, ruler-edge drawing, wider controls panel and Nova box, a timer button, working
experiment filters, a simpler Back bar, a Tutorial button, darker text for contrast, more card spacing and
shorter page text. Afia preferred the first draft's colours and both found the plain white too plain, so the default theme is now "Lab green" (the first draft's warm paper and green, without its glow). A theme menu in the header (and in lab Settings) offers Lab green, Classic blue (the second version's white and blue), Dark, or Match my device.

### Changes from the accessibility and UX audits (December 2026)

- **Lighthouse / lhci:** the lab page now has a real `<main id="main">`, so "Skip to main content" works, and the
  3D/2D button's visible text matches its accessible name. Every page now scores 100.
- **Manual checks:** axe-core finds 0 violations on all 15 pages at phone (390 px) and desktop (1280 px) width.
  A keyboard walk found no traps, a logical tab order and a visible focus on every control (apparatus show
  focus with their dashed selection box).
- **Finding a lab:** the home page button goes to the labs that are ready; the catalogue lists ready labs
  first, with a "Ready to run" filter and a Start lab button; area pages show one list with Start lab,
  Introduction and Tutorial. Back links always go where they say.
- **In the lab:** a simpler top bar (Procedure, Clear view, Save, More), a banner saying which tool is on
  (Esc returns to moving apparatus), the procedure starts at the first unfinished step and never covers the
  tools, the protractor button says what to do next (Get, Place, Read), Record no longer jumps to Results,
  the About note does not open again after the introduction, Nova keeps the conversation and offers topic
  buttons, the theme choice matches the website menu, and the protractor mark is set as an angle plus a side.
- **Fixed bugs B1 to B10:** graph tooltips, the Enter by hand button, prism hand entry stores D, theme
  choices, Nova style switching, dark-mode contrast and more.
- **Saving:** saving again offers "Update" or "Save as a new copy"; a guest who creates an account comes
  straight back to the lab; My work can copy all browser saves to the account in one go and clear old
  autosaves; delete confirmations use a styled dialog.
- **Log in and register:** Show/Hide password buttons, checks before sending (so typed passwords are not
  lost), and a note about forgotten passwords.

### Changes from pinkra's review (4 December 2026)

- Accounts: the database is created automatically on first use; clear messages if MySQL is off or the password is wrong. The prism lab was missing from the database's experiment list, so its work could not be saved to an account; fixed (experiments are now synced from `data/experiments.json`).
- Introduction pages: apparatus cards show the picture across the top so text uses the full width, and "On this page" highlights the section you are reading.
- Clear view now shows the bench alone; pressing Procedure in Clear view shows just the procedure card.
- The procedure card can be dragged by its heading (or the move button with the arrow keys), resized from its corner (or Shift + arrows), and put back with a double-click or Home. On short screens it moves beside the tools instead of under them.
- Nova: suggested questions fold away after the first question, so answers have room.

### Code comments

Every code file starts with a plain-English note saying what it does, and every function has a short
comment above it explaining its job (for example `/** Reads the angles from the protractor, the way a
student reads a real one. */`). Start with `assets/js/lab/app.js` (the Lab class that runs the bench) and
`includes/` (shared PHP).

## Security notes

Passwords are hashed with `password_hash()`. Every query uses PDO prepared statements. Sessions are
regenerated on log in and use HttpOnly SameSite cookies. Every request that changes data needs a CSRF token,
and logging out works by POST only. Database credentials stay in PHP and are never sent to the browser.

## Known limitations

- Nova uses prepared answers plus the live bench state. It is not connected to an AI service, and it says so.
- The eye-level view is a simplified drawing (pins, glass and the images), not a photo-real render.
- No Figma link was provided. Pages are clean and white with the Lexend font and real laboratory photos.
- The optics labs are a 3D scene (Three.js r170, stored in `assets/vendor/three`, so no internet is needed). The apparatus are realistic 3D models built to their real sizes (`assets/js/apparatus/optics3d.js`). Students can turn, tilt, zoom and slide the view, drag and rotate apparatus, switch to a flat top view (button "3D"/"2D" or key V), and draw on the paper with a pencil, straight-line, cross and eraser tool.
- `tools/render-apparatus.html` renders the apparatus pictures used on tutorial pages (`assets/img/apparatus/`).
- Every page has a Back button.
