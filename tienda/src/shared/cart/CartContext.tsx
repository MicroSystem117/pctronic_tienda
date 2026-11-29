import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { ProductVariant, StoreProductSummary } from '../api/contracts';

export interface CartLine {
  readonly lineId: string;
  readonly product: StoreProductSummary;
  readonly variant?: ProductVariant | null;
  readonly selectedTalla?: string | null;
  readonly selectedColor?: string | null;
  readonly quantity: number;
  readonly selected: boolean;
}

interface CartContextValue {
  readonly lines: readonly CartLine[];
  readonly selectedLines: readonly CartLine[];
  readonly count: number;
  readonly selectedCount: number;
  readonly total: number;
  readonly selectedTotal: number;
  readonly open: boolean;
  setOpen: (open: boolean) => void;
  add: (
    product: StoreProductSummary,
    qty?: number,
    variant?: ProductVariant | null,
    selectedTalla?: string | null,
    selectedColor?: string | null,
  ) => void;
  updateQty: (idOrLineId: string | number, qty: number) => void;
  toggleSelected: (idOrLineId: string | number) => void;
  toggleAllSelected: (selected: boolean) => void;
  remove: (idOrLineId: string | number) => void;
  clear: () => void;
  clearSelected: () => void;
}

const STORAGE_KEY = 'pctronic_cart_v1';
const CartContext = createContext<CartContextValue | null>(null);

function buildLineId(
  productId: number,
  variant?: ProductVariant | null,
  talla?: string | null,
  color?: string | null,
): string {
  const vId = variant?.variant_id ?? 'base';
  const t = (talla ?? variant?.talla ?? '').trim().toLowerCase();
  const c = (color ?? variant?.color ?? '').trim().toLowerCase();
  return `${productId}_${vId}_${t}_${c}`;
}

function loadCart(): CartLine[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<CartLine>[]) : [];
    return parsed
      .filter((l): l is Partial<CartLine> & { product: StoreProductSummary; quantity: number } =>
        Boolean(l.product && typeof l.quantity === 'number'),
      )
      .map((l) => ({
        lineId: l.lineId || buildLineId(l.product.product_id, l.variant, l.selectedTalla, l.selectedColor),
        product: l.product,
        variant: l.variant ?? null,
        selectedTalla: l.selectedTalla ?? l.variant?.talla ?? null,
        selectedColor: l.selectedColor ?? l.variant?.color ?? null,
        quantity: l.quantity,
        selected: l.selected ?? true,
      }));
  } catch {
    return [];
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>(loadCart);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(lines));
    } catch {
      // Sin persistencia disponible
    }
  }, [lines]);

  const add = (
    product: StoreProductSummary,
    qty = 1,
    variant?: ProductVariant | null,
    selectedTalla?: string | null,
    selectedColor?: string | null,
  ) => {
    const maxStock = variant ? variant.stock : product.stock_quantity;
    if (maxStock <= 0) return;

    const lineId = buildLineId(product.product_id, variant, selectedTalla, selectedColor);

    setLines((prev) => {
      const idx = prev.findIndex((l) => l.lineId === lineId);
      if (idx >= 0) {
        return prev.map((l, i) =>
          i === idx
            ? { ...l, selected: true, quantity: Math.min(l.quantity + qty, maxStock) }
            : l,
        );
      }
      return [
        ...prev,
        {
          lineId,
          product,
          variant: variant ?? null,
          selectedTalla: selectedTalla ?? variant?.talla ?? null,
          selectedColor: selectedColor ?? variant?.color ?? null,
          quantity: Math.min(qty, maxStock),
          selected: true,
        },
      ];
    });
    setOpen(true);
  };

  const matchesLine = (line: CartLine, idOrLineId: string | number): boolean => {
    return line.lineId === String(idOrLineId) || String(line.product.product_id) === String(idOrLineId);
  };

  const updateQty = (idOrLineId: string | number, qty: number) => {
    if (qty <= 0) {
      setLines((prev) => prev.filter((l) => !matchesLine(l, idOrLineId)));
      return;
    }
    setLines((prev) =>
      prev.map((l) => {
        if (!matchesLine(l, idOrLineId)) return l;
        const maxStock = l.variant ? l.variant.stock : l.product.stock_quantity;
        return { ...l, quantity: Math.min(qty, Math.max(1, maxStock)) };
      }),
    );
  };

  const toggleSelected = (idOrLineId: string | number) => {
    setLines((prev) =>
      prev.map((l) => (matchesLine(l, idOrLineId) ? { ...l, selected: !l.selected } : l)),
    );
  };

  const toggleAllSelected = (selected: boolean) => {
    setLines((prev) => prev.map((l) => ({ ...l, selected })));
  };

  const remove = (idOrLineId: string | number) => {
    setLines((prev) => prev.filter((l) => !matchesLine(l, idOrLineId)));
  };

  const clear = () => setLines([]);
  const clearSelected = () => setLines((prev) => prev.filter((l) => !l.selected));

  const getEffectivePrice = (l: CartLine): number => {
    return l.variant?.price && l.variant.price > 0 ? l.variant.price : l.product.price;
  };

  const selectedLines = lines.filter((l) => l.selected);
  const count = lines.reduce((sum, l) => sum + l.quantity, 0);
  const selectedCount = selectedLines.reduce((sum, l) => sum + l.quantity, 0);
  const total = lines.reduce((sum, l) => sum + getEffectivePrice(l) * l.quantity, 0);
  const selectedTotal = selectedLines.reduce((sum, l) => sum + getEffectivePrice(l) * l.quantity, 0);

  return (
    <CartContext.Provider
      value={{
        lines,
        selectedLines,
        count,
        selectedCount,
        total,
        selectedTotal,
        open,
        setOpen,
        add,
        updateQty,
        toggleSelected,
        toggleAllSelected,
        remove,
        clear,
        clearSelected,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart debe usarse dentro de CartProvider');
  return ctx;
}
