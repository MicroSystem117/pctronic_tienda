import type { PaginatedData } from '../../../shared/contracts/api-response.js';
import { normalizeSvaMediaUrl, slugifyText } from '../../../shared/domain/sva-media.js';
import { dbPool } from '../../../shared/infrastructure/database/pool.js';
import { computePopularityScore, normalizeSearchTerm } from '../domain/popularity-score.js';
import type {
  CatalogRepositoryPort,
  CategoryEntity,
  CreateProductQuestionInput,
  ProductQuestionEntity,
  ProductVariantEntity,
  StoreProductDetail,
  StoreProductQuery,
  StoreProductSummary,
  TrendingSearchTerm,
} from '../domain/catalog.repository.js';

interface SvaCategoryRow {
  id: number;
  nombre: string;
  descripcion: string | null;
  icono: string | null;
  active_products_count: number;
}

interface SvaProductRow {
  id: number;
  codigo: string;
  nombre: string;
  descripcion: string | null;
  categoria_id: number | null;
  categoria_nombre: string | null;
  talla: string | null;
  color: string | null;
  imagen: string | null;
  precio_usd: number;
  stock_actual: number;
  reserved_qty: number;
  sold_count: number;
  created_at: Date;
}

interface SvaVariantRow {
  id: number;
  talla: string;
  color: string;
  stock: number;
  sku: string | null;
  precio_usd: number | null;
}

interface StorePricingConfig {
  tasaBcv: number;
  tasaBinance: number;
  recargoCashea: number;
  casheaActive: boolean;
  factorBrecha: number;
}

const AVAILABLE_STOCK_EXPR = 'GREATEST(0, p.stock_actual - COALESCE(pending_agg.reserved_qty, 0))';

const STORE_VISIBLE_CONDITIONS: readonly string[] = [
  "p.estado = 'activo'",
  'p.stock_actual > 0',
  'p.precio_usd > 0',
  `${AVAILABLE_STOCK_EXPR} > 0`,
];

const RESERVED_SUBQUERY = `LEFT JOIN (
  SELECT pd.producto_id, COALESCE(SUM(pd.cantidad), 0) AS reserved_qty
    FROM pedidos_detalles pd
    INNER JOIN pedidos pe ON pe.id = pd.pedido_id
   WHERE pe.estado = 'pendiente_verificacion'
   GROUP BY pd.producto_id
) pending_agg ON pending_agg.producto_id = p.id`;

const SOLD_SUBQUERY = `LEFT JOIN (
  SELECT producto_id, SUM(qty) AS sold_count
    FROM (
      SELECT fd.producto_id, fd.cantidad AS qty
        FROM facturas_detalles fd
        INNER JOIN facturas f ON f.id = fd.factura_id
       WHERE f.estado <> 'anulada'
      UNION ALL
      SELECT pd.producto_id, pd.cantidad AS qty
        FROM pedidos_detalles pd
        INNER JOIN pedidos pe ON pe.id = pd.pedido_id
       WHERE pe.estado IN ('pago_aprobado', 'listo_para_retirar', 'en_delivery', 'entregado')
         AND pe.factura_id IS NULL
    ) t
   GROUP BY producto_id
) sales_agg ON sales_agg.producto_id = p.id`;

export class MariaDbCatalogRepository implements CatalogRepositoryPort {
  async listStoreCategories(): Promise<readonly CategoryEntity[]> {
    const rows = (await dbPool.query(
      `SELECT c.id, c.nombre, c.descripcion, c.icono,
              COUNT(
                CASE
                  WHEN p.id IS NOT NULL
                   AND ${AVAILABLE_STOCK_EXPR} > 0
                  THEN p.id
                END
              ) AS active_products_count
         FROM categorias c
         LEFT JOIN productos p
           ON p.categoria_id = c.id
          AND p.estado = 'activo'
          AND p.stock_actual > 0
          AND p.precio_usd > 0
         ${RESERVED_SUBQUERY}
        WHERE c.estado = 'activo'
        GROUP BY c.id
        ORDER BY active_products_count DESC, c.id ASC`,
    )) as SvaCategoryRow[];

    return rows.map((r, index) => ({
      category_id: Number(r.id),
      name: r.nombre,
      slug: slugifyText(r.nombre),
      subtitle: r.descripcion ? r.descripcion.slice(0, 80) : null,
      description: r.descripcion ?? null,
      icon: r.icono ?? null,
      image_url: null,
      display_order: index + 1,
      active_products_count: Number(r.active_products_count ?? 0),
    }));
  }

