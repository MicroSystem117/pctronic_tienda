import { afterEach, describe, expect, it, vi } from 'vitest';
import { MariaDbCatalogRepository } from '../../src/modules/catalog/infrastructure/mariadb-catalog.repository.js';
import { dbPool } from '../../src/shared/infrastructure/database/pool.js';

describe('Visibilidad de catálogo en tienda (activos y stock > 0)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('listStoreProducts filtra siempre por estado activo y stock disponible > 0', async () => {
    const querySpy = vi.spyOn(dbPool, 'query').mockImplementation(async (sql: unknown) => {
      const text = String(sql);
      if (text.includes('SELECT clave, valor FROM configuracion')) {
        return [
          { clave: 'tasa_bcv', valor: '922.56' },
          { clave: 'tasa_binance', valor: '1107.40' },
          { clave: 'recargo_cashea', valor: '16.0' },
          { clave: 'recargo_cashea_en_bcv', valor: '0' },
        ];
      }
      if (text.includes('SELECT COUNT(*) AS total')) {
        return [{ total: 0 }];
      }
      return [];
    });

    const repo = new MariaDbCatalogRepository();
    await repo.listStoreProducts({ sort: 'popular', page: 1, page_size: 12 });
    await repo.listStoreProducts({ sort: 'popular', in_stock: false, page: 1, page_size: 12 });

    const sqlCalls = querySpy.mock.calls.map((c) => String(c[0]));
    const countQueries = sqlCalls.filter((s) => s.includes('SELECT COUNT(*) AS total'));
    const selectQueries = sqlCalls.filter((s) => s.includes('FROM productos p') && s.includes('LIMIT ? OFFSET ?'));

    expect(countQueries).toHaveLength(2);
    expect(selectQueries).toHaveLength(2);

    for (const sql of [...countQueries, ...selectQueries]) {
      expect(sql).toContain("p.estado = 'activo'");
      expect(sql).toContain('p.stock_actual > 0');
      expect(sql).toContain('p.precio_usd > 0');
      expect(sql).toContain('GREATEST(0, p.stock_actual - COALESCE(pending_agg.reserved_qty, 0)) > 0');
    }
  });

  it('findStoreProductBySlug excluye productos inactivos o con stock disponible en cero', async () => {
    const querySpy = vi.spyOn(dbPool, 'query').mockResolvedValue([]);
    const repo = new MariaDbCatalogRepository();

    const result = await repo.findStoreProductBySlug('demo-1');
    expect(result).toBeNull();

    const detailSql = String(querySpy.mock.calls[0]?.[0] ?? '');
    expect(detailSql).toContain("p.estado = 'activo'");
    expect(detailSql).toContain('p.stock_actual > 0');
    expect(detailSql).toContain('p.precio_usd > 0');
    expect(detailSql).toContain('GREATEST(0, p.stock_actual - COALESCE(pending_agg.reserved_qty, 0)) > 0');
  });

  it('listStoreCategories contabiliza solo productos activos con stock disponible > 0', async () => {
    const querySpy = vi.spyOn(dbPool, 'query').mockResolvedValue([]);
    const repo = new MariaDbCatalogRepository();

    await repo.listStoreCategories();

    const catSql = String(querySpy.mock.calls[0]?.[0] ?? '');
    expect(catSql).toContain("p.estado = 'activo'");
    expect(catSql).toContain('p.stock_actual > 0');
    expect(catSql).toContain('p.precio_usd > 0');
    expect(catSql).toContain('pending_agg');
    expect(catSql).toContain('GREATEST(0, p.stock_actual - COALESCE(pending_agg.reserved_qty, 0)) > 0');
  });
});
