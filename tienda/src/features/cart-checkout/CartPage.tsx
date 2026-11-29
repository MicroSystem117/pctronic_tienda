import { Link } from 'react-router-dom';
import { Trash2 } from 'lucide-react';
import { resolveMediaUrl, useStoreSettings } from '../../shared/api/client';
import { useCart } from '../../shared/cart/CartContext';
import { money } from '../../shared/ui/molecules/ProductCard';

export function CartPage() {
  const {
    lines,
    selectedCount,
    selectedTotal,
    updateQty,
    toggleSelected,
    toggleAllSelected,
    remove,
    clear,
  } = useCart();
  const { data: settings } = useStoreSettings();
  const allSelected = lines.length > 0 && lines.every((l) => l.selected);

  return (
    <section className="section section--page">
      <div className="container narrow">
        <p className="eyebrow">Tu orden PC TRONIC</p>
        <h1 className="page-title">Carrito de Compras</h1>

        {lines.length === 0 ? (
          <div className="panel-card" style={{ textAlign: 'center' }}>
            <p className="muted" style={{ margin: '0 0 14px' }}>No tienes productos en tu carrito.</p>
            <Link to="/catalogo" className="btn btn--primary btn--pill">Ir al catálogo</Link>
          </div>
        ) : (
          <div className="panel-card" style={{ display: 'grid', gap: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: '0.86rem', fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={(e) => toggleAllSelected(e.target.checked)}
                />
                Seleccionar todos ({lines.length})
              </label>
              <button type="button" className="btn btn--outline btn--sm" onClick={clear}>
                Vaciar carrito
              </button>
            </div>

            <div style={{ display: 'grid', gap: 12 }}>
              {lines.map(({ lineId, product, quantity, selected, variant, selectedTalla, selectedColor }) => (
                <div key={lineId} className="drawer-line" style={{ gridTemplateColumns: 'auto 72px 1fr auto' }}>
                  <input
                    type="checkbox"
                    checked={selected}
                    onChange={() => toggleSelected(lineId)}
                    aria-label={`Seleccionar ${product.name}`}
                  />
                  <img
                    src={resolveMediaUrl(product.thumbnail_url, product.category_name)}
                    alt={product.name}
                    className="drawer-line__img"
                    style={{ width: 72, height: 56 }}
                  />
                  <div>
                    <Link to={`/producto/${encodeURIComponent(product.slug)}`} style={{ fontWeight: 700, fontSize: '0.92rem' }}>
                      {product.name}
                    </Link>
                    <div className="mono muted" style={{ fontSize: '0.75rem' }}>{variant?.sku || product.sku}</div>
                    {(selectedTalla || selectedColor || variant) && (
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '4px 0', fontSize: '0.75rem' }}>
                        {(selectedTalla || variant?.talla) && (
                          <span style={{ background: 'var(--color-bg-page)', border: '1px solid var(--color-border)', padding: '2px 8px', borderRadius: 4, color: 'var(--color-text-muted)' }}>
                            Talla: {selectedTalla || variant?.talla}
                          </span>
                        )}
                        {(selectedColor || variant?.color) && (
                          <span style={{ background: 'var(--color-bg-page)', border: '1px solid var(--color-border)', padding: '2px 8px', borderRadius: 4, color: 'var(--color-text-muted)' }}>
                            Color: {selectedColor || variant?.color}
                          </span>
                        )}
                      </div>
                    )}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 8 }}>
                      <div className="qty">
                        <button type="button" onClick={() => updateQty(lineId, quantity - 1)}>−</button>
                        <span>{quantity}</span>
                        <button type="button" onClick={() => updateQty(lineId, quantity + 1)}>+</button>
                      </div>
                      <button type="button" className="btn btn--outline btn--sm" onClick={() => remove(lineId)} aria-label="Eliminar">
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <strong className="tabular-nums">
                      {money((variant?.price && variant.price > 0 ? variant.price : product.price) * quantity, product.currency)}
                    </strong>
                  </div>
                </div>
              ))}
            </div>

            <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
              <div>
                <span className="muted" style={{ fontSize: '0.85rem' }}>Total seleccionado ({selectedCount} unidades)</span>
                <div className="tabular-nums" style={{ fontSize: '1.35rem', fontWeight: 800 }}>
                  {money(selectedTotal, settings.currency)}
                </div>
                {settings.show_bs_prices && settings.bcv_rate > 0 && (
                  <div className="price-bs" style={{ fontSize: '0.88rem' }}>
                    Bs. {new Intl.NumberFormat('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(selectedTotal * settings.bcv_rate)}
                  </div>
                )}
                {settings.show_bs_prices && settings.bcv_rate > 0 && (
                  <div className="price-bs" style={{ fontSize: '0.88rem' }}>
                    Bs. {new Intl.NumberFormat('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(selectedTotal * settings.bcv_rate)}
                  </div>
                )}
              </div>

              {selectedCount > 0 ? (
                <Link to="/checkout" className="btn btn--primary btn--pill">
                  Continuar al Checkout →
                </Link>
              ) : (
                <button type="button" className="btn btn--primary btn--pill" disabled>
                  Selecciona al menos 1 producto
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