  async listStoreProducts(query: StoreProductQuery): Promise<PaginatedData<StoreProductSummary>> {
    const conditions: string[] = [...STORE_VISIBLE_CONDITIONS];
    const params: unknown[] = [];

    if (query.q) {
      conditions.push('(p.nombre LIKE ? OR p.codigo LIKE ? OR p.descripcion LIKE ? OR p.talla LIKE ? OR p.color LIKE ?)');
      const like = `%${query.q}%`;
      params.push(like, like, like, like, like);
    }

    if (query.category_slug) {
      const catId = await this.resolveCategoryIdBySlug(query.category_slug);
      if (catId === null) {
        return {
          items: [],
          pagination: { page: query.page, page_size: query.page_size, total_items: 0, total_pages: 1 },
        };
      }
      conditions.push('p.categoria_id = ?');
      params.push(catId);
    }

    const pricingConfig = await this.getPricingConfig();
    const priceMultiplier = pricingConfig.factorBrecha * (pricingConfig.casheaActive ? (1 + pricingConfig.recargoCashea / 100) : 1);

    if (query.min_price !== undefined) {
      conditions.push('p.precio_usd >= ?');
      params.push(query.min_price / priceMultiplier);
    }
    if (query.max_price !== undefined) {
      conditions.push('p.precio_usd <= ?');
      params.push(query.max_price / priceMultiplier);
    }

    const whereClause = conditions.join(' AND ');
    const orderByMap: Record<StoreProductQuery['sort'], string> = {
      featured: `(${AVAILABLE_STOCK_EXPR} > 0) DESC, COALESCE(sales_agg.sold_count, 0) DESC, p.id DESC`,
      popular: `(${AVAILABLE_STOCK_EXPR} > 0) DESC, COALESCE(sales_agg.sold_count, 0) DESC, p.id DESC`,
      bestsellers: 'COALESCE(sales_agg.sold_count, 0) DESC, p.stock_actual DESC, p.id DESC',
      most_searched: 'p.stock_actual DESC, p.id DESC',
      price_asc: 'p.precio_usd ASC, p.id DESC',
      price_desc: 'p.precio_usd DESC, p.id DESC',
      newest: 'p.id DESC',
      rating_desc: 'COALESCE(sales_agg.sold_count, 0) DESC, p.id DESC',
    };
    const orderBy = orderByMap[query.sort];
    const offset = (query.page - 1) * query.page_size;

    const countRows = (await dbPool.query(
      `SELECT COUNT(*) AS total
         FROM productos p
         LEFT JOIN categorias c ON c.id = p.categoria_id
         ${RESERVED_SUBQUERY}
        WHERE ${whereClause}`,
      params,
    )) as { total: number }[];
    const totalItems = Number(countRows[0]?.total ?? 0);

    const rows = (await dbPool.query(
      `SELECT p.id, p.codigo, p.nombre, p.descripcion, p.categoria_id,
              c.nombre AS categoria_nombre, p.talla, p.color, p.imagen,
              p.precio_usd, p.stock_actual, p.created_at,
              COALESCE(pending_agg.reserved_qty, 0) AS reserved_qty,
              COALESCE(sales_agg.sold_count, 0) AS sold_count
         FROM productos p
         LEFT JOIN categorias c ON c.id = p.categoria_id
         ${RESERVED_SUBQUERY}
         ${SOLD_SUBQUERY}
        WHERE ${whereClause}
        ORDER BY ${orderBy}
        LIMIT ? OFFSET ?`,
      [...params, query.page_size, offset],
    )) as SvaProductRow[];

    const productIds = rows.map((r) => Number(r.id));
    const normalizedTerm = query.page === 1 ? normalizeSearchTerm(query.q) : null;
    if (normalizedTerm) {
      await this.recordSearchSignals(normalizedTerm, productIds);
    }

    const searchCounts = await this.fetchSearchCountsMap(productIds);
    let items = rows.map((r) => this.mapStoreSummary(r, searchCounts.get(Number(r.id)) ?? 0, pricingConfig));

    if (query.sort === 'most_searched' || query.sort === 'popular') {
      items = [...items].sort((a, b) =>
        query.sort === 'most_searched'
          ? b.search_count - a.search_count || b.popularity_score - a.popularity_score
          : b.popularity_score - a.popularity_score,
      );
    }

    return {
      items,
      pagination: {
        page: query.page,
        page_size: query.page_size,
        total_items: totalItems,
        total_pages: Math.max(1, Math.ceil(totalItems / query.page_size)),
      },
    };
  }

