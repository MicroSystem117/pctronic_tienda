-- =============================================================================
-- Migración 003: Índices de Alto Rendimiento para Catálogo y Stock en VPS
-- Optimiza consultas frecuentes, reservas en tiempo real y filtrado de productos.
-- 100% no destructivo e idempotente (CREATE INDEX IF NOT EXISTS).
-- =============================================================================

-- 1. Optimización del Catálogo: Búsquedas activas por categoría y orden por precio
CREATE INDEX IF NOT EXISTS `idx_prod_estado_cat_precio`
  ON `productos` (`estado`, `categoria_id`, `precio_usd`);

-- 2. Búsqueda rápida por SKU y estado activo
CREATE INDEX IF NOT EXISTS `idx_prod_busqueda_codigo`
  ON `productos` (`codigo`, `estado`);

-- 3. Optimización de subconsulta de stock reservado (pedidos pendientes de verificación)
CREATE INDEX IF NOT EXISTS `idx_pedidos_estado_fecha`
  ON `pedidos` (`estado`, `created_at` DESC);

-- 4. Búsqueda de historial de pedidos por cliente autenticado
CREATE INDEX IF NOT EXISTS `idx_pedidos_cliente_estado`
  ON `pedidos` (`cliente_id`, `estado`);

-- 5. Agrupación y suma de cantidades reservadas en detalles del pedido
CREATE INDEX IF NOT EXISTS `idx_pedidos_detalles_prod_ped`
  ON `pedidos_detalles` (`producto_id`, `pedido_id`);
