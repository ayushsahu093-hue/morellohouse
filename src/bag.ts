import {
  cartStore,
  FREE_DELIVERY_THRESHOLD,
  GIFT_WRAP_PRICE,
  type CartItem,
} from './cart';
import { soundEngine } from './sound';

export interface BagDrawerController {
  isOpen: () => boolean;
  open: (trigger?: HTMLElement | null) => void;
  close: () => void;
}

export function initBagDrawer(hooks: {
  onOpen: () => void;
  onClose: () => void;
  onShopRequested: () => void;
}): BagDrawerController {
  const drawerEl = document.getElementById('bag-drawer') as HTMLDivElement;
  const backdropEl = document.getElementById('bag-backdrop') as HTMLDivElement;
  const closeBtn = document.getElementById('bag-close') as HTMLButtonElement;

  const headerCountEl = document.getElementById('bag-header-count') as HTMLSpanElement;
  const emptyEl = document.getElementById('bag-empty') as HTMLDivElement;
  const itemsListEl = document.getElementById('bag-items') as HTMLUListElement;
  const confirmedEl = document.getElementById('bag-confirmed') as HTMLDivElement;
  const orderNumEl = document.getElementById('bag-order-num') as HTMLHeadingElement;
  const confirmedCopyEl = document.getElementById('bag-confirmed-copy') as HTMLParagraphElement;

  const footerEl = document.getElementById('bag-footer') as HTMLElement;
  const deliveryNoteEl = document.getElementById('bag-delivery-note') as HTMLParagraphElement;
  const subtotalEl = document.getElementById('bag-subtotal') as HTMLSpanElement;
  const checkoutBtn = document.getElementById('bag-checkout-btn') as HTMLButtonElement;

  const shopBtn = document.getElementById('bag-shop-btn') as HTMLButtonElement;
  const doneBtn = document.getElementById('bag-done-btn') as HTMLButtonElement;
  const addMoreBtn = document.getElementById('bag-add-more') as HTMLButtonElement;
  const clearBtn = document.getElementById('bag-clear-btn') as HTMLButtonElement;

  const navBagBtn = document.getElementById('nav-bag-btn') as HTMLAnchorElement | null;
  const navBagCountEl = document.getElementById('nav-bag-count') as HTMLSpanElement | null;

  let openState = false;
  let orderConfirmed = false;
  let lastTrigger: HTMLElement | null = null;

  function buildItemElement(item: CartItem): HTMLLIElement {
    const li = document.createElement('li');
    li.className = 'bag-item';

    const topRow = document.createElement('div');
    topRow.className = 'bag-item-top';

    const titleCol = document.createElement('div');
    titleCol.className = 'bag-item-info';

    const nameEl = document.createElement('p');
    nameEl.className = 'bag-item-name';
    nameEl.textContent = item.label;

    const metaEl = document.createElement('p');
    metaEl.className = 'bag-item-meta';
    metaEl.textContent = item.meta;

    titleCol.appendChild(nameEl);
    titleCol.appendChild(metaEl);

    if (item.giftWrap) {
      const wrapEl = document.createElement('p');
      wrapEl.className = 'bag-item-extra';
      wrapEl.textContent = `Gift box wrapping · +€${GIFT_WRAP_PRICE}`;
      titleCol.appendChild(wrapEl);
    }

    if (item.giftMessage) {
      const msgEl = document.createElement('p');
      msgEl.className = 'bag-item-note';
      msgEl.textContent = `“${item.giftMessage}”`;
      titleCol.appendChild(msgEl);
    }

    const priceEl = document.createElement('p');
    priceEl.className = 'bag-item-price';
    priceEl.textContent = `€${cartStore.getItemLineTotal(item)}`;

    topRow.appendChild(titleCol);
    topRow.appendChild(priceEl);

    const actionsRow = document.createElement('div');
    actionsRow.className = 'bag-item-actions';

    const stepper = document.createElement('div');
    stepper.className = 'bag-stepper';

    const decBtn = document.createElement('button');
    decBtn.type = 'button';
    decBtn.className = 'bag-step-btn';
    decBtn.setAttribute('aria-label', `Decrease quantity of ${item.label}`);
    decBtn.textContent = '−';
    decBtn.addEventListener('click', () => {
      soundEngine.playUiTap();
      cartStore.updateQty(item.id, -1);
    });

    const qtySpan = document.createElement('span');
    qtySpan.className = 'bag-qty-val';
    qtySpan.textContent = String(item.qty);

    const incBtn = document.createElement('button');
    incBtn.type = 'button';
    incBtn.className = 'bag-step-btn';
    incBtn.setAttribute('aria-label', `Increase quantity of ${item.label}`);
    incBtn.textContent = '+';
    incBtn.addEventListener('click', () => {
      soundEngine.playUiTap();
      cartStore.updateQty(item.id, 1);
    });

    stepper.appendChild(decBtn);
    stepper.appendChild(qtySpan);
    stepper.appendChild(incBtn);

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'pdp-text-btn';
    removeBtn.textContent = 'Remove';
    removeBtn.addEventListener('click', () => {
      soundEngine.playUiTap();
      cartStore.removeItem(item.id);
    });

    actionsRow.appendChild(stepper);
    actionsRow.appendChild(removeBtn);

    li.appendChild(topRow);
    li.appendChild(actionsRow);
    return li;
  }

  function render(): void {
    const items = cartStore.getItems();
    const totalCount = cartStore.getTotalCount();
    const subtotal = cartStore.getSubtotal();

    if (navBagCountEl) {
      navBagCountEl.textContent = String(totalCount);
      navBagCountEl.hidden = totalCount === 0;
    }

    headerCountEl.textContent = `${totalCount} ${totalCount === 1 ? 'item' : 'items'}`;

    if (orderConfirmed) {
      emptyEl.hidden = true;
      itemsListEl.hidden = true;
      footerEl.hidden = true;
      confirmedEl.hidden = false;
      return;
    }

    confirmedEl.hidden = true;

    if (items.length === 0) {
      emptyEl.hidden = false;
      itemsListEl.hidden = true;
      footerEl.hidden = true;
      itemsListEl.replaceChildren();
      return;
    }

    emptyEl.hidden = true;
    itemsListEl.hidden = false;
    footerEl.hidden = false;

    const frag = document.createDocumentFragment();
    items.forEach((item) => {
      frag.appendChild(buildItemElement(item));
    });
    itemsListEl.replaceChildren(frag);

    const remaining = FREE_DELIVERY_THRESHOLD - subtotal;
    if (remaining <= 0) {
      deliveryNoteEl.textContent = 'Complimentary chilled courier included';
    } else {
      deliveryNoteEl.textContent = `Add €${remaining} more for complimentary chilled courier`;
    }

    subtotalEl.textContent = `€${subtotal}`;
    checkoutBtn.textContent = `PLACE ORDER — €${subtotal}`;
  }

  function open(trigger: HTMLElement | null = null): void {
    lastTrigger = trigger;
    if (cartStore.getTotalCount() > 0) {
      orderConfirmed = false;
    }
    render();
    if (!openState) {
      openState = true;
      drawerEl.classList.add('is-open');
      drawerEl.setAttribute('aria-hidden', 'false');
      soundEngine.playDrawer(true);
      hooks.onOpen();
    }
    closeBtn.focus();
  }

  function close(): void {
    if (!openState) return;
    openState = false;
    orderConfirmed = false;
    drawerEl.classList.remove('is-open');
    drawerEl.setAttribute('aria-hidden', 'true');
    soundEngine.playDrawer(false);
    hooks.onClose();
    if (lastTrigger && typeof lastTrigger.focus === 'function') {
      lastTrigger.focus();
    }
  }

  closeBtn.addEventListener('click', close);
  backdropEl.addEventListener('click', close);

  shopBtn.addEventListener('click', () => {
    soundEngine.playUiTap();
    close();
    hooks.onShopRequested();
  });

  addMoreBtn.addEventListener('click', () => {
    soundEngine.playUiTap();
    close();
    hooks.onShopRequested();
  });

  doneBtn.addEventListener('click', () => {
    soundEngine.playUiTap();
    close();
  });

  clearBtn.addEventListener('click', () => {
    soundEngine.playUiTap();
    cartStore.clear();
  });

  checkoutBtn.addEventListener('click', () => {
    const count = cartStore.getTotalCount();
    const total = cartStore.getSubtotal();
    if (count === 0) return;
    const orderCode = Math.floor(1000 + Math.random() * 9000);
    orderNumEl.textContent = `Order #MH-${orderCode} Confirmed`;
    confirmedCopyEl.textContent = `${count} ${count === 1 ? 'box' : 'boxes'} (€${total}) queued for hand-tempering and chilled dispatch.`;
    orderConfirmed = true;
    soundEngine.playOrderConfirm();
    cartStore.clear();
    render();
  });

  if (navBagBtn) {
    navBagBtn.addEventListener('click', (e) => {
      e.preventDefault();
      open(navBagBtn);
    });
  }

  cartStore.subscribe(() => {
    if (cartStore.getTotalCount() > 0 && orderConfirmed) {
      orderConfirmed = false;
    }
    render();
  });

  render();

  return {
    isOpen: () => openState,
    open,
    close,
  };
}