  async listTrendingSearches(limit: number): Promise<readonly TrendingSearchTerm[]> {
    try {
      const rows = (await dbPool.query(
        `SELECT term, search_count
           FROM product_search_terms
          ORDER BY search_count DESC, last_searched_at DESC
          LIMIT ?`,
        [limit],
      )) as { term: string; search_count: number }[];
      return rows.map((r) => ({
        term: r.term,
        search_count: Number(r.search_count),
      }));
    } catch {
      return [];
    }
  }

  async findStoreProductBySlug(slug: string): Promise<StoreProductDetail | null> {
    const cleaned = slug.trim().toLowerCase();
    let matchedId: number | null = null;

    const idSuffixMatch = cleaned.match(/-(\d+)$/);
    if (/^\d+$/.test(cleaned)) {
      matchedId = Number(cleaned);
    } else if (idSuffixMatch) {
      matchedId = Number(idSuffixMatch[1]);
    }

    if (!matchedId) {
      const candidates = (await dbPool.query(
        `SELECT id, codigo, nombre FROM productos WHERE estado = 'activo' AND stock_actual > 0 AND precio_usd > 0`,
      )) as { id: number; codigo: string; nombre: string }[];

      const found = candidates.find(
        (c) =>
          c.codigo.toLowerCase() === cleaned ||
          slugifyText(c.nombre) === cleaned ||
          `${slugifyText(c.nombre)}-${c.id}` === cleaned,
      );
      if (found) matchedId = Number(found.id);
    }

    if (!matchedId) return null;

    const rows = (await dbPool.query(
      `SELECT p.id, p.codigo, p.nombre, p.descripcion, p.categoria_id,
              c.nombre AS categoria_nombre, p.talla, p.color, p.imagen,
              p.precio_usd, p.stock_actual, p.created_at,
              COALESCE(pending_agg.reserved_qty, 0) AS reserved_qty,
              COALESCE(sales_agg.sold_count, 0) AS sold_count
         FROM productos p
         LEFT JOIN categorias c ON c.id = p.categoria_id
         ${RESERVED_SUBQUERY}
         ${SOLD_SUBQUERY}
        WHERE p.id = ?
          AND ${STORE_VISIBLE_CONDITIONS.join(' AND ')}
        LIMIT 1`,
      [matchedId],
    )) as SvaProductRow[];

    const row = rows[0];
    if (!row) return null;

    const pricingConfig = await this.getPricingConfig();
    const searchCounts = await this.fetchSearchCountsMap([Number(row.id)]);
    const summary = this.mapStoreSummary(row, searchCounts.get(Number(row.id)) ?? 0, pricingConfig);

    let variants: ProductVariantEntity[] = [];
    try {
      const varRows = (await dbPool.query(
        `SELECT id, talla, color, stock, sku, precio_usd
           FROM producto_variantes
          WHERE producto_id = ?
          ORDER BY id ASC`,
        [row.id],
      )) as SvaVariantRow[];
      variants = varRows.map((v) => ({
        variant_id: Number(v.id),
        talla: v.talla,
        color: v.color,
        stock: Number(v.stock),
        sku: v.sku,
        price: v.precio_usd !== null ? this.calculateStorePrice(Number(v.precio_usd), pricingConfig) : null,
      }));
    } catch {
      variants = [];
    }

    // Si no existen filas en producto_variantes pero el producto tiene talla o color registrado
    if (variants.length === 0 && (row.talla || row.color)) {
      const tallas = row.talla ? row.talla.split(',').map((t) => t.trim()).filter(Boolean) : [''];
      const colores = row.color ? row.color.split(',').map((c) => c.trim()).filter(Boolean) : [''];
      let synthId = 1;
      for (const col of colores) {
        for (const tal of tallas) {
          variants.push({
            variant_id: synthId++,
            talla: tal,
            color: col,
            stock: Number(row.stock_actual),
            sku: row.codigo,
            price: null,
          });
        }
      }
    }

    const specs: Record<string, string> = {
      Código: row.codigo,
      Categoría: row.categoria_nombre ?? 'General',
    };
    if (row.color) specs['Color / Colores'] = row.color;
    if (row.talla) specs['Talla / Medida'] = row.talla;
    specs['Garantía'] = 'Garantía oficial PC TRONIC';

    const images = summary.thumbnail_url
      ? [
          {
            product_image_id: 1,
            image_url: summary.thumbnail_url,
            image_alt: row.nombre,
            display_order: 1,
            is_primary: true,
          },
        ]
      : [];

    return {
      ...summary,
      description: row.descripcion ?? row.nombre,
      specs,
      variants,
      images,
    };
  }

