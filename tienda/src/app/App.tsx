import { Suspense, lazy, useEffect } from 'react';
import { Link, Route, Routes, useLocation } from 'react-router-dom';
import { CustomerAuthProvider } from '../shared/auth/CustomerAuthContext';
import { CartProvider } from '../shared/cart/CartContext';
import { WishlistProvider } from '../shared/cart/WishlistContext';
import { CartDrawer } from '../shared/ui/organisms/CartDrawer';
import { SiteFooter } from '../shared/ui/organisms/SiteFooter';
import { SiteHeader } from '../shared/ui/organisms/SiteHeader';

// Code-splitting por rutas para máxima velocidad en VPS y conexiones móviles
const HomePage = lazy(() => import('../features/home/HomePage').then((m) => ({ default: m.HomePage })));
const CatalogPage = lazy(() => import('../features/catalog/CatalogPage').then((m) => ({ default: m.CatalogPage })));
const CategoriesPage = lazy(() => import('../features/categories/CategoriesPage').then((m) => ({ default: m.CategoriesPage })));
const ProductDetailPage = lazy(() => import('../features/product-detail/ProductDetailPage').then((m) => ({ default: m.ProductDetailPage })));
const WishlistPage = lazy(() => import('../features/catalog/WishlistPage').then((m) => ({ default: m.WishlistPage })));
const CartPage = lazy(() => import('../features/cart-checkout/CartPage').then((m) => ({ default: m.CartPage })));
const CheckoutPage = lazy(() => import('../features/cart-checkout/CheckoutPage').then((m) => ({ default: m.CheckoutPage })));
const OrderTrackingPage = lazy(() => import('../features/orders/OrderTrackingPage').then((m) => ({ default: m.OrderTrackingPage })));
const CustomerAccountPage = lazy(() => import('../features/account/CustomerAccountPage').then((m) => ({ default: m.CustomerAccountPage })));

function PageSkeleton() {
  return (
    <div className="section section--page" aria-busy="true" aria-label="Cargando vista">
      <div className="container" style={{ minHeight: '45vh', display: 'grid', placeItems: 'center' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: '50%',
              border: '3px solid var(--color-border)',
              borderTopColor: 'var(--color-brand-primary)',
              animation: 'spin 0.7s linear infinite',
            }}
          />
          <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--color-text-muted)' }}>
            Cargando contenido…
          </span>
        </div>
      </div>
    </div>
  );
}

function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export function App() {
  return (
    <CustomerAuthProvider>
      <CartProvider>
        <WishlistProvider>
          <ScrollTop />
          <SiteHeader />
          <main>
            <Suspense fallback={<PageSkeleton />}>
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/catalogo" element={<CatalogPage />} />
                <Route path="/categorias" element={<CategoriesPage />} />
                <Route path="/producto/:slug" element={<ProductDetailPage />} />
                <Route path="/favoritos" element={<WishlistPage />} />
                <Route path="/carrito" element={<CartPage />} />
                <Route path="/checkout" element={<CheckoutPage />} />
                <Route path="/mis-pedidos" element={<OrderTrackingPage />} />
                <Route path="/mi-cuenta" element={<CustomerAccountPage />} />
                <Route
                  path="*"
                  element={
                    <section className="section section--page">
                      <div className="container narrow">
                        <div className="panel-card" style={{ textAlign: 'center' }}>
                          <h1 className="page-title">Página no encontrada</h1>
                          <Link to="/" className="btn btn--primary btn--pill">Volver al inicio</Link>
                        </div>
                      </div>
                    </section>
                  }
                />
              </Routes>
            </Suspense>
          </main>
          <SiteFooter />
          <CartDrawer />
        </WishlistProvider>
      </CartProvider>
    </CustomerAuthProvider>
  );
}
