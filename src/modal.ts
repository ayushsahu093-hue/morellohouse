import {
  cartStore,
  GIFT_MSG_MAX,
  GIFT_WRAP_PRICE,
  VARIANTS,
  type VariantKey,
} from './cart';
import { soundEngine } from './sound';

export type PdpChapterKey = 'shell' | 'kirsch' | 'curls' | 'seal' | 'ritual';

interface ChapterContent {
  heading: string;
  body: string;
}

const CHAPTERS: Record<PdpChapterKey, ChapterContent> = {
  shell: {
    heading: 'Hollow Alpine Milk Shell',
    body: 'Hand-cast in eight crisp squares from 38% alpine milk chocolate, tempered to a clean snap that yields effortlessly to the cherry core beneath.',
  },
  kirsch: {
    heading: 'Morello Cherries & Kirsch Syrup',
    body: 'Ten whole dark morello cherries steeped in small-batch Black Forest kirsch and reduced cherry juice are poured warm into every hollow shell.',
  },
  curls: {
    heading: 'Hand-Shaved 70% Dark Curls',
    body: 'Delicate ribbons of single-origin 70% dark chocolate fall over the cherries, balancing the bright fruit acidity with crisp, roasted cocoa bitterness.',
  },
  seal: {
    heading: 'Tempered Chocolate Lid Seal',
    body: 'A matching eight-square chocolate lid drops into place and bonds cleanly along the rim, sealing every drop of kirsch aroma inside until you break it.',
  },
  ritual: {
    heading: 'Serve Cool, Crack at the Seam',
    body: 'Rest the bar at 18 °C on dark slate, then snap cleanly across the centre squares to release the glossy kirsch cherries and scattered chocolate crumbs.',
  },
};

export interface ProductModalOpenOptions {
  variant?: VariantKey;
  giftWrap?: boolean;
  focusGiftMsg?: boolean;
}

export interface ProductModalController {
  isOpen: () => boolean;
  open: (
    chapter?: PdpChapterKey,
    trigger?: HTMLElement | null,
    opts?: ProductModalOpenOptions
  ) => void;
  close: () => void;
}

