<?php
declare(strict_types=1);

/**
 * =============================================================================
 * PC TRONIC · Ejecutor PHP de Migración: 002_product_questions
 * =============================================================================
 * Puede ejecutarse:
 *   1. Desde consola / CLI: php database/migrate_questions.php
 *   2. Desde el navegador:  http://tu-servidor/database/migrate_questions.php
 * =============================================================================
 */

$isCli = (php_sapi_name() === 'cli');

// Función auxiliar para leer archivos .env sin dependencias externas
function loadEnvFile(string $filePath): array {
    if (!file_exists($filePath)) return [];
    $vars = [];
    $lines = file($filePath, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    foreach ($lines as $line) {
        $trimmed = trim($line);
        if ($trimmed === '' || $trimmed[0] === '#') continue;
        if (strpos($trimmed, '=') !== false) {
            list($key, $val) = explode('=', $trimmed, 2);
            $key = trim($key);
            $val = trim($val);
            $val = trim($val, '"\'');
            $vars[$key] = $val;
        }
    }
    return $vars;
}

// 1. Detección automática de credenciales
$possibleEnvPaths = [
    __DIR__ . '/../../sva_online/.env',
    __DIR__ . '/../backend/.env',
    __DIR__ . '/.env',
];

$envConfig = [];
$loadedFrom = 'Valores por defecto';
foreach ($possibleEnvPaths as $p) {
    if (file_exists($p)) {
        $envConfig = loadEnvFile($p);
        $loadedFrom = realpath($p);
        break;
    }
}

$dbHost = $envConfig['DB_HOST'] ?? '127.0.0.1';
$dbPort = (int)($envConfig['DB_PORT'] ?? 3306);
$dbName = $envConfig['DB_NAME'] ?? 'sva_online';
$dbUser = $envConfig['DB_USER'] ?? 'root';
$dbPass = $envConfig['DB_PASSWORD'] ?? ($envConfig['DB_PASS'] ?? '');
$dbCharset = $envConfig['DB_CHARSET'] ?? 'utf8mb4';

$logMessages = [];
$hasError = false;

function addLog(string $msg, string $type = 'info'): void {
    global $logMessages, $hasError;
    if ($type === 'error') $hasError = true;
    $logMessages[] = ['msg' => $msg, 'type' => $type];
}

// 2. Conexión y Ejecución
try {
    addLog("Conectando a MariaDB en {$dbHost}:{$dbPort}...", 'info');
    $dsn = "mysql:host={$dbHost};port={$dbPort};dbname={$dbName};charset={$dbCharset}";
    $pdo = new PDO($dsn, $dbUser, $dbPass, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
    addLog("Conexión establecida con la base de datos: [{$dbName}] (Config: {$loadedFrom})", 'success');

    // 3. Sentencia DDL Idempotente
    $sql = <<<SQL
CREATE TABLE IF NOT EXISTS `producto_preguntas` (
  `id`                         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `producto_id`                INT(11)         NOT NULL,
  `cliente_id`                 INT(11)         NULL,
  `usuario_id`                 INT(11)         NULL,
  `nombre_contacto`            VARCHAR(120)    NOT NULL,
  `contacto`                   VARCHAR(190)    NULL,
  `pregunta`                   TEXT            NOT NULL,
  `respuesta`                  TEXT            NULL,
  `respondido_por_usuario_id`  INT(11)         NULL,
  `estado`                     ENUM('pendiente', 'respondida', 'oculta') NOT NULL DEFAULT 'pendiente',
  `created_at`                 DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `respondido_at`              DATETIME(3)     NULL,
  PRIMARY KEY (`id`),
  KEY `idx_preguntas_producto_estado` (`producto_id`, `estado`, `created_at` DESC),
  KEY `idx_preguntas_estado_fecha` (`estado`, `created_at` DESC),
  CONSTRAINT `fk_preguntas_producto`
    FOREIGN KEY (`producto_id`) REFERENCES `productos` (`id`)
    ON UPDATE RESTRICT ON DELETE CASCADE,
  CONSTRAINT `fk_preguntas_cliente`
    FOREIGN KEY (`cliente_id`) REFERENCES `clientes` (`id`)
    ON UPDATE RESTRICT ON DELETE SET NULL,
  CONSTRAINT `fk_preguntas_usuario`
    FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`)
    ON UPDATE RESTRICT ON DELETE SET NULL,
  CONSTRAINT `fk_preguntas_asesor`
    FOREIGN KEY (`respondido_por_usuario_id`) REFERENCES `usuarios` (`id`)
    ON UPDATE RESTRICT ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
SQL;

    $pdo->exec($sql);
    addLog("Tabla `producto_preguntas` creada o verificada correctamente.", 'success');

    // 4. Índices de Alto Rendimiento para VPS (003_performance_indexes)
    $indexQueries = [
        "CREATE INDEX IF NOT EXISTS `idx_prod_estado_cat_precio` ON `productos` (`estado`, `categoria_id`, `precio_usd`)",
        "CREATE INDEX IF NOT EXISTS `idx_prod_busqueda_codigo` ON `productos` (`codigo`, `estado`)",
        "CREATE INDEX IF NOT EXISTS `idx_pedidos_estado_fecha` ON `pedidos` (`estado`, `created_at` DESC)",
        "CREATE INDEX IF NOT EXISTS `idx_pedidos_cliente_estado` ON `pedidos` (`cliente_id`, `estado`)",
        "CREATE INDEX IF NOT EXISTS `idx_pedidos_detalles_prod_ped` ON `pedidos_detalles` (`producto_id`, `pedido_id`)",
    ];

    foreach ($indexQueries as $idxSql) {
        $pdo->exec($idxSql);
    }
    addLog("Índices de alto rendimiento (Catálogo, Stock y Pedidos) aplicados en MariaDB.", 'success');

    // 5. Verificación de integridad
    $checkStmt = $pdo->query("SHOW TABLES LIKE 'producto_preguntas'");
    if ($checkStmt && $checkStmt->rowCount() > 0) {
        $countStmt = $pdo->query("SELECT COUNT(*) AS total FROM `producto_preguntas`");
        $rowCount = (int)$countStmt->fetchColumn();
        addLog("Estructura confirmada en el motor InnoDB. Registros actuales: {$rowCount}", 'success');
    } else {
        addLog("Advertencia: No se pudo verificar la tabla en information_schema", 'error');
    }

} catch (PDOException $e) {
    addLog("Error en base de datos: " . $e->getMessage(), 'error');
} catch (Throwable $e) {
    addLog("Error inesperado: " . $e->getMessage(), 'error');
}

// 5. Salida para Consola (CLI)
if ($isCli) {
    echo "\n=== PC TRONIC · Migración 002: producto_preguntas ===\n";
    foreach ($logMessages as $log) {
        $prefix = $log['type'] === 'success' ? "\033[32m[OK]\033[0m " :
                 ($log['type'] === 'error' ? "\033[31m[ERROR]\033[0m " : "\033[36m[INFO]\033[0m ");
        echo $prefix . $log['msg'] . "\n";
    }
    echo "====================================================\n\n";
    exit($hasError ? 1 : 0);
}

// 6. Salida Visual para Navegador Web
?>
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Migración 002: producto_preguntas · PC TRONIC</title>
    <style>
        :root {
            --bg: #0b1120;
            --card: #111827;
            --border: rgba(255, 255, 255, 0.12);
            --text: #f8fafc;
            --muted: #94a3b8;
            --blue: #2563eb;
            --cyan: #00d4ff;
            --ok: #10b981;
            --err: #ef4444;
        }
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body {
            font-family: system-ui, -apple-system, sans-serif;
            background: var(--bg);
            color: var(--text);
            min-height: 100vh;
            display: grid;
            place-items: center;
            padding: 1.5rem;
        }
        .card {
            background: var(--card);
            border: 1px solid var(--border);
            border-radius: 16px;
            padding: 2rem;
            width: 100%;
            max-width: 640px;
            box-shadow: 0 20px 40px rgba(0,0,0,0.5);
        }
        .header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 1.5rem; }
        .pill {
            display: inline-flex; align-items: center; gap: 0.4rem; padding: 0.35rem 0.75rem;
            border-radius: 999px; font-size: 0.78rem; font-weight: 700;
        }
        .pill--ok { background: rgba(16, 185, 129, 0.15); color: var(--ok); border: 1px solid rgba(16, 185, 129, 0.3); }
        .pill--err { background: rgba(239, 68, 68, 0.15); color: var(--err); border: 1px solid rgba(239, 68, 68, 0.3); }
        .log-box {
            background: #060913;
            border: 1px solid var(--border);
            border-radius: 12px;
            padding: 1.25rem;
            margin-bottom: 1.5rem;
            display: grid;
            gap: 0.75rem;
            font-family: ui-monospace, monospace;
            font-size: 0.85rem;
        }
        .log-item { display: flex; align-items: flex-start; gap: 0.6rem; line-height: 1.4; }
        .log-item--success { color: var(--ok); }
        .log-item--error { color: var(--err); font-weight: 700; }
        .log-item--info { color: var(--cyan); }
        .actions { display: flex; gap: 0.75rem; flex-wrap: wrap; }
        .btn {
            display: inline-flex; align-items: center; justify-content: center;
            padding: 0.7rem 1.2rem; border-radius: 10px; font-weight: 600; font-size: 0.88rem;
            text-decoration: none; border: 1px solid var(--border); color: var(--text); background: #1e293b;
        }
        .btn--primary { background: var(--blue); border-color: var(--blue); color: #fff; }
    </style>
</head>
<body>
<div class="card">
    <div class="header">
        <div>
            <h1 style="font-size: 1.3rem; margin-bottom: 0.2rem;">PC TRONIC · Migración 002</h1>
            <small style="color: var(--muted);">Tabla: <code>producto_preguntas</code></small>
        </div>
        <span class="pill <?= $hasError ? 'pill--err' : 'pill--ok' ?>">
            <?= $hasError ? '❌ Error' : '✔ Completada' ?>
        </span>
    </div>

    <div class="log-box">
        <?php foreach ($logMessages as $log): ?>
            <div class="log-item log-item--<?= $log['type'] ?>">
                <span><?= $log['type'] === 'success' ? '✔' : ($log['type'] === 'error' ? '✖' : 'ℹ') ?></span>
                <span><?= htmlspecialchars($log['msg']) ?></span>
            </div>
        <?php endforeach; ?>
    </div>

    <div class="actions">
        <a href="<?= htmlspecialchars($_SERVER['PHP_SELF'] ?? '') ?>" class="btn btn--primary">Re-ejecutar Verificación</a>
        <a href="../" class="btn">Volver al Inicio</a>
    </div>
</div>
</body>
</html>
