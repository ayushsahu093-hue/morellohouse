export type VariantKey = 'single' | 'duo' | 'cellar';

export interface VariantInfo {
  label: string;
  meta: string;
  price: number;
}

export const VARIANTS: Record<VariantKey, VariantInfo> = {
  single: { label: 'Single Bar', meta: '120 g · 8 squares', price: 18 },
  duo: { label: 'Tasting Duo', meta: '2 × 120 g · Gift sleeve', price: 34 },
  cellar: { label: 'Cellar Box', meta: '4 × 120 g · Linen box', price: 64 },
};

export const GIFT_WRAP_PRICE = 6;
export const GIFT_MSG_MAX = 160;
export const FREE_DELIVERY_THRESHOLD = 60;

export interface CartItem {
  id: string;
  variant: VariantKey;
  label: string;
  meta: string;
  unitPrice: number;
  qty: number;
  giftWrap: boolean;
  giftMessage: string;
}

type CartListener = () => void;

class ShoppingCartStore {
  private items: CartItem[] = [];
  private listeners = new Set<CartListener>();
  private nextId = 1;

  public subscribe(fn: CartListener): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private emit(): void {
    this.listeners.forEach((fn) => fn());
  }

  public getItems(): readonly CartItem[] {
    return this.items;
  }

  public getTotalCount(): number {
    return this.items.reduce((sum, item) => sum + item.qty, 0);
  }

  public getItemLineTotal(item: CartItem): number {
    return item.unitPrice * item.qty + (item.giftWrap ? GIFT_WRAP_PRICE : 0);
  }

  public getSubtotal(): number {
    return this.items.reduce((sum, item) => sum + this.getItemLineTotal(item), 0);
  }

  public hasWrappedItems(): boolean {
    return this.items.some((item) => item.giftWrap);
  }

  public hasGiftNotes(): boolean {
    return this.items.some((item) => item.giftMessage.length > 0);
  }

  public addItem(params: {
    variant: VariantKey;
    qty: number;
    giftWrap: boolean;
    giftMessage: string;
  }): CartItem {
    const info = VARIANTS[params.variant];
    const cleanMsg = params.giftMessage.trim().slice(0, GIFT_MSG_MAX);

    const existing = this.items.find(
      (it) =>
        it.variant === params.variant &&
        it.giftWrap === params.giftWrap &&
        it.giftMessage === cleanMsg
    );

    if (existing) {
      existing.qty = Math.min(24, existing.qty + params.qty);
      this.emit();
      return existing;
    }

    const created: CartItem = {
      id: `mh-${this.nextId++}`,
      variant: params.variant,
      label: info.label,
      meta: info.meta,
      unitPrice: info.price,
      qty: Math.max(1, Math.min(24, params.qty)),
      giftWrap: params.giftWrap,
      giftMessage: cleanMsg,
    };
    this.items.push(created);
    this.emit();
    return created;
  }

  public updateQty(id: string, delta: number): void {
    const idx = this.items.findIndex((it) => it.id === id);
    if (idx === -1) return;
    const nextQty = this.items[idx].qty + delta;
    if (nextQty <= 0) {
      this.items.splice(idx, 1);
    } else {
      this.items[idx].qty = Math.min(24, nextQty);
    }
    this.emit();
  }

  public removeItem(id: string): void {
    const idx = this.items.findIndex((it) => it.id === id);
    if (idx === -1) return;
    this.items.splice(idx, 1);
    this.emit();
  }

  public clear(): void {
    if (this.items.length === 0) return;
    this.items = [];
    this.emit();
  }
}

export const cartStore = new ShoppingCartStore();
