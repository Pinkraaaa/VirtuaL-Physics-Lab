<?php
/**
 * Course content: Physics areas and experiments.
 * The JSON files in /data are the single source of truth, shared with the JavaScript lab.
 */
declare(strict_types=1);

/** Reads a JSON file from the data folder (once per request). */
function load_json_data(string $file): array
{
    static $cache = [];
    if (!isset($cache[$file])) {
        $raw = file_get_contents(__DIR__ . '/../data/' . $file);
        $cache[$file] = json_decode($raw === false ? '[]' : $raw, true) ?? [];
    }
    return $cache[$file];
}

/** All subject areas (Optics, Mechanics ...). */
function all_areas(): array
{
    return load_json_data('areas.json');
}

/** All experiments in the catalogue. */
function all_experiments(): array
{
    return load_json_data('experiments.json');
}

/** One area by its slug, or null. */
function find_area(string $slug): ?array
{
    foreach (all_areas() as $a) {
        if ($a['slug'] === $slug) {
            return $a;
        }
    }
    return null;
}

/** One experiment by its slug, or null. */
function find_experiment(string $slug): ?array
{
    foreach (all_experiments() as $x) {
        if ($x['slug'] === $slug) {
            return $x;
        }
    }
    return null;
}

/** The experiments in one area. */
function experiments_in_area(string $area): array
{
    return array_values(array_filter(all_experiments(), fn ($x) => $x['area'] === $area));
}