  private async resolveCategoryIdBySlug(categorySlug: string): Promise<number | null> {
    const rows = (await dbPool.query(
      `SELECT id, nombre FROM categorias WHERE estado = 'activo'`,
    )) as { id: number; nombre: string }[];

    const target = categorySlug.trim().toLowerCase();
    const found = rows.find((r) => slugifyText(r.nombre) === target);
    return found ? Number(found.id) : null;
  }

  private async fetchSearchCountsMap(productIds: readonly number[]): Promise<Map<number, number>> {
    const map = new Map<number, number>();
    if (productIds.length === 0) return map;

    try {
      const placeholders = productIds.map(() => '?').join(', ');
      const rows = (await dbPool.query(
        `SELECT producto_id, search_count
           FROM product_search_counts
          WHERE producto_id IN (${placeholders})`,
        [...productIds],
      )) as { producto_id: number; search_count: number }[];
      for (const r of rows) {
        map.set(Number(r.producto_id), Number(r.search_count));
      }
    } catch {
      // Degradación elegante si no se ha aplicado la migración auxiliar
    }
    return map;
  }

  private async recordSearchSignals(term: string, productIds: readonly number[]): Promise<void> {
    try {
      await dbPool.query(
        `INSERT INTO product_search_terms (term, search_count)
         VALUES (?, 1)
         ON DUPLICATE KEY UPDATE search_count = search_count + 1, last_searched_at = CURRENT_TIMESTAMP`,
        [term],
      );
      if (productIds.length > 0) {
        const valuesPlaceholders = productIds.map(() => '(?, 1)').join(', ');
        await dbPool.query(
          `INSERT INTO product_search_counts (producto_id, search_count)
           VALUES ${valuesPlaceholders}
           ON DUPLICATE KEY UPDATE search_count = search_count + 1, last_searched_at = CURRENT_TIMESTAMP`,
          [...productIds],
        );
      }
    } catch {
      // Telemetría no bloqueante
    }
  }

    private async getPricingConfig(): Promise<StorePricingConfig> {
    try {
      const rows = (await dbPool.query(
        `SELECT clave, valor FROM configuracion WHERE clave IN ('tasa_bcv', 'tasa_binance', 'recargo_cashea', 'recargo_cashea_en_bcv')`,
      )) as { clave: string; valor: string }[];
      const map: Record<string, string> = {};
      for (const r of rows) map[r.clave] = r.valor;

      const tasaBcv = Number(map['tasa_bcv']) || 922.56;
      const tasaBinance = Number(map['tasa_binance']) || 1107.40;
      const recargoCashea = Number(map['recargo_cashea']) || 16.0;
      const casheaActive = Number(map['recargo_cashea_en_bcv']) === 1;
      const factorBrecha = (tasaBcv > 0 && tasaBinance > 0) ? (tasaBinance / tasaBcv) : 1.0;

      return { tasaBcv, tasaBinance, recargoCashea, casheaActive, factorBrecha };
    } catch {
      return { tasaBcv: 922.56, tasaBinance: 1107.40, recargoCashea: 16.0, casheaActive: false, factorBrecha: 1.20 };
    }
  }

  private calculateStorePrice(basePriceUsd: number, cfg: StorePricingConfig): number {
    if (basePriceUsd <= 0) return 0;
    const precioBcv = Math.round(basePriceUsd * cfg.factorBrecha * 100) / 100;
    if (cfg.casheaActive && cfg.recargoCashea > 0) {
      return Math.round(precioBcv * (1 + (cfg.recargoCashea / 100)) * 100) / 100;
    }
    return precioBcv;
  }