export function initProductModal(hooks: {
  onOpen: () => void;
  onClose: () => void;
  onViewBag: () => void;
}): ProductModalController {
  const modalEl = document.getElementById('pdp-modal') as HTMLDivElement;
  const backdropEl = document.getElementById('pdp-backdrop') as HTMLDivElement;
  const closeBtn = document.getElementById('pdp-close') as HTMLButtonElement;

  const tabBtns = Array.from(modalEl.querySelectorAll<HTMLButtonElement>('.pdp-tab'));
  const chapterHeadingEl = document.getElementById('pdp-chapter-heading') as HTMLHeadingElement;
  const chapterBodyEl = document.getElementById('pdp-chapter-body') as HTMLParagraphElement;

  const variantBtns = Array.from(modalEl.querySelectorAll<HTMLButtonElement>('.pdp-variant'));
  const unitPriceEl = document.getElementById('pdp-unit-price') as HTMLParagraphElement;

  const giftWrapInput = document.getElementById('pdp-gift-wrap') as HTMLInputElement;
  const giftMsgInput = document.getElementById('pdp-gift-msg') as HTMLTextAreaElement;
  const giftCountEl = document.getElementById('pdp-gift-count') as HTMLSpanElement;

  const qtyDecBtn = document.getElementById('pdp-qty-dec') as HTMLButtonElement;
  const qtyIncBtn = document.getElementById('pdp-qty-inc') as HTMLButtonElement;
  const qtyValEl = document.getElementById('pdp-qty-val') as HTMLSpanElement;

  const addBtn = document.getElementById('pdp-add-btn') as HTMLButtonElement;
  const feedbackEl = document.getElementById('pdp-feedback') as HTMLParagraphElement;

  const bagBarEl = document.getElementById('pdp-bag-bar') as HTMLDivElement;
  const bagSummaryEl = document.getElementById('pdp-bag-summary') as HTMLSpanElement;
  const bagSubtotalEl = document.getElementById('pdp-bag-subtotal') as HTMLSpanElement;
  const bagViewBtn = document.getElementById('pdp-bag-view') as HTMLButtonElement;
  const bagContinueBtn = document.getElementById('pdp-bag-continue') as HTMLButtonElement;

  let openState = false;
  let activeChapter: PdpChapterKey = 'shell';
  let activeVariant: VariantKey = 'single';
  let qty = 1;
  let giftWrap = false;
  let giftMsg = '';
  let lastTrigger: HTMLElement | null = null;
  let feedbackTimer: number | null = null;

  function renderChapter(): void {
    const content = CHAPTERS[activeChapter];
    chapterHeadingEl.textContent = content.heading;
    chapterBodyEl.textContent = content.body;
    tabBtns.forEach((btn) => {
      const isSelected = btn.dataset.tab === activeChapter;
      btn.classList.toggle('is-active', isSelected);
      btn.setAttribute('aria-selected', String(isSelected));
    });
  }

  function renderOrder(): void {
    const info = VARIANTS[activeVariant];
    const wrapCost = giftWrap ? GIFT_WRAP_PRICE : 0;
    const lineTotal = info.price * qty + wrapCost;
    unitPriceEl.textContent = `€${info.price}`;
    qtyValEl.textContent = String(qty);
    qtyDecBtn.disabled = qty <= 1;
    qtyIncBtn.disabled = qty >= 12;
    giftWrapInput.checked = giftWrap;
    giftWrapInput.setAttribute('aria-checked', String(giftWrap));
    giftMsgInput.value = giftMsg;
    giftCountEl.textContent = `${giftMsg.length} / ${GIFT_MSG_MAX}`;
    addBtn.textContent = `ADD TO BAG — €${lineTotal}`;

    variantBtns.forEach((btn) => {
      const isSelected = btn.dataset.variant === activeVariant;
      btn.classList.toggle('is-selected', isSelected);
      btn.setAttribute('aria-checked', String(isSelected));
    });
  }

  function renderBagBar(): void {
    const bagItems = cartStore.getTotalCount();
    const bagSubtotal = cartStore.getSubtotal();
    if (bagItems > 0) {
      bagBarEl.hidden = false;
      const parts = [`${bagItems} ${bagItems === 1 ? 'item' : 'items'} in bag`];
      if (cartStore.hasWrappedItems()) parts.push('Gift wrapped');
      if (cartStore.hasGiftNotes()) parts.push('Note included');
      bagSummaryEl.textContent = parts.join(' · ');
      bagSubtotalEl.textContent = `€${bagSubtotal}`;
    } else {
      bagBarEl.hidden = true;
    }
  }

  function setFeedback(text: string): void {
    feedbackEl.textContent = text;
    if (feedbackTimer !== null) {
      window.clearTimeout(feedbackTimer);
      feedbackTimer = null;
    }
    if (text) {
      feedbackTimer = window.setTimeout(() => {
        feedbackEl.textContent = '';
        feedbackTimer = null;
      }, 3600);
    }
  }

  function open(
    chapter: PdpChapterKey = 'shell',
    trigger: HTMLElement | null = null,
    opts?: ProductModalOpenOptions
  ): void {
    if (chapter in CHAPTERS) {
      activeChapter = chapter;
    }
    if (opts?.variant && opts.variant in VARIANTS) {
      activeVariant = opts.variant;
    }
    if (typeof opts?.giftWrap === 'boolean') {
      giftWrap = opts.giftWrap;
    }
    lastTrigger = trigger;
    renderChapter();
    renderOrder();
    renderBagBar();

    if (!openState) {
      openState = true;
      modalEl.classList.add('is-open');
      modalEl.setAttribute('aria-hidden', 'false');
      soundEngine.playDrawer(true);
      hooks.onOpen();
    }
    if (opts?.focusGiftMsg) {
      window.setTimeout(() => giftMsgInput.focus(), 50);
    } else {
      closeBtn.focus();
    }
  }

  function close(): void {
    if (!openState) return;
    openState = false;
    modalEl.classList.remove('is-open');
    modalEl.setAttribute('aria-hidden', 'true');
    setFeedback('');
    soundEngine.playDrawer(false);
    hooks.onClose();
    if (lastTrigger && typeof lastTrigger.focus === 'function') {
      lastTrigger.focus();
    }
  }

  // Chapter tab switching
  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab as PdpChapterKey | undefined;
      if (tab && tab in CHAPTERS) {
        activeChapter = tab;
        soundEngine.playUiTap();
        renderChapter();
      }
    });
  });

  // Pack format switching
  variantBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const variant = btn.dataset.variant as VariantKey | undefined;
      if (variant && variant in VARIANTS) {
        activeVariant = variant;
        soundEngine.playUiTap();
        renderOrder();
      }
    });
  });

  // Optional gift box wrapping toggle
  giftWrapInput.addEventListener('change', () => {
    giftWrap = giftWrapInput.checked;
    soundEngine.playToggle(giftWrap);
    renderOrder();
  });

  // Gift message customization textarea
  giftMsgInput.addEventListener('input', () => {
    giftMsg = giftMsgInput.value.slice(0, GIFT_MSG_MAX);
    giftCountEl.textContent = `${giftMsg.length} / ${GIFT_MSG_MAX}`;
  });

  // Quantity stepper
  qtyDecBtn.addEventListener('click', () => {
    if (qty > 1) {
      qty--;
      soundEngine.playUiTap();
      renderOrder();
    }
  });

  qtyIncBtn.addEventListener('click', () => {
    if (qty < 12) {
      qty++;
      soundEngine.playUiTap();
      renderOrder();
    }
  });

  // Add to bag
  addBtn.addEventListener('click', () => {
    const info = VARIANTS[activeVariant];
    const trimmedMsg = giftMsg.trim();

    cartStore.addItem({
      variant: activeVariant,
      qty,
      giftWrap,
      giftMessage: trimmedMsg,
    });
    soundEngine.playAddToBag();

    const extras: string[] = [];
    if (giftWrap) extras.push('gift box');
    if (trimmedMsg.length > 0) extras.push('personal note');
    const suffix = extras.length > 0 ? ` with ${extras.join(' & ')}` : '';
    setFeedback(`Added ${qty} × ${info.label}${suffix} to your bag.`);

    qty = 1;
    giftWrap = false;
    giftMsg = '';
    renderOrder();
  });

  bagViewBtn.addEventListener('click', () => {
    soundEngine.playUiTap();
    close();
    hooks.onViewBag();
  });

  bagContinueBtn.addEventListener('click', () => {
    soundEngine.playUiTap();
    close();
  });

  // Close triggers
  closeBtn.addEventListener('click', close);
  backdropEl.addEventListener('click', close);

  // Trigger bindings for every SHOP NOW / READ MORE button
  document.querySelectorAll<HTMLAnchorElement>('a.btn[data-pdp-chapter]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const ch = (btn.dataset.pdpChapter as PdpChapterKey) || 'shell';
      open(ch, btn);
    });
  });

  cartStore.subscribe(renderBagBar);

  renderChapter();
  renderOrder();
  renderBagBar();

  return {
    isOpen: () => openState,
    open,
    close,
  };
}
