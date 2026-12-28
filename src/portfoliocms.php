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

require __DIR__ . '/content.php';
