<?php
/**
 * Saved experiments API (JSON).
 *   GET  api/runs.php            list the signed-in student's saved runs
 *   GET  api/runs.php?id=12      one saved run with its setup, readings and notebook
 *   POST {action:"save", ...}    save a run (setup, readings, notebook, results)
 *   POST {action:"delete", id}   delete a run
 * All queries use prepared statements; users can only reach their own runs.
 */
declare(strict_types=1);

require_once __DIR__ . '/../includes/api.php';

$method = $_SERVER['REQUEST_METHOD'];
$user = require_api_user($method !== 'GET');
$pdo = db();
$uid = (int) $user['id'];

if ($method === 'GET') {
    if (isset($_GET['id'])) {
        $id = filter_var($_GET['id'], FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
        if (!$id) {
            json_error('Invalid id.');
        }
        $stmt = $pdo->prepare('SELECT r.id, r.title, r.mode, r.area, r.setup_json, r.results_json, r.updated_at, e.slug AS experiment
                               FROM saved_runs r LEFT JOIN experiments e ON e.id = r.experiment_id
                               WHERE r.id = ? AND r.user_id = ?');
        $stmt->execute([$id, $uid]);
        $run = $stmt->fetch();
        if (!$run) {
            json_error('Saved experiment not found.', 404);
        }
        $state = json_decode($run['setup_json'], true) ?: [];
        $rs = $pdo->prepare('SELECT values_json FROM readings WHERE run_id = ? ORDER BY row_no');
        $rs->execute([$id]);
        $state['readings'] = array_map(fn ($r) => json_decode($r['values_json'], true), $rs->fetchAll());
        $nb = $pdo->prepare('SELECT body FROM notebook_entries WHERE run_id = ? AND user_id = ? ORDER BY id DESC LIMIT 1');
        $nb->execute([$id, $uid]);
        $state['notebook'] = (string) ($nb->fetchColumn() ?: '');
        json_out(['ok' => true, 'run' => [
            'id' => (int) $run['id'], 'title' => $run['title'], 'mode' => $run['mode'], 'area' => $run['area'],
            'experiment' => $run['experiment'], 'updated_at' => $run['updated_at'],
            'results' => json_decode((string) $run['results_json'], true), 'state' => $state,
        ]]);
    }
    $stmt = $pdo->prepare('SELECT r.id, r.title, r.mode, r.area, r.updated_at, e.slug AS experiment,
                                  (SELECT COUNT(*) FROM readings x WHERE x.run_id = r.id) AS reading_count
                           FROM saved_runs r LEFT JOIN experiments e ON e.id = r.experiment_id
                           WHERE r.user_id = ? ORDER BY r.updated_at DESC LIMIT 100');
    $stmt->execute([$uid]);
    json_out(['ok' => true, 'runs' => $stmt->fetchAll()]);
}

if ($method !== 'POST') {
    json_error('Method not allowed.', 405);
}

$in = json_body();
$action = $in['action'] ?? '';

if ($action === 'delete') {
    $id = filter_var($in['id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    if (!$id) {
        json_error('Invalid id.');
    }
    $stmt = $pdo->prepare('DELETE FROM saved_runs WHERE id = ? AND user_id = ?');
    $stmt->execute([$id, $uid]);
    json_out(['ok' => true, 'deleted' => $stmt->rowCount() > 0]);
}

if ($action !== 'save') {
    json_error('Unknown action.');
}

// ---- Validate the run ----
$title = trim((string) ($in['title'] ?? ''));
if ($title === '' || mb_strlen($title) > 120) {
    json_error('Give the saved work a name of up to 120 characters.');
}
$mode = $in['mode'] ?? '';
if (!in_array($mode, ['guided', 'independent'], true)) {
    json_error('Invalid mode.');
}
$area = $in['area'] ?? '';
if (!find_area((string) $area)) {
    json_error('Invalid Physics area.');
}
$experimentId = null;
if ($mode === 'guided') {
    $slug = (string) ($in['experiment'] ?? '');
    $experimentId = find_experiment($slug) ? experiment_id($slug) : null;
    if (!$experimentId) {
        json_error('Unknown experiment.');
    }
}
$state = $in['state'] ?? null;
if (!is_array($state) || !isset($state['objects']) || !is_array($state['objects'])) {
    json_error('The laboratory setup is missing.');
}
$readings = $in['readings'] ?? [];
if (!is_array($readings) || count($readings) > 500) {
    json_error('Too many readings (500 maximum).');
}
$notebook = (string) ($in['notebook'] ?? '');
if (mb_strlen($notebook) > 50000) {
    json_error('The notebook is too long to save (50,000 characters maximum).');
}

// The setup excludes readings and notebook, which have their own tables.
unset($state['readings'], $state['notebook']);
$setupJson = json_encode($state, JSON_UNESCAPED_UNICODE);
$resultsJson = isset($in['results']) ? json_encode($in['results'], JSON_UNESCAPED_UNICODE) : null;

// "id" means: update that run (it must belong to this user); no id means: save a new run.
$updateId = isset($in['id']) && is_int($in['id']) ? $in['id'] : null;

try {
    $pdo->beginTransaction();
    if ($updateId) {
        $own = $pdo->prepare('SELECT id FROM saved_runs WHERE id = ? AND user_id = ?');
        $own->execute([$updateId, $uid]);
        if (!$own->fetch()) {
            $pdo->rollBack();
            json_error('That saved experiment was not found in your account.', 404);
        }
        $pdo->prepare('UPDATE saved_runs SET title = ?, setup_json = ?, results_json = ? WHERE id = ? AND user_id = ?')
            ->execute([$title, $setupJson, $resultsJson, $updateId, $uid]);
        // readings and notebook are replaced with the current ones
        $pdo->prepare('DELETE FROM readings WHERE run_id = ?')->execute([$updateId]);
        $pdo->prepare('DELETE FROM notebook_entries WHERE run_id = ? AND user_id = ?')->execute([$updateId, $uid]);
        $runId = $updateId;
    } else {
        $stmt = $pdo->prepare('INSERT INTO saved_runs (user_id, experiment_id, area, mode, title, setup_json, results_json) VALUES (?, ?, ?, ?, ?, ?, ?)');
        $stmt->execute([$uid, $experimentId, $area, $mode, $title, $setupJson, $resultsJson]);
        $runId = (int) $pdo->lastInsertId();
    }

    $ins = $pdo->prepare('INSERT INTO readings (run_id, row_no, values_json) VALUES (?, ?, ?)');
    foreach (array_values($readings) as $k => $row) {
        if (!is_array($row)) {
            continue;
        }
        // keep only simple scalar values
        $clean = array_filter($row, fn ($v) => is_scalar($v) || $v === null);
        $ins->execute([$runId, $k + 1, json_encode($clean, JSON_UNESCAPED_UNICODE)]);
    }
    if (trim($notebook) !== '') {
        $nb = $pdo->prepare('INSERT INTO notebook_entries (user_id, run_id, experiment_id, body) VALUES (?, ?, ?, ?)');
        $nb->execute([$uid, $runId, $experimentId, $notebook]);
    }
    $pdo->commit();
} catch (Throwable $e) {
    $pdo->rollBack();
    error_log('Save run failed: ' . $e->getMessage());
    json_error('The experiment could not be saved. Please try again.', 500);
}

json_out(['ok' => true, 'id' => $runId]);