  private mapStoreSummary(r: SvaProductRow, searchCount: number, cfg?: StorePricingConfig): StoreProductSummary {
    const stock = Math.max(0, Number(r.stock_actual) - Number(r.reserved_qty ?? 0));
    const soldCount = Number(r.sold_count ?? 0);
    const inStock = stock > 0;
    const isFeatured = soldCount > 0 || inStock;
    const hasVariants = Boolean(
      (r.talla && r.talla.trim().length > 0) ||
      (r.color && r.color.trim().length > 0)
    );

    return {
      product_id: Number(r.id),
      sku: r.codigo,
      name: r.nombre,
      slug: `${slugifyText(r.nombre)}-${r.id}`,
      category_id: Number(r.categoria_id ?? 0),
      category_name: r.categoria_nombre ?? 'General',
      brand: r.color || null,
      compatibility_or_model: r.talla || null,
      talla: r.talla ? r.talla.trim() : null,
      color: r.color ? r.color.trim() : null,
      has_variants: hasVariants,
      short_description: r.descripcion ? r.descripcion.slice(0, 140) : r.talla || null,
      price: cfg ? this.calculateStorePrice(Number(r.precio_usd), cfg) : Number(r.precio_usd),
      compare_at_price: null,
      currency: 'USD',
      stock_quantity: stock,
      in_stock: inStock,
      rating_average: 4.9,
      rating_count: Math.max(1, soldCount),
      thumbnail_url: normalizeSvaMediaUrl(r.imagen),
      is_featured: isFeatured,
      sold_count: soldCount,
      search_count: searchCount,
      popularity_score: computePopularityScore({
        soldCount,
        searchCount,
        ratingAverage: 4.9,
        ratingCount: Math.max(1, soldCount),
        isFeatured,
        inStock,
      }),
    };
  }

  async listProductQuestions(productId: number): Promise<readonly ProductQuestionEntity[]> {
    try {
      const rows = (await dbPool.query(
        `SELECT id, producto_id, nombre_contacto, pregunta, respuesta, estado, created_at, respondido_at
           FROM producto_preguntas
          WHERE producto_id = ? AND estado = 'respondida'
          ORDER BY id DESC
          LIMIT 50`,
        [productId],
      )) as {
        id: number;
        producto_id: number;
        nombre_contacto: string;
        pregunta: string;
        respuesta: string | null;
        estado: 'pendiente' | 'respondida' | 'oculta';
        created_at: Date;
        respondido_at: Date | null;
      }[];

      return rows.map((r) => ({
        question_id: Number(r.id),
        product_id: Number(r.producto_id),
        author_name: r.nombre_contacto,
        question: r.pregunta,
        answer: r.respuesta,
        status: r.estado,
        created_at: new Date(r.created_at).toISOString(),
        answered_at: r.respondido_at ? new Date(r.respondido_at).toISOString() : null,
      }));
    } catch {
      return [];
    }
  }

  async createProductQuestion(input: CreateProductQuestionInput): Promise<ProductQuestionEntity> {
    let clienteId: number | null = null;

    if (input.userId) {
      const userRows = (await dbPool.query(
        `SELECT cliente_id FROM usuarios WHERE id = ? LIMIT 1`,
        [input.userId],
      )) as { cliente_id: number | null }[];
      clienteId = userRows[0]?.cliente_id ?? null;
    }

    const inserted = (await dbPool.query(
      `INSERT INTO producto_preguntas
        (producto_id, cliente_id, usuario_id, nombre_contacto, contacto, pregunta, estado)
       VALUES (?, ?, ?, ?, ?, ?, 'pendiente')`,
      [
        input.productId,
        clienteId,
        input.userId ?? null,
        input.authorName.trim(),
        input.contact?.trim() || null,
        input.question.trim(),
      ],
    )) as { insertId: number };

    return {
      question_id: Number(inserted.insertId),
      product_id: input.productId,
      author_name: input.authorName.trim(),
      question: input.question.trim(),
      answer: null,
      status: 'pendiente',
      created_at: new Date().toISOString(),
      answered_at: null,
    };
  }
}
