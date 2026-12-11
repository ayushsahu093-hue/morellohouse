import type { PdpChapterKey } from './modal';
import type { VariantKey } from './cart';
import { soundEngine } from './sound';

export type NavAction =
  | 'home'
  | 'shop'
  | 'cellar'
  | 'inside'
  | 'story'
  | 'gifts'
  | 'visit';

export interface NavHandlers {
  onGoToSection: (section: 1 | 2 | 3 | 4 | 5) => void;
  onOpenProduct: (
    chapter?: PdpChapterKey,
    trigger?: HTMLElement | null,
    opts?: { variant?: VariantKey; giftWrap?: boolean; focusGiftMsg?: boolean }
  ) => void;
  onOverlayChange: () => void;
  onCloseOtherOverlays: () => void;
}

export interface NavOverlayController {
  isAnyOpen: () => boolean;
  closeAll: () => void;
  setActiveSection: (section: 1 | 2 | 3 | 4 | 5) => void;
}

interface SearchEntry {
  id: string;
  category: string;
  title: string;
  subtitle: string;
  keywords: string;
  run: (trigger: HTMLElement | null) => void;
}

export function initNavigation(handlers: NavHandlers): NavOverlayController {
  // Primary nav triggers
  const burgerBtn = document.getElementById('nav-burger-btn') as HTMLButtonElement | null;
  const searchBtn = document.getElementById('nav-search-btn') as HTMLButtonElement | null;
  const logoLink = document.getElementById('nav-logo-link') as HTMLAnchorElement | null;
  const navLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>('[data-nav-action]'));

  // Mobile nav drawer elements
  const mobDrawerEl = document.getElementById('mob-nav-drawer') as HTMLDivElement;
  const mobBackdropEl = document.getElementById('mob-nav-backdrop') as HTMLDivElement;
  const mobCloseBtn = document.getElementById('mob-nav-close') as HTMLButtonElement;
  const mobSearchBtn = document.getElementById('mob-nav-search') as HTMLButtonElement;
  const mobSoundBtn = document.getElementById('mob-nav-sound') as HTMLButtonElement;

  // Search modal elements
  const searchModalEl = document.getElementById('search-modal') as HTMLDivElement;
  const searchBackdropEl = document.getElementById('search-backdrop') as HTMLDivElement;
  const searchCloseBtn = document.getElementById('search-close') as HTMLButtonElement;
  const searchInputEl = document.getElementById('search-input') as HTMLInputElement;
  const searchResultsEl = document.getElementById('search-results') as HTMLUListElement;
  const searchEmptyEl = document.getElementById('search-empty') as HTMLParagraphElement;

  // Visit Atelier modal elements
  const visitModalEl = document.getElementById('visit-modal') as HTMLDivElement;
  const visitBackdropEl = document.getElementById('visit-backdrop') as HTMLDivElement;
  const visitCloseBtn = document.getElementById('visit-close') as HTMLButtonElement;
  const visitSlotBtns = Array.from(
    visitModalEl.querySelectorAll<HTMLButtonElement>('[data-visit-slot]')
  );
  const visitGuestsEl = document.getElementById('visit-guests') as HTMLSelectElement;
  const visitReserveBtn = document.getElementById('visit-reserve-btn') as HTMLButtonElement;
  const visitConfirmEl = document.getElementById('visit-confirm') as HTMLParagraphElement;

  let mobOpen = false;
  let searchOpen = false;
  let visitOpen = false;
  let selectedSlot = 'Fri · 17:30';
  let lastTrigger: HTMLElement | null = null;
  let activeSection: 1 | 2 | 3 | 4 | 5 = 1;

  const isAnyOpen = (): boolean => mobOpen || searchOpen || visitOpen;

  function closeMobileNav(silent = false): void {
    if (!mobOpen) return;
    mobOpen = false;
    mobDrawerEl.classList.remove('is-open');
    mobDrawerEl.setAttribute('aria-hidden', 'true');
    burgerBtn?.setAttribute('aria-expanded', 'false');
    if (!silent) soundEngine.playDrawer(false);
    handlers.onOverlayChange();
  }

  function openMobileNav(trigger: HTMLElement | null = null): void {
    handlers.onCloseOtherOverlays();
    closeSearch(true);
    closeVisit(true);
    lastTrigger = trigger;
    if (!mobOpen) {
      mobOpen = true;
      mobDrawerEl.classList.add('is-open');
      mobDrawerEl.setAttribute('aria-hidden', 'false');
      burgerBtn?.setAttribute('aria-expanded', 'true');
      soundEngine.playDrawer(true);
      handlers.onOverlayChange();
    }
    mobCloseBtn.focus();
  }

  function closeSearch(silent = false): void {
    if (!searchOpen) return;
    searchOpen = false;
    searchModalEl.classList.remove('is-open');
    searchModalEl.setAttribute('aria-hidden', 'true');
    if (!silent) soundEngine.playDrawer(false);
    handlers.onOverlayChange();
  }

  function openSearch(trigger: HTMLElement | null = null): void {
    handlers.onCloseOtherOverlays();
    closeMobileNav(true);
    closeVisit(true);
    lastTrigger = trigger;
    searchInputEl.value = '';
    renderSearchResults('');
    if (!searchOpen) {
      searchOpen = true;
      searchModalEl.classList.add('is-open');
      searchModalEl.setAttribute('aria-hidden', 'false');
      soundEngine.playDrawer(true);
      handlers.onOverlayChange();
    }
    window.setTimeout(() => searchInputEl.focus(), 40);
  }

  function closeVisit(silent = false): void {
    if (!visitOpen) return;
    visitOpen = false;
    visitModalEl.classList.remove('is-open');
    visitModalEl.setAttribute('aria-hidden', 'true');
    if (!silent) soundEngine.playDrawer(false);
    handlers.onOverlayChange();
  }

  function openVisit(trigger: HTMLElement | null = null): void {
    handlers.onCloseOtherOverlays();
    closeMobileNav(true);
    closeSearch(true);
    lastTrigger = trigger;
    visitConfirmEl.textContent = '';
    if (!visitOpen) {
      visitOpen = true;
      visitModalEl.classList.add('is-open');
      visitModalEl.setAttribute('aria-hidden', 'false');
      soundEngine.playDrawer(true);
      handlers.onOverlayChange();
    }
    visitCloseBtn.focus();
  }

  function closeAll(): void {
    const wasOpen = isAnyOpen();
    closeMobileNav(true);
    closeSearch(true);
    closeVisit(true);
    if (wasOpen) {
      soundEngine.playDrawer(false);
      if (lastTrigger && typeof lastTrigger.focus === 'function') {
        lastTrigger.focus();
      }
    }
  }

  function runNavAction(action: NavAction, trigger: HTMLElement | null): void {
    soundEngine.playUiTap();
    closeMobileNav(true);
    closeSearch(true);
    closeVisit(true);
    handlers.onCloseOtherOverlays();

    switch (action) {
      case 'home':
        handlers.onGoToSection(1);
        break;
      case 'cellar':
        handlers.onGoToSection(2);
        break;
      case 'story':
        handlers.onGoToSection(3);
        break;
      case 'inside':
        handlers.onGoToSection(5);
        break;
      case 'shop':
        handlers.onOpenProduct('shell', trigger);
        break;
      case 'gifts':
        handlers.onOpenProduct('seal', trigger, {
          variant: 'duo',
          giftWrap: true,
          focusGiftMsg: true,
        });
        break;
      case 'visit':
        openVisit(trigger);
        break;
    }
  }

  // Search catalogue
  const searchEntries: SearchEntry[] = [
    {
      id: 'fmt-single',
      category: 'Shop',
      title: 'Single Bar · 120 g',
      subtitle: '€18 · 8 squares of 38% alpine milk chocolate & kirsch cherries',
      keywords: 'shop buy single bar chocolate kirsch 120g 18',
      run: (t) => handlers.onOpenProduct('shell', t, { variant: 'single' }),
    },
    {
      id: 'fmt-duo',
      category: 'Shop',
      title: 'Tasting Duo · 2 × 120 g',
      subtitle: '€34 · Paired bars in embossed gift sleeve',
      keywords: 'shop buy tasting duo pair 240g 34 gift',
      run: (t) => handlers.onOpenProduct('kirsch', t, { variant: 'duo' }),
    },
    {
      id: 'fmt-cellar',
      category: 'Shop',
      title: 'Cellar Box · 4 × 120 g',
      subtitle: '€64 · Linen keepsake box with complimentary chilled courier',
      keywords: 'shop buy cellar box linen 480g 64 gift',
      run: (t) => handlers.onOpenProduct('seal', t, { variant: 'cellar' }),
    },
    {
      id: 'exp-gifts',
      category: 'Gifting',
      title: 'Gift Box Wrapping & Personal Note',
      subtitle: '+€6 · Crimson ribbon wrap & printed cotton message card',
      keywords: 'gift wrap ribbon message card present note box',
      run: (t) =>
        handlers.onOpenProduct('seal', t, { variant: 'duo', giftWrap: true, focusGiftMsg: true }),
    },
    {
      id: 'sec-1',
      category: 'Story · 01',
      title: 'Break the Ordinary',
      subtitle: 'Hollow 38% alpine milk chocolate shell',
      keywords: 'home section 1 break ordinary hollow shell milk',
      run: () => handlers.onGoToSection(1),
    },
    {
      id: 'sec-2',
      category: 'Cellar · 02',
      title: 'Red at Heart',
      subtitle: 'Ten whole dark morello cherries steeped in Black Forest kirsch',
      keywords: 'cellar section 2 red heart kirsch cherry syrup pour',
      run: () => handlers.onGoToSection(2),
    },
    {
      id: 'sec-3',
      category: 'Story · 03',
      title: 'Curls Within',
      subtitle: 'Hand-shaved 70% dark chocolate curls layered over fruit',
      keywords: 'story section 3 curls dark chocolate shavings 70%',
      run: () => handlers.onGoToSection(3),
    },
    {
      id: 'sec-4',
      category: 'Story · 04',
      title: 'Sealed in Chocolate',
      subtitle: 'Matching eight-square lid locking in kirsch aroma',
      keywords: 'section 4 sealed lid dark night chocolate',
      run: () => handlers.onGoToSection(4),
    },
    {
      id: 'sec-5',
      category: 'Inside · 05',
      title: 'Made to Crack · Cherry Inside',
      subtitle: 'Served on cool dark slate and snapped cleanly in two',
      keywords: 'inside section 5 crack snap slate plate cherry',
      run: () => handlers.onGoToSection(5),
    },
    {
      id: 'exp-visit',
      category: 'Atelier',
      title: 'Visit the Tasting Room & Cellar',
      subtitle: 'Rue des Cerisiers 14, Basel · Private kirsch tastings',
      keywords: 'visit atelier tasting room address hours basel booking reserve',
      run: (t) => openVisit(t),
    },
  ];

  function renderSearchResults(query: string): void {
    const q = query.trim().toLowerCase();
    const matches = q
      ? searchEntries.filter(
          (entry) =>
            entry.title.toLowerCase().includes(q) ||
            entry.subtitle.toLowerCase().includes(q) ||
            entry.category.toLowerCase().includes(q) ||
            entry.keywords.includes(q)
        )
      : searchEntries;

    if (matches.length === 0) {
      searchResultsEl.replaceChildren();
      searchResultsEl.hidden = true;
      searchEmptyEl.hidden = false;
      return;
    }

    searchEmptyEl.hidden = true;
    searchResultsEl.hidden = false;

    const frag = document.createDocumentFragment();
    matches.forEach((entry) => {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'search-item';

      const cat = document.createElement('span');
      cat.className = 'search-item-cat';
      cat.textContent = entry.category;

      const main = document.createElement('span');
      main.className = 'search-item-main';

      const title = document.createElement('span');
      title.className = 'search-item-title';
      title.textContent = entry.title;

      const sub = document.createElement('span');
      sub.className = 'search-item-sub';
      sub.textContent = entry.subtitle;

      main.appendChild(title);
      main.appendChild(sub);
      btn.appendChild(cat);
      btn.appendChild(main);

      btn.addEventListener('click', () => {
        soundEngine.playUiTap();
        closeSearch(true);
        entry.run(searchBtn);
      });

      li.appendChild(btn);
      frag.appendChild(li);
    });

    searchResultsEl.replaceChildren(frag);
  }

  searchInputEl.addEventListener('input', () => {
    renderSearchResults(searchInputEl.value);
  });

  searchInputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const firstBtn = searchResultsEl.querySelector<HTMLButtonElement>('.search-item');
      if (firstBtn) {
        e.preventDefault();
        firstBtn.click();
      }
    }
  });

  // Visit Atelier slot picker & booking confirmation
  visitSlotBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const slot = btn.dataset.visitSlot;
      if (!slot) return;
      selectedSlot = slot;
      soundEngine.playUiTap();
      visitSlotBtns.forEach((b) => {
        const active = b.dataset.visitSlot === selectedSlot;
        b.classList.toggle('is-selected', active);
        b.setAttribute('aria-checked', String(active));
      });
    });
  });

  visitReserveBtn.addEventListener('click', () => {
    const guests = visitGuestsEl.value;
    const ref = Math.floor(100 + Math.random() * 900);
    soundEngine.playOrderConfirm();
    visitConfirmEl.textContent = `Table reserved for ${guests} on ${selectedSlot} · Ref #AT-${ref}.`;
  });

  // Bind primary nav links & mobile drawer links
  navLinks.forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const action = link.dataset.navAction as NavAction | undefined;
      if (action) {
        runNavAction(action, link);
      }
    });
  });

  if (logoLink) {
    logoLink.addEventListener('click', (e) => {
      e.preventDefault();
      runNavAction('home', logoLink);
    });
  }

  if (burgerBtn) {
    burgerBtn.addEventListener('click', () => {
      if (mobOpen) {
        closeMobileNav();
      } else {
        openMobileNav(burgerBtn);
      }
    });
  }

  if (searchBtn) {
    searchBtn.addEventListener('click', () => {
      if (searchOpen) {
        closeSearch();
      } else {
        openSearch(searchBtn);
      }
    });
  }

  mobCloseBtn.addEventListener('click', () => closeMobileNav());
  mobBackdropEl.addEventListener('click', () => closeMobileNav());
  mobSearchBtn.addEventListener('click', () => openSearch(burgerBtn));

  const syncMobSoundLabel = (muted: boolean) => {
    mobSoundBtn.textContent = muted ? 'Sound: Off' : 'Sound: On';
    mobSoundBtn.setAttribute('aria-pressed', String(!muted));
  };
  mobSoundBtn.addEventListener('click', () => {
    syncMobSoundLabel(soundEngine.toggleMute());
  });
  soundEngine.subscribe(syncMobSoundLabel);
  syncMobSoundLabel(soundEngine.isMuted());

  searchCloseBtn.addEventListener('click', () => closeSearch());
  searchBackdropEl.addEventListener('click', () => closeSearch());

  visitCloseBtn.addEventListener('click', () => closeVisit());
  visitBackdropEl.addEventListener('click', () => closeVisit());

  function setActiveSection(sec: 1 | 2 | 3 | 4 | 5): void {
    if (sec === activeSection) return;
    activeSection = sec;
    const actionForSec: NavAction =
      sec === 1 ? 'home' : sec === 2 ? 'cellar' : sec === 3 ? 'story' : 'inside';
    navLinks.forEach((link) => {
      const isActive = link.dataset.navAction === actionForSec;
      link.classList.toggle('is-current', isActive);
      if (isActive) {
        link.setAttribute('aria-current', 'page');
      } else {
        link.removeAttribute('aria-current');
      }
    });
  }

  // Initialize active section highlight
  setActiveSection(1);
  navLinks.forEach((link) => {
    if (link.dataset.navAction === 'home') {
      link.classList.add('is-current');
      link.setAttribute('aria-current', 'page');
    }
  });

  return {
    isAnyOpen,
    closeAll,
    setActiveSection,
  };
}
