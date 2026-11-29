import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  Heart,
  Palette,
  Ruler,
  ShoppingCart,
  Sparkles,
  Zap,
} from 'lucide-react';
import { resolveMediaUrl, storeApi, useStoreSettings } from '../../shared/api/client';
import type { ProductDetail, ProductVariant, StoreProductSummary } from '../../shared/api/contracts';
import { getMockProductDetail } from '../../shared/api/mock-data';
import { useCart } from '../../shared/cart/CartContext';
import { useWishlist } from '../../shared/cart/WishlistContext';
import { ProductCard, money } from '../../shared/ui/molecules/ProductCard';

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
  const [activeImgIndex, setActiveImgIndex] = useState(0);
  const [qty, setQty] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Productos relacionados
  const [relatedProducts, setRelatedProducts] = useState<readonly StoreProductSummary[]>([]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setActiveImgIndex(0);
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

        // Cargar productos relacionados por categoría
        if (p.category_id) {
          storeApi
            .products(`?page_size=5&category_slug=${encodeURIComponent(p.category_name.toLowerCase())}`)
            .then((res) => {
              if (!cancelled) {
                setRelatedProducts(res.items.filter((item) => item.product_id !== p.product_id).slice(0, 4));
              }
            })
            .catch(() => {});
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

  // Lista única de colores disponibles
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

  // Lista única de tallas disponibles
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

  const handleSelectColor = (color: string) => {
    setSelectedColor(color);
    if (!product || product.variants.length === 0) return;
    let match = product.variants.find((v) => v.color === color && v.talla === selectedTalla);
    if (!match) {
      match = product.variants.find((v) => v.color === color && v.stock > 0) ||
              product.variants.find((v) => v.color === color);
      if (match && match.talla) setSelectedTalla(match.talla);
    }
    if (match) setSelectedVariant(match);
  };

  const handleSelectTalla = (talla: string) => {
    setSelectedTalla(talla);
    if (!product || product.variants.length === 0) return;
    let match = product.variants.find((v) => v.talla === talla && v.color === selectedColor);
    if (!match) {
      match = product.variants.find((v) => v.talla === talla && v.stock > 0) ||
              product.variants.find((v) => v.talla === talla);
      if (match && match.color) setSelectedColor(match.color);
    }
    if (match) setSelectedVariant(match);
  };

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

  // Galería de imágenes (si el producto tiene múltiples imágenes o una sola)
  const galleryImages = product.images.length > 0 ? product.images : [
    {
      product_image_id: 1,
      image_url: product.thumbnail_url ?? '',
      image_alt: product.name,
      display_order: 1,
      is_primary: true,
    },
  ];
  const currentImgUrl = resolveMediaUrl(
    galleryImages[activeImgIndex]?.image_url ?? product.thumbnail_url,
    product.category_name,
  );

  // Cálculos de Cashea
  const casheaInitial = activePrice * 0.40;
  const casheaRemaining = activePrice * 0.60;
  const casheaInstallment = casheaRemaining / 3;

  const handleAdd = (goCheckout = false) => {
    const finalTalla = selectedTalla || selectedVariant?.talla || product.talla || null;
    const finalColor = selectedColor || selectedVariant?.color || product.color || null;

    add(
      { ...product, price: activePrice, stock_quantity: activeStock, in_stock: available },
      qty,
      selectedVariant,
      finalTalla,
      finalColor,
    );

    if (goCheckout) {
      navigate('/checkout');
    } else {
      const details = [finalColor, finalTalla ? `Talla ${finalTalla}` : ''].filter(Boolean).join(' · ');
      setToastMessage(`¡Agregado al carrito: ${product.name}${details ? ` (${details})` : ''}!`);
      setTimeout(() => setToastMessage(null), 3500);
    }
  };

  return (
    <section className="section section--page">
      <div className="container">
        <Link to="/catalogo" className="link-arrow" style={{ marginBottom: 16 }}>
          <ArrowLeft size={14} /> Volver al catálogo
        </Link>

        <div className="pdp-grid">
          {/* Galería Interactiva con Miniaturas */}
          <div className="pdp-media" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ position: 'relative', overflow: 'hidden', borderRadius: 12, background: 'var(--color-surface, #fff)', border: '1px solid var(--color-border)', display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 340 }}>
              <img
                src={currentImgUrl}
                alt={product.name}
                style={{ width: '100%', maxHeight: 420, objectFit: 'contain', transition: 'transform 0.25s ease' }}
              />
              <span className={`prod-card__stock ${!available ? 'is-out' : activeStock <= 5 ? 'is-low' : ''}`} style={{ position: 'absolute', top: 12, right: 12 }}>
                {available ? `Stock: ${activeStock}` : 'Agotado'}
              </span>
            </div>

            {galleryImages.length > 1 && (
              <div style={{ display: 'flex', gap: 8, overflowX: 'auto', padding: '4px 0' }}>
                {galleryImages.map((img, idx) => {
                  const thumb = resolveMediaUrl(img.image_url, product.category_name);
                  const isSelected = activeImgIndex === idx;
                  return (
                    <button
                      key={img.product_image_id || idx}
                      type="button"
                      onClick={() => setActiveImgIndex(idx)}
                      style={{
                        width: 60,
                        height: 60,
                        borderRadius: 8,
                        border: isSelected ? '2px solid var(--color-brand-primary)' : '1px solid var(--color-border)',
                        padding: 2,
                        background: '#fff',
                        cursor: 'pointer',
                        overflow: 'hidden',
                        opacity: isSelected ? 1 : 0.65,
                        transition: 'all 0.15s ease',
                      }}
                    >
                      <img src={thumb} alt={img.image_alt || product.name} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="panel-card">
            <p className="eyebrow">{product.category_name}</p>
            <h1 className="page-title" style={{ marginBottom: 8 }}>{product.name}</h1>
            <p className="mono muted" style={{ fontSize: '0.8rem', margin: '0 0 16px' }}>
              SKU: {selectedVariant?.sku || product.sku}
              {product.brand && product.brand !== product.color ? ` · Marca: ${product.brand}` : ''}
            </p>

            {/* Caja de Precio y Conversión */}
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

              {/* Calculadora Interactiva de Cuotas Cashea */}
              {settings?.cashea_active && (
                <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--color-border)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: '#FEF3C7', color: '#92400E', fontSize: '0.74rem', fontWeight: 800, padding: '3px 8px', borderRadius: 5 }}>
                      <Zap size={12} className="text-warning" /> PAGA EN CUOTAS CON CASHEA
                    </span>
                    <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#166534', background: '#DCFCE7', padding: '2px 6px', borderRadius: 4 }}>
                      0% Interés · Tasa BCV
                    </span>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, background: '#fff', padding: '10px 12px', borderRadius: 8, border: '1px solid #fde68a' }}>
                    <div>
                      <span style={{ fontSize: '0.72rem', color: 'var(--color-text-muted)', display: 'block' }}>Inicial hoy (40%):</span>
                      <strong style={{ fontSize: '0.95rem', color: '#92400E' }}>{money(casheaInitial, product.currency)}</strong>
                      {settings.bcv_rate > 0 && (
                        <div style={{ fontSize: '0.7rem', color: 'var(--color-text-muted)' }}>
                          Bs. {(casheaInitial * settings.bcv_rate).toFixed(2)}
                        </div>
                      )}
                    </div>
                    <div>
                      <span style={{ fontSize: '0.72rem', color: 'var(--color-text-muted)', display: 'block' }}>3 cuotas quincenales de:</span>
                      <strong style={{ fontSize: '0.95rem', color: '#1e40af' }}>{money(casheaInstallment, product.currency)}</strong>
                      {settings.bcv_rate > 0 && (
                        <div style={{ fontSize: '0.7rem', color: 'var(--color-text-muted)' }}>
                          Bs. {(casheaInstallment * settings.bcv_rate).toFixed(2)}
                        </div>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 8, fontSize: '0.72rem', color: 'var(--color-text-muted)' }}>
                    <Calendar size={12} />
                    <span>Cronograma: Cuota 1 en 14 días · Cuota 2 en 28 días · Cuota 3 en 42 días</span>
                  </div>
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

            {/* Combinaciones Rápidas */}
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

        {/* Productos Relacionados */}
        {relatedProducts.length > 0 && (
          <div style={{ marginTop: 48, paddingTop: 32, borderTop: '1px solid var(--color-border)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
              <div>
                <span className="eyebrow" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Sparkles size={13} /> Recomendados para ti
                </span>
                <h2 style={{ fontSize: '1.35rem', fontWeight: 800, margin: '4px 0 0' }}>
                  Productos Relacionados
                </h2>
              </div>
              <Link to={`/catalogo?categoria=${encodeURIComponent(product.category_name.toLowerCase())}`} className="link-arrow">
                Ver más de {product.category_name} →
              </Link>
            </div>
            <div className="grid-prods">
              {relatedProducts.map((p) => (
                <ProductCard key={p.product_id} product={p} />
              ))}
            </div>
          </div>
        )}

        {/* Toast Notificación flotante al agregar al carrito */}
        {toastMessage && (
          <div
            style={{
              position: 'fixed',
              bottom: 24,
              right: 24,
              zIndex: 1000,
              background: '#09090b',
              color: '#ffffff',
              padding: '12px 20px',
              borderRadius: 12,
              boxShadow: '0 12px 30px rgba(0,0,0,0.25)',
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              fontSize: '0.86rem',
              fontWeight: 600,
              animation: 'slideUp 0.25s ease-out',
            }}
          >
            <CheckCircle2 size={18} style={{ color: '#22c55e', flexShrink: 0 }} />
            <span>{toastMessage}</span>
            <button
              type="button"
              onClick={() => navigate('/carrito')}
              style={{
                background: 'var(--color-brand-primary, #2563eb)',
                color: '#fff',
                border: 'none',
                padding: '4px 10px',
                borderRadius: 6,
                fontWeight: 700,
                fontSize: '0.78rem',
                cursor: 'pointer',
                marginLeft: 6,
              }}
            >
              Ver Carrito
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
