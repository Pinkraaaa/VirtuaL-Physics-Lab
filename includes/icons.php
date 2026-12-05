<?php
/** Apparatus pictures (rendered 3D models), with small top-view drawings as a fallback for tutorial and experiment pages (same style as the lab). */
declare(strict_types=1);

/** SVG icon for a piece of apparatus. */
function apparatus_icon(string $key): string
{
    // Prefer the rendered picture of the real 3D model (tools/render-apparatus.html makes these).
    $png = 'assets/img/apparatus/' . preg_replace('/[^a-z0-9-]/', '', $key) . '.png';
    if (is_file(__DIR__ . '/../' . $png)) {
        return '<img src="' . e($png) . '" alt="" width="120" height="90" loading="lazy">';
    }
    $svg = [
        'ray-box' => '<rect x="10" y="20" width="34" height="18" rx="3" fill="#2f3539"/><rect x="12" y="22" width="30" height="4" rx="1" fill="#454c51"/><rect x="44" y="26" width="4" height="6" fill="#ffd77a"/><path d="M48 29h10" stroke="#e0a100" stroke-width="2"/>',
        'mirror' => '<rect x="8" y="24" width="48" height="6" rx="1.5" fill="#cfe1e6" stroke="#7d9aa3"/><rect x="8" y="29" width="48" height="3" fill="#5c6970"/><rect x="22" y="31" width="20" height="8" rx="2" fill="#2f3437"/>',
        'board' => '<rect x="6" y="10" width="52" height="44" rx="3" fill="#8a6440"/><rect x="11" y="15" width="42" height="34" fill="#f7f5ef"/><path d="M14 36h36M32 18v18" stroke="#888" stroke-width="1" stroke-dasharray="3 2"/>',
        'protractor' => '<path d="M8 44a24 24 0 0 1 48 0z" fill="#dbe9ef" fill-opacity=".7" stroke="#4d6a76" stroke-width="1.5"/><path d="M32 44V22M15 27l3 3M49 27l-3 3M8 44h48" stroke="#4d6a76" stroke-width="1.2"/><circle cx="32" cy="44" r="1.8" fill="#4d6a76"/>',
        'ruler' => '<rect x="4" y="24" width="56" height="14" rx="1.5" fill="#f3e7c4" stroke="#b9a36a"/><path d="M8 24v6M12 24v4M16 24v4M20 24v6M24 24v4M28 24v4M32 24v6M36 24v4M40 24v4M44 24v6M48 24v4M52 24v4M56 24v6" stroke="#5b4a1e" stroke-width="1"/>',
        'pin' => '<circle cx="32" cy="32" r="7" fill="#c0392b"/><circle cx="30" cy="30" r="2.5" fill="#fff" opacity=".6"/><path d="M38 38l8 8" stroke="#8a9196" stroke-width="2"/>',
    ];
    $inner = $svg[$key] ?? '<circle cx="32" cy="32" r="10" fill="#9aa"/>';
    return '<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">' . $inner . '</svg>';
}
