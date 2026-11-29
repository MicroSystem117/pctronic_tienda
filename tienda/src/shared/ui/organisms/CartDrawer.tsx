import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ShoppingBag, Trash2, X } from 'lucide-react';
import { resolveMediaUrl, useStoreSettings } from '../../api/client';
import { useCart } from '../../cart/CartContext';
import { money } from '../molecules/ProductCard';

export function CartDrawer() {
  const {
    lines,
    selectedCount,
    selectedTotal,
    open,
    setOpen,
    updateQty,
    toggleSelected,
    remove,
  } = useCart();
  const { data: settings } = useStoreSettings();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  return (
    <div className={`drawer ${open ? 'is-open' : ''}`} role="dialog" aria-modal="true" aria-label="Carrito de compras">
      <div className="drawer__backdrop" onClick={() => setOpen(false)} />
      <aside className="drawer__panel">
        <div className="drawer__head">
          <h2 style={{ fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: 8 }}>
            <ShoppingBag size={18} /> Tu Carrito ({selectedCount})
          </h2>
          <button
            type="button"
            className="btn btn--outline btn--sm"
            onClick={() => setOpen(false)}
            aria-label="Cerrar carrito"
          >
            <X size={16} />
          </button>
        </div>

        <div className="drawer__body">
          {lines.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '2rem 1rem' }}>
              <p className="muted">Tu carrito está vacío.</p>
              <Link to="/catalogo" className="btn btn--primary btn--sm" onClick={() => setOpen(false)}>
                Explorar catálogo
              </Link>
            </div>
          ) : (
            lines.map(({ lineId, product, quantity, selected, variant, selectedTalla, selectedColor }) => (
              <div key={lineId} className="drawer-line">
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
                />
                <div style={{ minWidth: 0 }}>
                  <strong style={{ fontSize: '0.84rem', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {product.name}
                  </strong>
                  {(selectedTalla || selectedColor || variant) && (
                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', margin: '2px 0 4px', fontSize: '0.72rem' }}>
                      {(selectedTalla || variant?.talla) && (
                        <span style={{ background: 'var(--color-bg-page)', border: '1px solid var(--color-border)', padding: '1px 5px', borderRadius: 4, color: 'var(--color-text-muted)' }}>
                          Talla: {selectedTalla || variant?.talla}
                        </span>
                      )}
                      {(selectedColor || variant?.color) && (
                        <span style={{ background: 'var(--color-bg-page)', border: '1px solid var(--color-border)', padding: '1px 5px', borderRadius: 4, color: 'var(--color-text-muted)' }}>
                          Color: {selectedColor || variant?.color}
                        </span>
                      )}
                    </div>
                  )}
                  <div className="tabular-nums" style={{ fontSize: '0.82rem', color: 'var(--color-brand-primary)', fontWeight: 700 }}>
                    {money((variant?.price && variant.price > 0 ? variant.price : product.price) * quantity, product.currency)}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 }}>
                    <div className="qty">
                      <button type="button" onClick={() => updateQty(lineId, quantity - 1)} aria-label="Disminuir cantidad">−</button>
                      <span>{quantity}</span>
                      <button type="button" onClick={() => updateQty(lineId, quantity + 1)} aria-label="Aumentar cantidad">+</button>
                    </div>
                    <button
                      type="button"
                      className="btn btn--outline btn--sm"
                      onClick={() => remove(lineId)}
                      aria-label={`Quitar ${product.name}`}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {lines.length > 0 && (
          <div className="drawer__foot">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <span className="muted" style={{ fontSize: '0.86rem' }}>Subtotal seleccionado</span>
              <div style={{ textAlign: 'right' }}>
                <strong className="tabular-nums" style={{ fontSize: '1.1rem' }}>
                  {money(selectedTotal, settings.currency)}
                </strong>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <Link to="/carrito" className="btn btn--outline" onClick={() => setOpen(false)}>
                Ver carrito
              </Link>
              <Link
                to="/checkout"
                className="btn btn--primary"
                onClick={() => setOpen(false)}
                aria-disabled={selectedCount === 0}
              >
                Pagar ahora
              </Link>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
