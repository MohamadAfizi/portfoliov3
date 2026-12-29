<?php
declare(strict_types=1);

$routesPath = getenv('ROUTES_JSON');
$routesPaths = [];
if (is_string($routesPath) && $routesPath !== '') {
    $routesPaths[] = $routesPath;
}
$routesPaths[] = __DIR__ . '/routes.json';
$routesPaths[] = dirname(__DIR__) . '/routes.json';
$routesPaths[] = '/var/www/routes.json';

$routesConfig = null;
foreach (array_unique($routesPaths) as $path) {
    if (!is_readable($path)) {
        continue;
    }

    $decodedRoutes = json_decode((string) file_get_contents($path), true);
    if (is_array($decodedRoutes)) {
        $routesConfig = $decodedRoutes;
        break;
    }
}

$route = is_array($routesConfig) ? ($routesConfig['portfoliocms'] ?? null) : null;
$publicAccess = is_array($route) && array_key_exists('public_access', $route)
    ? $route['public_access']
    : null;
$shouldBlock = $publicAccess === false;
if ($routesConfig === null) {
    $fallbackAccess = getenv('PORTFOLIOCMS_PUBLIC_ACCESS');
    $shouldBlock = is_string($fallbackAccess) && strtolower(trim($fallbackAccess)) === 'false';
}
if ($shouldBlock) {
    http_response_code(403);
    header('Content-Type: text/html; charset=UTF-8');
    echo '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">'
        . '<meta http-equiv="refresh" content="2;url=https://fizzyjamal.com">'
        . '<title>Access blocked</title></head><body>'
        . '<p>Access blocked. Redirecting to fizzyjamal.com...</p>'
        . '<p><a href="https://fizzyjamal.com">Continue to fizzyjamal.com</a></p>'
        . '</body></html>';
    exit;
}

// DEV ONLY: remove when ALPHA auth_guard is wired
define('PORTFOLIOCMS_DEV_MODE', true);

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST' && ($_GET['action'] ?? '') === 'upload') {
    header('Content-Type: application/json; charset=UTF-8');

    $kind = $_POST['kind'] ?? 'photo'; // 'photo' | 'attachment'
    $err = $_FILES['file']['error'] ?? UPLOAD_ERR_NO_FILE;
    if (!isset($_FILES['file']) || !is_array($_FILES['file']) || $err !== UPLOAD_ERR_OK) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => "No valid file uploaded (error code: $err)."]);
        exit;
    }

    $tmpPath = (string) $_FILES['file']['tmp_name'];
    $origName = (string) $_FILES['file']['name'];
    $size = (int) ($_FILES['file']['size'] ?? 0);

    $ext = strtolower(pathinfo($origName, PATHINFO_EXTENSION));
    $baseSlug = preg_replace('/[^a-z0-9-]+/', '-', strtolower(pathinfo($origName, PATHINFO_FILENAME)));
    $baseSlug = trim((string) $baseSlug, '-') ?: 'file';
    $stamp = date('YmdHis') . '-' . bin2hex(random_bytes(3));

    if ($kind === 'photo') {
        $allowedExt = ['jpg', 'jpeg', 'png', 'webp'];
        $maxBytes = 4 * 1024 * 1024; // post-resize cap
        $subDir = 'uploads/projects';
    } else {
        $allowedExt = ['pdf', 'doc', 'docx', 'ppt', 'pptx', 'zip'];
        $maxBytes = 15 * 1024 * 1024;
        $subDir = 'uploads/attachments';
    }

    if (!in_array($ext, $allowedExt, true)) {
        http_response_code(415);
        echo json_encode(['ok' => false, 'error' => 'Unsupported file type.']);
        exit;
    }
    if ($size <= 0 || $size > $maxBytes) {
        http_response_code(413);
        echo json_encode(['ok' => false, 'error' => 'File exceeds size limit.']);
        exit;
    }

    $targetDir = __DIR__ . '/' . $subDir;
    if (!is_dir($targetDir) && !mkdir($targetDir, 0775, true) && !is_dir($targetDir)) {
        http_response_code(500);
        echo json_encode(['ok' => false, 'error' => 'Failed to create upload directory.']);
        exit;
    }

    $fileName = "{$baseSlug}-{$stamp}.{$ext}";
    $destPath = $targetDir . '/' . $fileName;

    if (!move_uploaded_file($tmpPath, $destPath)) {
        http_response_code(500);
        echo json_encode(['ok' => false, 'error' => 'Failed to save uploaded file.']);
        exit;
    }

    echo json_encode([
        'ok' => true,
        'path' => $subDir . '/' . $fileName, // relative path for portability
    ]);
    exit;
}

require __DIR__ . '/content.php';
