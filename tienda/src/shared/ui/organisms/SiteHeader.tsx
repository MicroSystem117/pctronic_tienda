import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  Heart,
  Loader2,
  Menu,
  PackageSearch,
  Search,
  ShieldCheck,
  ShoppingCart,
  User,
  X,
} from 'lucide-react';
import { resolveMediaUrl, storeApi, useCategories, useStoreSettings } from '../../api/client';
import type { StoreProductSummary } from '../../api/contracts';
import { useCustomerAuth } from '../../auth/CustomerAuthContext';
import { useCart } from '../../cart/CartContext';
import { useWishlist } from '../../cart/WishlistContext';
import { money } from '../molecules/ProductCard';
import { PcTronicLogo } from '../atoms/PcTronicLogo';

export function SiteHeader() {
  const { count, setOpen } = useCart();
  const { count: wishCount } = useWishlist();
  const { user } = useCustomerAuth();
  const { data: categories } = useCategories();
  const { data: settings } = useStoreSettings();
  const navigate = useNavigate();

  const [searchTerm, setSearchTerm] = useState('');
  const [catsOpen, setCatsOpen] = useState(false);
  const [liveResults, setLiveResults] = useState<readonly StoreProductSummary[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);

  const searchContainerRef = useRef<HTMLFormElement>(null);

  // Debounced live search
  useEffect(() => {
    const q = searchTerm.trim();
    if (q.length < 2) {
      setLiveResults([]);
      setIsSearching(false);
      setShowDropdown(false);
      return;
    }

    setIsSearching(true);
    setShowDropdown(true);

    const timer = setTimeout(() => {
      storeApi
        .products(`?q=${encodeURIComponent(q)}&page_size=6`)
        .then((res) => {
          setLiveResults(res.items);
        })
        .catch(() => {
          setLiveResults([]);
        })
        .finally(() => {
          setIsSearching(false);
        });
    }, 280);

    return () => clearTimeout(timer);
  }, [searchTerm]);

  // Click outside listener to close search dropdown
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    setShowDropdown(false);
    const q = searchTerm.trim();
    navigate(q ? `/catalogo?q=${encodeURIComponent(q)}` : '/catalogo');
  };

  const handleSelectProduct = (slug: string) => {
    setShowDropdown(false);
    setSearchTerm('');
    navigate(`/producto/${encodeURIComponent(slug)}`);
  };

  return (
    <>
      <div className="topbar">
        <div className="container topbar__inner">
          <div className="topbar__left">
            <span>Envíos y retiro en tienda {settings.company_name}</span>
            <span className="topbar__sep">|</span>
            <span>Equipos con garantía directa</span>
            <span className="topbar__sep">|</span>
            <span className="topbar__rate">
              <ShieldCheck size={13} /> Respaldo SVA en tiempo real
            </span>
          </div>
          <div className="topbar__right">
            <span className="tabular-nums">RIF: {settings.company_rif}</span>
            <span className="topbar__sep">|</span>
            <Link to="/mis-pedidos" className="topbar__link">
              <PackageSearch size={13} /> Rastrear Pedido
            </Link>
          </div>
        </div>
      </div>

      <header className="site-header">
        <div className="container header-main">
          <Link to="/" className="brand" aria-label="PC TRONIC, inicio">
            <PcTronicLogo />
          </Link>

          <form
            ref={searchContainerRef}
            className="header-search"
            onSubmit={handleSearch}
            role="search"
            style={{ position: 'relative' }}
          >
            <span className="header-search__icon" aria-hidden="true">
              {isSearching ? <Loader2 size={17} className="spin" style={{ animation: 'spin 1s linear infinite' }} /> : <Search size={17} />}
            </span>
            <input
              type="search"
              placeholder="Buscar laptops, zapatos, accesorios, SKU..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onFocus={() => {
                if (searchTerm.trim().length >= 2) setShowDropdown(true);
              }}
              aria-label="Buscar productos"
              autoComplete="off"
            />
            {searchTerm.trim().length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  setShowDropdown(false);
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  padding: '0 8px',
                  cursor: 'pointer',
                  color: 'var(--color-text-muted)',
                }}
                aria-label="Limpiar búsqueda"
              >
                <X size={15} />
              </button>
            )}
            <button type="submit" className="header-search__btn" aria-label="Buscar">
              <Search size={17} />
            </button>

            {/* Dropdown Live Search */}
            {showDropdown && searchTerm.trim().length >= 2 && (
              <div
                style={{
                  position: 'absolute',
                  top: 'calc(100% + 8px)',
                  left: 0,
                  right: 0,
                  background: 'var(--color-surface, #ffffff)',
                  border: '1px solid var(--color-border)',
                  borderRadius: 12,
                  boxShadow: '0 12px 28px -4px rgba(0, 0, 0, 0.18)',
                  zIndex: 200,
                  maxHeight: 420,
                  overflowY: 'auto',
                }}
              >
                {liveResults.length > 0 ? (
                  <>
                    <div style={{ padding: '8px 12px', fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', borderBottom: '1px solid var(--color-border)', background: 'var(--color-bg-page)' }}>
                      Resultados encontrados ({liveResults.length})
                    </div>
                    {liveResults.map((p) => {
                      const img = resolveMediaUrl(p.thumbnail_url, p.category_name);
                      return (
                        <div
                          key={p.product_id}
                          onClick={() => handleSelectProduct(p.slug)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 12,
                            padding: '10px 14px',
                            cursor: 'pointer',
                            borderBottom: '1px solid var(--color-border)',
                            transition: 'background 0.15s ease',
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.background = 'var(--color-bg-page, #f8fafc)';
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.background = 'transparent';
                          }}
                        >
                          <img
                            src={img}
                            alt={p.name}
                            style={{
                              width: 44,
                              height: 44,
                              objectFit: 'contain',
                              borderRadius: 6,
                              background: '#fff',
                              border: '1px solid var(--color-border)',
                              flexShrink: 0,
                            }}
                          />
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontSize: '0.86rem', fontWeight: 600, color: 'var(--color-text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {p.name}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.74rem', color: 'var(--color-text-muted)' }}>
                              <span>SKU: {p.sku}</span>
                              {(p.talla || p.color) && (
                                <>
                                  <span>·</span>
                                  <span style={{ color: 'var(--color-brand-primary)', fontWeight: 600 }}>
                                    {[p.color, p.talla ? `Talla ${p.talla}` : ''].filter(Boolean).join(' · ')}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                          <div style={{ textAlign: 'right', flexShrink: 0 }}>
                            <div style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--color-text)' }}>
                              {money(p.price, p.currency)}
                            </div>
                            {settings?.show_bs_prices && (settings.bcv_rate ?? 0) > 0 && (
                              <div style={{ fontSize: '0.72rem', color: 'var(--color-text-muted)', fontWeight: 600 }}>
                                Bs. {(p.price * settings.bcv_rate).toFixed(2)}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                    <div
                      onClick={handleSearch}
                      style={{
                        padding: '10px 14px',
                        fontSize: '0.82rem',
                        fontWeight: 600,
                        color: 'var(--color-brand-primary)',
                        textAlign: 'center',
                        cursor: 'pointer',
                        background: 'var(--color-bg-page)',
                      }}
                    >
                      Ver todos los resultados para "{searchTerm}" →
                    </div>
                  </>
                ) : isSearching ? (
                  <div style={{ padding: '24px 16px', textAlign: 'center', fontSize: '0.85rem', color: 'var(--color-text-muted)' }}>
                    Buscando productos...
                  </div>
                ) : (
                  <div style={{ padding: '24px 16px', textAlign: 'center', fontSize: '0.85rem', color: 'var(--color-text-muted)' }}>
                    No se encontraron productos para "<strong>{searchTerm}</strong>".
                  </div>
                )}
              </div>
            )}
          </form>

          <div className="header-actions">
            <Link to="/mi-cuenta" className="header-action" aria-label="Mi cuenta">
              <User size={19} />
              <span className="header-action__label">
                <small>{user ? 'Hola' : 'Iniciar sesión'}</small>
                {user ? user.full_name.split(' ')[0] : 'Mi Cuenta'}
              </span>
            </Link>

            <Link to="/favoritos" className="header-action" aria-label={`Favoritos (${wishCount})`}>
              <span className="header-action__icon">
                <Heart size={19} />
                {wishCount > 0 && <span className="header-badge">{wishCount}</span>}
              </span>
              <span className="header-action__label">
                <small>Lista</small>
                Favoritos
              </span>
            </Link>

            <button
              type="button"
              className="header-action"
              onClick={() => setOpen(true)}
              aria-label={`Abrir carrito (${count})`}
            >
              <span className="header-action__icon">
                <ShoppingCart size={19} />
                <span className="header-badge">{count}</span>
              </span>
              <span className="header-action__label">
                <small>Tu orden</small>
                Carrito
              </span>
            </button>
          </div>
        </div>

        <nav className="catnav" aria-label="Categorías principales">
          <div className="container catnav__inner">
            <button
              type="button"
              className="catnav__trigger"
              aria-expanded={catsOpen}
              onClick={() => setCatsOpen((o) => !o)}
            >
              <Menu size={16} />
              Todas las Categorías
              <ChevronDown size={14} />
            </button>

            <div className="catnav__list">
              <Link to="/catalogo">Catálogo</Link>
              {categories.slice(0, 6).map((cat) => (
                <Link
                  key={cat.category_id}
                  to={`/catalogo?categoria=${encodeURIComponent(cat.slug)}`}
                >
                  {cat.name}
                </Link>
              ))}
              <Link to="/catalogo?sort=bestsellers" className="is-deals">
                Ofertas
              </Link>
            </div>
          </div>

          <div className={`catnav__dropdown ${catsOpen ? 'is-open' : ''}`}>
            {categories.map((cat) => (
              <Link
                key={cat.category_id}
                to={`/catalogo?categoria=${encodeURIComponent(cat.slug)}`}
                onClick={() => setCatsOpen(false)}
              >
                <span>{cat.name}</span>
                <small>{cat.active_products_count}</small>
              </Link>
            ))}
          </div>
        </nav>
      </header>
    </>
  );
}
