import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Heart, Palette, Ruler, ShoppingCart } from 'lucide-react';
import { resolveMediaUrl, storeApi, useStoreSettings } from '../../shared/api/client';
import type { ProductDetail, ProductVariant } from '../../shared/api/contracts';
import { getMockProductDetail } from '../../shared/api/mock-data';
import { useCart } from '../../shared/cart/CartContext';
import { useWishlist } from '../../shared/cart/WishlistContext';
import { money } from '../../shared/ui/molecules/ProductCard';

export function ProductDetailPage() {
  const { slug = '' } = useParams();
  const { data: settings } = useStoreSettings();
  const { add } = useCart();
  const { has, toggle } = useWishlist();
  const navigate = useNavigate();

  const [product, setProduct] = useState<ProductDetail | null>(null);
  const [selectedVariant, setSelectedVariant] = useState<ProductVariant | null>(null);
  const [selectedColor, setSelectedColor] = useState<string>('');
  const [selectedTalla, setSelectedTalla] = useState<string>('');
  const [qty, setQty] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    storeApi
      .productBySlug(slug)
      .then((p) => {
        if (cancelled) return;
        setProduct(p);
        const firstVar = p.variants[0] ?? null;
        setSelectedVariant(firstVar);
        if (firstVar) {
          setSelectedColor(firstVar.color || '');
          setSelectedTalla(firstVar.talla || '');
        } else {
          setSelectedColor(p.color ? p.color.split(',')[0].trim() : '');
          setSelectedTalla(p.talla ? p.talla.split(',')[0].trim() : '');
        }
      })
      .catch((err) => {
        if (cancelled) return;
        const fallback = getMockProductDetail(slug);
        if (fallback) {
          setProduct(fallback);
          setSelectedVariant(null);
        } else {
          setError(err instanceof Error ? err.message : 'Producto no encontrado');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  // Lista única de colores disponibles en las variantes o en el producto base
  const availableColors = useMemo(() => {
    if (!product) return [];
    if (product.variants.length > 0) {
      const set = new Set<string>();
      product.variants.forEach((v) => {
        if (v.color && v.color.trim()) set.add(v.color.trim());
      });
      return Array.from(set);
    }
    if (product.color) {
      return product.color.split(',').map((c) => c.trim()).filter(Boolean);
    }
    return [];
  }, [product]);

  // Lista única de tallas disponibles en las variantes o en el producto base
  const availableTallas = useMemo(() => {
    if (!product) return [];
    if (product.variants.length > 0) {
      const set = new Set<string>();
      product.variants.forEach((v) => {
        if (v.talla && v.talla.trim()) set.add(v.talla.trim());
      });
      return Array.from(set);
    }
    if (product.talla) {
      return product.talla.split(',').map((t) => t.trim()).filter(Boolean);
    }
    return [];
  }, [product]);

  // Manejar selección de color
  const handleSelectColor = (color: string) => {
    setSelectedColor(color);
    if (!product || product.variants.length === 0) return;

    // Buscar variante con este color y la talla actual
    let match = product.variants.find((v) => v.color === color && v.talla === selectedTalla);
    if (!match) {
      // Buscar primera variante disponible con este color
      match = product.variants.find((v) => v.color === color && v.stock > 0) ||
              product.variants.find((v) => v.color === color);
      if (match && match.talla) {
        setSelectedTalla(match.talla);
      }
    }
    if (match) setSelectedVariant(match);
  };

  // Manejar selección de talla
  const handleSelectTalla = (talla: string) => {
    setSelectedTalla(talla);
    if (!product || product.variants.length === 0) return;

    // Buscar variante con esta talla y el color actual
    let match = product.variants.find((v) => v.talla === talla && v.color === selectedColor);
    if (!match) {
      // Buscar primera variante disponible con esta talla
      match = product.variants.find((v) => v.talla === talla && v.stock > 0) ||
              product.variants.find((v) => v.talla === talla);
      if (match && match.color) {
        setSelectedColor(match.color);
      }
    }
    if (match) setSelectedVariant(match);
  };

  // Manejar selección directa de variante
  const handleSelectDirectVariant = (v: ProductVariant) => {
    setSelectedVariant(v);
    if (v.color) setSelectedColor(v.color);
    if (v.talla) setSelectedTalla(v.talla);
  };

  if (loading) {
    return (
      <section className="section section--page">
        <div className="container">
          <div className="skeleton" style={{ minHeight: 380 }} />
        </div>
      </section>
    );
  }

  if (error || !product) {
    return (
      <section className="section section--page">
        <div className="container">
          <div className="panel-card">
            <h1 className="page-title">Producto no disponible</h1>
            <p className="muted">{error ?? 'No encontramos este producto.'}</p>
            <Link to="/catalogo" className="btn btn--primary">Volver al catálogo</Link>
          </div>
        </div>
      </section>
    );
  }

  const activePrice = selectedVariant?.price && selectedVariant.price > 0 ? selectedVariant.price : product.price;
  const activeStock = selectedVariant ? selectedVariant.stock : product.stock_quantity;
  const available = activeStock > 0;
  const wished = has(product.product_id);
  const imgUrl = resolveMediaUrl(product.images[0]?.image_url ?? product.thumbnail_url, product.category_name);

  const handleAdd = (goCheckout = false) => {
    add(
      { ...product, price: activePrice, stock_quantity: activeStock, in_stock: available },
      qty,
      selectedVariant,
      selectedTalla || selectedVariant?.talla || product.talla || null,
      selectedColor || selectedVariant?.color || product.color || null,
    );
    if (goCheckout) navigate('/checkout');
  };

  return (
    <section className="section section--page">
      <div className="container">
        <Link to="/catalogo" className="link-arrow" style={{ marginBottom: 16 }}>
          <ArrowLeft size={14} /> Volver al catálogo
        </Link>

        <div className="pdp-grid">
          <div className="pdp-media">
            <img src={imgUrl} alt={product.name} />
          </div>

          <div className="panel-card">
            <p className="eyebrow">{product.category_name}</p>
            <h1 className="page-title" style={{ marginBottom: 8 }}>{product.name}</h1>
            <p className="mono muted" style={{ fontSize: '0.8rem', margin: '0 0 16px' }}>
              SKU: {selectedVariant?.sku || product.sku}
              {product.brand && product.brand !== product.color ? ` · Marca: ${product.brand}` : ''}
            </p>

            <div style={{ padding: '14px 16px', background: 'var(--color-bg-page)', borderRadius: 10, border: '1px solid var(--color-border)', marginBottom: 16 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <p className="price" style={{ fontSize: '1.75rem', margin: 0 }}>
                  {money(activePrice, product.currency)}
                  {product.compare_at_price && <s>{money(product.compare_at_price, product.currency)}</s>}
                </p>
                {settings?.show_bs_prices && (settings.bcv_rate ?? 0) > 0 && (
                  <span className="price-bs" style={{ fontSize: '1.1rem', fontWeight: 700 }}>
                    Bs. {new Intl.NumberFormat('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(activePrice * settings.bcv_rate)}
                  </span>
                )}
              </div>
              {settings?.cashea_active && (
                <div style={{ marginTop: 8, fontSize: '0.82rem', color: 'var(--color-text-muted)', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ background: '#FEF3C7', color: '#92400E', fontSize: '0.72rem', fontWeight: 800, padding: '2px 8px', borderRadius: 4 }}>
                    ⚡ CASHEA DISPONIBLE
                  </span>
                  <span>Pagando con Cashea a tasa oficial</span>
                </div>
              )}
            </div>

            {product.description && <p style={{ margin: '0 0 16px', color: 'var(--color-text)' }}>{product.description}</p>}

            {/* Selector de Colores */}
            {availableColors.length > 0 && (
              <div style={{ marginBottom: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                  <label style={{ fontSize: '0.84rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <Palette size={14} style={{ color: '#ef4444' }} /> Color disponible:
                  </label>
                  {selectedColor && (
                    <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--color-brand-primary)' }}>
                      {selectedColor}
                    </span>
                  )}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {availableColors.map((color) => {
                    const isSelected = selectedColor.toLowerCase() === color.toLowerCase();
                    return (
                      <button
                        key={color}
                        type="button"
                        onClick={() => handleSelectColor(color)}
                        className={`btn btn--sm ${isSelected ? 'btn--primary' : 'btn--outline'}`}
                        style={{
                          borderRadius: 8,
                          padding: '6px 14px',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                          fontWeight: isSelected ? 700 : 500,
                        }}
                      >
                        {isSelected && <Check size={13} />}
                        {color}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Selector de Tallas */}
            {availableTallas.length > 0 && (
              <div style={{ marginBottom: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                  <label style={{ fontSize: '0.84rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <Ruler size={14} style={{ color: 'var(--color-brand-primary)' }} /> Talla / Medida:
                  </label>
                  {selectedTalla && (
                    <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--color-brand-primary)' }}>
                      Talla {selectedTalla}
                    </span>
                  )}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {availableTallas.map((talla) => {
                    const isSelected = selectedTalla.toLowerCase() === talla.toLowerCase();
                    // Verificar si existe stock para esta talla en el color actual
                    const matchingVariant = product.variants.find(
                      (v) => v.talla.toLowerCase() === talla.toLowerCase() &&
                             (!selectedColor || v.color.toLowerCase() === selectedColor.toLowerCase()),
                    );
                    const isOutOfStock = matchingVariant ? matchingVariant.stock <= 0 : false;

                    return (
                      <button
                        key={talla}
                        type="button"
                        onClick={() => handleSelectTalla(talla)}
                        disabled={isOutOfStock}
                        className={`btn btn--sm ${isSelected ? 'btn--primary' : 'btn--outline'}`}
                        style={{
                          minWidth: 44,
                          borderRadius: 8,
                          padding: '6px 12px',
                          fontWeight: isSelected ? 700 : 500,
                          opacity: isOutOfStock ? 0.4 : 1,
                          textDecoration: isOutOfStock ? 'line-through' : 'none',
                        }}
                        title={isOutOfStock ? 'Agotado en este color' : `Seleccionar talla ${talla}`}
                      >
                        {talla}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Resumen de Combinación Seleccionada si hay variantes con stock detallado */}
            {product.variants.length > 1 && (
              <div style={{ marginBottom: 16 }}>
                <p style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--color-text-muted)', margin: '0 0 6px' }}>
                  Todas las combinaciones en inventario:
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {product.variants.map((v) => {
                    const isActive = selectedVariant?.variant_id === v.variant_id;
                    const hasStock = v.stock > 0;
                    return (
                      <button
                        key={v.variant_id}
                        type="button"
                        onClick={() => handleSelectDirectVariant(v)}
                        style={{
                          fontSize: '0.75rem',
                          padding: '4px 10px',
                          borderRadius: 6,
                          border: isActive ? '2px solid var(--color-brand-primary)' : '1px solid var(--color-border)',
                          background: isActive ? 'var(--color-brand-soft, #eff6ff)' : 'var(--color-surface)',
                          color: isActive ? 'var(--color-brand-primary)' : 'var(--color-text)',
                          fontWeight: isActive ? 700 : 500,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                        }}
                      >
                        <span>{[v.color, v.talla ? `Talla ${v.talla}` : ''].filter(Boolean).join(' · ')}</span>
                        <span style={{ color: hasStock ? 'var(--color-success)' : 'var(--color-danger)', fontWeight: 700 }}>
                          ({v.stock})
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12, marginBottom: 16 }}>
              <div className="qty">
                <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="Menos">−</button>
                <span>{qty}</span>
                <button type="button" onClick={() => setQty((q) => Math.min(Math.max(1, activeStock), q + 1))} aria-label="Más">+</button>
              </div>
              <span className="tabular-nums" style={{ fontSize: '0.85rem', fontWeight: 600, color: available ? 'var(--color-success)' : 'var(--color-danger)' }}>
                {available ? `${activeStock} disponibles en inventario` : 'Agotado'}
                {selectedVariant && (selectedVariant.talla || selectedVariant.color) && (
                  <span style={{ fontWeight: 400, marginLeft: 6, color: 'var(--color-text-muted)' }}>
                    ({[selectedVariant.color, selectedVariant.talla ? `Talla ${selectedVariant.talla}` : ''].filter(Boolean).join(' · ')})
                  </span>
                )}
              </span>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              <button type="button" className="btn btn--primary btn--pill" disabled={!available} onClick={() => handleAdd(false)}>
                <ShoppingCart size={16} /> Agregar al carrito
              </button>
              <button type="button" className="btn btn--dark btn--pill" disabled={!available} onClick={() => handleAdd(true)}>
                Comprar ahora
              </button>
              <button
                type="button"
                className="btn btn--outline btn--pill"
                onClick={() => toggle(product)}
                aria-pressed={wished}
              >
                <Heart size={16} fill={wished ? 'var(--color-accent-deals)' : 'none'} color={wished ? 'var(--color-accent-deals)' : 'currentColor'} />
                {wished ? 'Guardado' : 'Favorito'}
              </button>
            </div>

            <table className="specs-table">
              <tbody>
                {Object.entries(product.specs).map(([k, v]) => (
                  <tr key={k}>
                    <th>{k}</th>
                    <td>{v}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}
