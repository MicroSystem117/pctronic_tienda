-- =============================================================================
-- Migración 002: Sistema de Preguntas y Respuestas (Q&A) sobre Productos
-- Vinculado a sva_online para atención técnica por asesores de PC TRONIC.
-- =============================================================================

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
