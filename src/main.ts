import './index.css';
import { ChromaKeyRenderer } from './webgl';
import { StoryMediaProvider } from './decoder';
import { initProductModal } from './modal';
import { initBagDrawer } from './bag';
import { initNavigation } from './nav';
import { soundEngine } from './sound';

interface LenisOptions {
  duration?: number;
  easing?: (t: number) => number;
  smoothWheel?: boolean;
  wheelMultiplier?: number;
  autoRaf?: boolean;
}

interface LenisInstance {
  scroll: number;
  velocity: number;
  raf: (time: number) => void;
  start: () => void;
  stop: () => void;
  resize?: () => void;
  scrollTo: (
    target: number | string | HTMLElement,
    options?: { duration?: number; immediate?: boolean }
  ) => void;
}

declare global {
  interface Window {
    Lenis?: new (options?: LenisOptions) => LenisInstance;
  }
}

const CAR = 1440 / 1080;

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
const seg = (t: number, a: number, b: number): number => clamp((t - a) / (b - a), 0, 1);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const ss = (t: number): number => t * t * (3 - 2 * t);
const eo3 = (t: number): number => 1 - Math.pow(1 - t, 3);
const eio = (t: number): number =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

if ('scrollRestoration' in history) {
  history.scrollRestoration = 'manual';
}
window.scrollTo(0, 0);

// DOM references
const rootEl = document.documentElement;
const spacerEl = document.getElementById('spacer') as HTMLDivElement;
const shadowEl = document.getElementById('shadow') as HTMLDivElement;
const canvasEl = document.getElementById('gl') as HTMLCanvasElement;
const navEl = document.getElementById('nav') as HTMLElement;

const bg1 = document.querySelector('.bg1') as HTMLDivElement;
const bg2 = document.querySelector('.bg2') as HTMLDivElement;
const bg3 = document.querySelector('.bg3') as HTMLDivElement;
const bg4 = document.querySelector('.bg4') as HTMLDivElement;

const t1 = document.getElementById('t1') as HTMLElement;
const t2 = document.getElementById('t2') as HTMLElement;
const t3 = document.getElementById('t3') as HTMLElement;
const t4 = document.getElementById('t4') as HTMLElement;

const g4 = document.getElementById('g4') as HTMLDivElement;
const g5 = document.getElementById('g5') as HTMLDivElement;
const h5a = document.getElementById('h5a') as HTMLHeadingElement;
const h5b = document.getElementById('h5b') as HTMLHeadingElement;

// Prevent default on all in-page '#' links
document.querySelectorAll<HTMLAnchorElement>('a[href^="#"]').forEach((link) => {
  link.addEventListener('click', (e) => {
    e.preventDefault();
  });
});

// Fallback minimal scroll adapter if unpkg Lenis script failed to load
function createFallbackLenis(): LenisInstance {
  let stopped = false;
  let lastY = window.scrollY;
  let velocity = 0;
  return {
    get scroll() {
      return window.scrollY;
    },
    get velocity() {
      return velocity;
    },
    raf() {
      const y = window.scrollY;
      velocity = y - lastY;
      lastY = y;
    },
    start() {
      stopped = false;
      document.documentElement.classList.remove('lenis-stopped');
    },
    stop() {
      stopped = true;
      document.documentElement.classList.add('lenis-stopped');
    },
    scrollTo(target, opts) {
      if (stopped && !opts?.immediate) return;
      if (typeof target === 'number') {
        window.scrollTo({
          top: target,
          behavior: opts?.immediate ? 'auto' : 'smooth',
        });
      }
    },
  };
}

const lenis: LenisInstance = window.Lenis
  ? new window.Lenis({
      duration: 1.25,
      easing: (t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      wheelMultiplier: 1,
      autoRaf: false,
    })
  : createFallbackLenis();

lenis.scrollTo(0, { immediate: true });
lenis.stop();

// Layout metrics
let W = window.innerWidth;
let H = window.innerHeight;
let DPR = Math.min(window.devicePixelRatio || 1, 2);
let isMobile = false;
let u = 1;
let NAVH = 74;
let H2 = Math.round(H * 0.65);
let MAXA = H + H2;

// Bar and plate placement geometry
let bx = 0;
let by = 0;
let bw = 0;
let px = 0;
let py = 0;
let pw = 0;

const renderer = new ChromaKeyRenderer(canvasEl);

function updateLayout(): void {
  W = window.innerWidth;
  H = window.innerHeight;
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  isMobile = W <= 820 || (W <= 1100 && H > W);
  u = Math.min(W / 1440, H / 900);

  rootEl.classList.toggle('mob', isMobile);
  rootEl.style.setProperty('--u', `${u}px`);

  NAVH = isMobile ? 64 : Math.round(74 * u);
  H2 = isMobile ? H : Math.round(H * 0.65);
  MAXA = H + H2;

  spacerEl.style.height = `${MAXA + H}px`;

  bg1.style.height = `${H}px`;
  t1.style.height = `${H}px`;
  bg2.style.height = `${H2}px`;
  t2.style.height = `${H2}px`;
  bg3.style.height = `${H}px`;
  t3.style.height = `${H}px`;
  bg4.style.height = `${H}px`;
  t4.style.height = `${H}px`;

  if (isMobile) {
    rootEl.style.setProperty('--hy', `${Math.round(Math.max(84, 0.115 * H))}px`);
    rootEl.style.setProperty('--cb', `${Math.round(0.095 * H)}px`);
    rootEl.style.setProperty('--db', `${Math.round(0.045 * H)}px`);
    rootEl.style.setProperty('--chb', `${Math.round(0.03 * H)}px`);
    rootEl.style.setProperty('--cy', `${Math.round(0.5 * H - 24)}px`);

    t2.style.removeProperty('--hy');
    t2.style.removeProperty('--cb');
    t2.style.removeProperty('--cy');
    t2.style.removeProperty('--db');
    t2.style.removeProperty('--chb');
  } else {
    rootEl.style.setProperty('--hy', `${Math.round(H * 0.165)}px`);
    rootEl.style.setProperty('--cb', `${Math.round(53 * u + H * 0.02)}px`);
    rootEl.style.setProperty('--db', `${Math.round(42 * u)}px`);
    rootEl.style.setProperty('--chb', `${Math.round(26 * u + H * 0.02)}px`);
    rootEl.style.setProperty('--cy', `${Math.round(H * 0.165 + 160 * u - 24 * u)}px`);

    t2.style.setProperty('--hy', `${Math.round(H2 * 0.2 + NAVH * 0.2)}px`);
    t2.style.setProperty('--cb', `${Math.round(H2 * 0.085)}px`);
    t2.style.setProperty('--cy', `${Math.round(H2 * 0.2 + NAVH * 0.2 + 136 * u)}px`);
    t2.style.setProperty('--db', `${Math.round(H2 * 0.045)}px`);
    t2.style.setProperty('--chb', `${Math.round(H2 * 0.045)}px`);
  }

  // Bar & plate screen targets (§9.3)
  const barCx = isMobile ? 0.5 * W : 0.4 * W;
  const barCy = isMobile ? 0.47 * H : 0.53 * H;
  const barTw = isMobile ? Math.min(0.78 * W, 0.34 * H) : Math.min(0.39 * W, 0.65 * H);

  const plateCx = isMobile ? 0.5 * W : 0.37 * W;
  const plateCy = isMobile ? 0.55 * H : 0.585 * H;
  const plateTw = isMobile ? Math.min(0.96 * W, 0.5 * H) : Math.min(0.6 * W, 0.99 * H);

  bw = barTw / 0.75;
  bx = barCx - 0.5 * bw;
  by = barCy - 0.47 * bw * CAR;

  pw = plateTw / 0.88;
  px = plateCx - 0.49 * pw;
  py = plateCy - 0.52 * pw * CAR;

  // Floor shadow geometry (§9.4)
  const sw = barTw * 1.05;
  const sh = barTw * 0.13;
  const sx = barCx - sw / 2 + barTw * 0.04;
  const sy = barCy + barTw * 0.36;

  shadowEl.style.width = `${sw}px`;
  shadowEl.style.height = `${sh}px`;
  shadowEl.style.left = `${sx}px`;
  shadowEl.style.top = `${sy}px`;

  renderer.resize(W, H, DPR);
  lenis.resize?.();
  if (state > 3) {
    lenis.scrollTo(MAXA, { immediate: true });
  }
}

let state: 3 | 4 | 5 = 3;

updateLayout();
window.addEventListener('resize', updateLayout);

// Story state
let introStarted = false;
let introDone = false;
let introT = 0;
let introCT = 0;

let Q1 = 0;
let Q2 = 0;
let P3 = 0;
let P4 = 0;

interface StepAnim {
  prop: 'P3' | 'P4';
  from: number;
  to: number;
  start: number;
  end: number;
  landState: 3 | 4 | 5;
  unlockLenis: boolean;
}

let anim: StepAnim | null = null;
let atBottomSince = 0;
let lastStep = -Infinity;
let pending: -1 | 0 | 1 = 0;
let pendingTimer: number | null = null;

function isAtBottomNow(): boolean {
  const sc = lenis.scroll;
  return !anim && sc >= MAXA - 2 && Math.abs(lenis.velocity) < 0.5;
}

// Story sound cue arms
let introSoundPlayed = false;
let pourSoundArmed = true;
let curlsSoundArmed = true;
let lidSoundArmed = false;
let slateSoundArmed = false;
let crackSoundArmed = false;

function isOverlayOpen(): boolean {
  return productModal.isOpen() || bagDrawer.isOpen() || navOverlay.isAnyOpen();
}

function syncLenisStart(): void {
  if (!isOverlayOpen() && introDone && state === 3 && !anim) {
    lenis.start();
  }
}

function goToSection(target: 1 | 2 | 3 | 4 | 5): void {
  const now = performance.now();
  pending = 0;
  clearPendingTimer();

  // Complete intro immediately if user explicitly clicks a nav destination early
  if (!introDone) {
    introStarted = true;
    introDone = true;
    introCT = 2.04;
  }

  if (target === 1) {
    anim = null;
    state = 3;
    P3 = 0;
    P4 = 0;
    lidSoundArmed = false;
    slateSoundArmed = false;
    crackSoundArmed = false;
    syncLenisStart();
    lenis.scrollTo(0, { duration: REDUCED ? 0.01 : 1.1 });
    return;
  }

  if (target === 2) {
    anim = null;
    state = 3;
    P3 = 0;
    P4 = 0;
    lidSoundArmed = false;
    slateSoundArmed = false;
    crackSoundArmed = false;
    syncLenisStart();
    lenis.scrollTo(isMobile ? H : H - Math.round(0.28 * H), {
      duration: REDUCED ? 0.01 : 1.1,
    });
    return;
  }

  if (target === 3) {
    slateSoundArmed = false;
    crackSoundArmed = false;
    P4 = 0;
    lenis.scrollTo(MAXA, { immediate: state > 3 });
    if (state > 3 || P3 > 0) {
      state = 4;
      lenis.stop();
      lidSoundArmed = false;
      soundEngine.playStepReverse();
      const dur = REDUCED ? 0.5 : Math.max(0.45, 1.75 * P3 * 0.7);
      anim = {
        prop: 'P3',
        from: P3,
        to: 0,
        start: now,
        end: now + dur * 1000,
        landState: 3,
        unlockLenis: true,
      };
    } else {
      anim = null;
      state = 3;
      syncLenisStart();
      lenis.scrollTo(MAXA, { duration: REDUCED ? 0.01 : 1.1 });
    }
    return;
  }

  if (target === 4) {
    Q1 = 1;
    Q2 = 1;
    lenis.scrollTo(MAXA, { immediate: true });
    lenis.stop();
    if (P4 > 0) {
      state = 5;
      P3 = 1;
      slateSoundArmed = false;
      crackSoundArmed = false;
      soundEngine.playStepReverse();
      const dur = REDUCED ? 0.5 : Math.max(0.5, 3.2 * P4 * 0.7);
      anim = {
        prop: 'P4',
        from: P4,
        to: 0,
        start: now,
        end: now + dur * 1000,
        landState: 4,
        unlockLenis: false,
      };
    } else if (P3 < 1) {
      state = 4;
      P4 = 0;
      lidSoundArmed = true;
      soundEngine.playDarkDrop();
      const dur = REDUCED ? 0.5 : 1.75 * Math.abs(1 - P3);
      anim = {
        prop: 'P3',
        from: P3,
        to: 1,
        start: now,
        end: now + dur * 1000,
        landState: 4,
        unlockLenis: false,
      };
    } else {
      anim = null;
      state = 4;
    }
    return;
  }

  // target === 5
  Q1 = 1;
  Q2 = 1;
  P3 = 1;
  lenis.scrollTo(MAXA, { immediate: true });
  lenis.stop();
  state = 5;
  if (P4 < 1) {
    slateSoundArmed = P4 < 0.24;
    crackSoundArmed = P4 < 0.66;
    const dur = REDUCED ? 0.5 : 3.2 * Math.abs(1 - P4);
    anim = {
      prop: 'P4',
      from: P4,
      to: 1,
      start: now,
      end: now + dur * 1000,
      landState: 5,
      unlockLenis: false,
    };
  } else {
    anim = null;
  }
}

const bagDrawer = initBagDrawer({
  onOpen: () => {
    navOverlay.closeAll();
    if (productModal.isOpen()) productModal.close();
    lenis.stop();
  },
  onClose: () => {
    syncLenisStart();
  },
  onShopRequested: () => {
    productModal.open('shell');
  },
});

const productModal = initProductModal({
  onOpen: () => {
    navOverlay.closeAll();
    if (bagDrawer.isOpen()) bagDrawer.close();
    lenis.stop();
  },
  onClose: () => {
    syncLenisStart();
  },
  onViewBag: () => {
    bagDrawer.open();
  },
});

const navOverlay = initNavigation({
  onGoToSection: (sec) => {
    goToSection(sec);
  },
  onOpenProduct: (chapter, trigger, opts) => {
    productModal.open(chapter, trigger, opts);
  },
  onOverlayChange: () => {
    if (isOverlayOpen()) {
      lenis.stop();
    } else {
      syncLenisStart();
    }
  },
  onCloseOtherOverlays: () => {
    if (productModal.isOpen()) productModal.close();
    if (bagDrawer.isOpen()) bagDrawer.close();
  },
});

// Nav sound mute/unmute toggle
const navSoundBtn = document.getElementById('nav-sound-btn') as HTMLButtonElement | null;
if (navSoundBtn) {
  const syncSoundBtn = (muted: boolean) => {
    navSoundBtn.classList.toggle('is-muted', muted);
    navSoundBtn.setAttribute('aria-pressed', String(!muted));
    navSoundBtn.setAttribute('aria-label', muted ? 'Unmute sound' : 'Mute sound');
    navSoundBtn.title = muted ? 'Sound off' : 'Sound on';
  };
  navSoundBtn.addEventListener('click', () => {
    const muted = soundEngine.toggleMute();
    syncSoundBtn(muted);
  });
  soundEngine.subscribe(syncSoundBtn);
  syncSoundBtn(soundEngine.isMuted());
}

function startIntro(unlockImmediate = false): void {
  if (introStarted) return;
  introStarted = true;
  if (REDUCED || unlockImmediate) {
    introDone = true;
    introCT = 2.04;
    syncLenisStart();
  }
}

// Media decoder (WebCodecs Worker + Video fallback + Load still)
const media = new StoryMediaProvider(() => {
  startIntro(false);
});

// 12s guarantee timer & 20s failsafe (§7.5)
window.setTimeout(() => {
  if (!introStarted) {
    if (media.isClipReady()) {
      startIntro(false);
    } else {
      // Clip never became ready: unlock scrolling with the still
      startIntro(true);
    }
  }
}, 12000);

window.setTimeout(() => {
  if (!introStarted) {
    startIntro(true);
  } else if (!introDone) {
    introDone = true;
    introCT = 2.04;
    syncLenisStart();
  }
}, 20000);

// Section 1 text reveal (§7.5)
let revealed = false;
const revealEls = Array.from(t1.querySelectorAll<HTMLElement>('.reveal'));

function runReveal(): void {
  if (revealed) return;
  revealed = true;
  if (REDUCED) {
    revealEls.forEach((el) => {
      el.style.opacity = '1';
    });
    return;
  }
  revealEls.forEach((el, i) => {
    const a = el.animate(
      [
        { opacity: 0, transform: 'translateY(14px)' },
        { opacity: 1, transform: 'translateY(0)' },
      ],
      {
        duration: 1000,
        delay: 120 + i * 70,
        easing: 'cubic-bezier(.2,.7,.2,1)',
        fill: 'forwards',
      }
    );
    a.onfinish = () => {
      el.style.opacity = '1';
    };
  });
}

if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(runReveal);
} else {
  runReveal();
}

// 2.5s failsafe forces opacity 1 on section 1 reveal items
window.setTimeout(() => {
  revealEls.forEach((el) => {
    el.style.opacity = '1';
  });
}, 2500);

// Step controller (§7.2, §7.4)
function clearPendingTimer(): void {
  if (pendingTimer !== null) {
    window.clearTimeout(pendingTimer);
    pendingTimer = null;
  }
}

function schedulePending(dir: -1 | 1, waitMs: number): void {
  pending = dir;
  clearPendingTimer();
  pendingTimer = window.setTimeout(() => {
    pendingTimer = null;
    const p = pending;
    pending = 0;
    if (p !== 0) {
      step(p);
    }
  }, Math.max(waitMs, 120));
}

function step(dir: -1 | 1): void {
  if (dir === -1 && state === 3) {
    return;
  }
  if (dir === 1 && state === 5) {
    return;
  }

  const now = performance.now();
  const atBottom = isAtBottomNow();

  // In state 3, only queue/step once the page is at the bottom
  if (state === 3 && dir === 1 && !atBottom) {
    return;
  }

  const timeLeft = anim ? Math.max(0, anim.end - now) : 0;
  const wait = Math.max(lastStep + 1100 - now, timeLeft);

  const canStepState3 =
    state !== 3 ||
    (introDone && Q2 >= 1 && atBottomSince > 0 && now - atBottomSince > 250);

  if (wait > 0 || !canStepState3) {
    const bottomRemain =
      state === 3 && atBottomSince > 0 ? Math.max(0, 250 - (now - atBottomSince)) : 120;
    schedulePending(dir, Math.max(wait, bottomRemain));
    return;
  }

  pending = 0;
  clearPendingTimer();
  lastStep = now;

  if (state === 3 && dir === 1) {
    // 3 -> 4 (P3: 0 -> 1)
    state = 4;
    lenis.stop();
    lidSoundArmed = true;
    soundEngine.playDarkDrop();
    const dur = REDUCED ? 0.5 : 1.75 * Math.abs(1 - P3);
    anim = {
      prop: 'P3',
      from: P3,
      to: 1,
      start: now,
      end: now + dur * 1000,
      landState: 4,
      unlockLenis: false,
    };
  } else if (state === 4 && dir === 1) {
    // 4 -> 5 (P4: 0 -> 1)
    state = 5;
    lenis.stop();
    slateSoundArmed = true;
    crackSoundArmed = true;
    const dur = REDUCED ? 0.5 : 3.2 * Math.abs(1 - P4);
    anim = {
      prop: 'P4',
      from: P4,
      to: 1,
      start: now,
      end: now + dur * 1000,
      landState: 5,
      unlockLenis: false,
    };
  } else if (state === 5 && dir === -1) {
    // 5 -> 4 (P4: 1 -> 0)
    slateSoundArmed = false;
    crackSoundArmed = false;
    soundEngine.playStepReverse();
    const dur = REDUCED ? 0.5 : 3.2 * Math.abs(0 - P4) * 0.7;
    anim = {
      prop: 'P4',
      from: P4,
      to: 0,
      start: now,
      end: now + dur * 1000,
      landState: 4,
      unlockLenis: false,
    };
  } else if (state === 4 && dir === -1) {
    // 4 -> 3 (P3: 1 -> 0)
    lidSoundArmed = false;
    soundEngine.playStepReverse();
    const dur = REDUCED ? 0.5 : 1.75 * Math.abs(0 - P3) * 0.7;
    anim = {
      prop: 'P3',
      from: P3,
      to: 0,
      start: now,
      end: now + dur * 1000,
      landState: 3,
      unlockLenis: true,
    };
  }
}

function nextSection(): void {
  if (!introDone) return;
  if (state === 4 || state === 5) {
    step(1);
    return;
  }
  const sc = lenis.scroll;
  if (sc < H - NAVH - 4) {
    lenis.scrollTo(isMobile ? H : H - Math.round(0.28 * H), { duration: 1.3 });
  } else if (sc < MAXA - 4) {
    lenis.scrollTo(MAXA, { duration: 1.1 });
  } else {
    step(1);
  }
}

document.querySelectorAll<HTMLButtonElement>('.chev').forEach((btn) => {
  btn.addEventListener('click', () => {
    soundEngine.playUiTap();
    nextSection();
  });
});

// Wheel impulse + sustained detector (§7.4)
let lastEvt = 0;
let armed = true;
const hist: number[] = [];

window.addEventListener(
  'wheel',
  (e: WheelEvent) => {
    if (isOverlayOpen()) {
      return;
    }
    if (state > 3 || !introDone) {
      e.preventDefault();
    }

    let d = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    if (e.deltaMode === 1) d *= 33;
    else if (e.deltaMode === 2) d *= window.innerHeight;

    const now = performance.now();
    const gap = now - lastEvt;
    lastEvt = now;

    const mag = Math.abs(d);
    if (mag < 1) return;

    if (gap > 180) {
      hist.length = 0;
      armed = true;
    }

    const prev = hist.slice(-4);
    const avg = prev.length > 0 ? prev.reduce((sum, v) => sum + v, 0) / prev.length : 0;
    const prevMag = hist.length > 0 ? hist[hist.length - 1] : Infinity;

    hist.push(mag);
    if (hist.length > 8) hist.shift();

    if (mag < prevMag * 0.97) {
      armed = true;
    }

    const impulse = armed && (prev.length === 0 || mag > avg * 1.35 + 2);
    if (impulse) {
      armed = false;
    }

    const sustained =
      prev.length >= 2 && mag >= avg * 0.98 && mag >= 8 && now - lastStep >= 1100;

    if (state === 3) {
      if (d > 0 && impulse && isAtBottomNow()) {
        step(1);
      }
    } else {
      if (impulse || sustained) {
        step(d > 0 ? 1 : -1);
      }
    }
  },
  { passive: false }
);

// Touch swipe handling (§7.4)
let touchStartX = 0;
let touchStartY = 0;
let trackingTouch = false;

window.addEventListener(
  'touchstart',
  (e: TouchEvent) => {
    if (isOverlayOpen() || e.touches.length !== 1) return;
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
    trackingTouch = true;
  },
  { passive: true }
);

window.addEventListener(
  'touchmove',
  (e: TouchEvent) => {
    if (isOverlayOpen()) return;
    if (state > 3 || !introDone) {
      e.preventDefault();
    }
  },
  { passive: false }
);

window.addEventListener(
  'touchend',
  (e: TouchEvent) => {
    if (isOverlayOpen() || !trackingTouch || e.changedTouches.length === 0) return;
    trackingTouch = false;
    const dx = touchStartX - e.changedTouches[0].clientX;
    const dy = touchStartY - e.changedTouches[0].clientY;
    if (Math.abs(dy) > 40 && Math.abs(dy) > Math.abs(dx)) {
      const dir: -1 | 1 = dy > 0 ? 1 : -1;
      if (state > 3) {
        step(dir);
      } else if (dir === 1 && isAtBottomNow()) {
        step(1);
      }
    }
  },
  { passive: true }
);

// Keyboard handling (§7.4)
window.addEventListener('keydown', (e: KeyboardEvent) => {
  if (isOverlayOpen()) {
    if (e.key === 'Escape') {
      e.preventDefault();
      if (bagDrawer.isOpen()) bagDrawer.close();
      if (productModal.isOpen()) productModal.close();
      if (navOverlay.isAnyOpen()) navOverlay.closeAll();
    }
    return;
  }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const target = e.target as HTMLElement | null;
  if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
    return;
  }

  let dir: -1 | 0 | 1 = 0;
  if (e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === ' ' || e.code === 'Space') {
    dir = 1;
  } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
    dir = -1;
  }
  if (dir === 0) return;

  if (!introDone) {
    e.preventDefault();
    return;
  }

  if (state > 3) {
    e.preventDefault();
    step(dir);
  } else if (dir === 1 && isAtBottomNow()) {
    e.preventDefault();
    step(1);
  }
});

// Cached DOM state to minimize style thrash
let lastNavBg = '';
let lastNavFg = '';

function setPanel(el: HTMLElement, y: number, visible: boolean): void {
  if (visible) {
    el.style.visibility = 'visible';
    el.style.transform = `translate3d(0, ${y}px, 0)`;
  } else {
    el.style.visibility = 'hidden';
  }
}

// Main rAF loop
let lastNow = performance.now();

function frame(now: number): void {
  lenis.raf(now);

  const dt = Math.min(Math.max((now - lastNow) / 1000, 0), 0.1);
  lastNow = now;

  // 1. Load intro clock (§7.5)
  if (introStarted && !introDone) {
    introT += dt;
    if (introT >= 0.35 && !introSoundPlayed) {
      introSoundPlayed = true;
      soundEngine.playShellOpen();
    }
    const s = seg(introT, 0.35, 2.1);
    introCT = lerp(0, 2.04, eio(s) * 0.25 + s * 0.75);
    if (introT >= 2.1) {
      introDone = true;
      introCT = 2.04;
      syncLenisStart();
    }
  }

  // 2. Phase B running step animation (§7.2)
  if (anim) {
    const durMs = Math.max(1, anim.end - anim.start);
    const t = clamp((now - anim.start) / durMs, 0, 1);
    const val = lerp(anim.from, anim.to, t);
    if (anim.prop === 'P3') {
      P3 = val;
      if (lidSoundArmed && P3 >= 0.56) {
        lidSoundArmed = false;
        soundEngine.playLidSeal();
      }
    } else {
      P4 = val;
      if (slateSoundArmed && P4 >= 0.24) {
        slateSoundArmed = false;
        soundEngine.playSlateLand();
      }
      if (crackSoundArmed && P4 >= 0.66) {
        crackSoundArmed = false;
        soundEngine.playBarCrack();
      }
    }
    if (t >= 1) {
      const doneAnim = anim;
      anim = null;
      state = doneAnim.landState;
      if (doneAnim.unlockLenis) {
        syncLenisStart();
      }
    }
  }

  // 3. Scroll geometry (§6)
  const sc = lenis.scroll;
  const top2 = H - sc;
  const top3 = H + H2 - sc;

  // Bottom dwell tracking for state 3 -> 4 (§7.4)
  if (!anim && sc >= MAXA - 2 && Math.abs(lenis.velocity) < 0.5) {
    if (atBottomSince === 0) {
      atBottomSince = now;
    }
  } else {
    atBottomSince = 0;
  }

  // 4. Phase A time-based beats Q1 (pour) and Q2 (curls) (§7.1)
  if (introDone) {
    const want1 = top2 < 0.5 * H;
    const want2 = top3 < 0.45 * H;

    if (REDUCED) {
      if (want1 && Q2 <= 0) Q1 = 1;
      if (!want1 && Q2 <= 0) Q1 = 0;
      if (want2 && Q1 >= 1) Q2 = 1;
      if (!want2 && P3 <= 0) Q2 = 0;
    } else {
      if (want1 && Q1 < 1 && Q2 <= 0) Q1 += dt / 1.9;
      if (!want1 && Q2 <= 0 && Q1 > 0) Q1 -= dt / (1.9 * 0.6);
      if (want2 && Q1 >= 1 && Q2 < 1) Q2 += dt / 1.0;
      if (!want2 && Q2 > 0 && P3 <= 0) Q2 -= dt / (1.0 * 0.6);
      Q1 = clamp(Q1, 0, 1);
      Q2 = clamp(Q2, 0, 1);
    }

    if (want1 && Q1 > 0.02 && pourSoundArmed) {
      pourSoundArmed = false;
      soundEngine.playKirschPour();
    } else if (Q1 <= 0) {
      pourSoundArmed = true;
    }

    if (want2 && Q2 > 0.02 && curlsSoundArmed) {
      curlsSoundArmed = false;
      soundEngine.playCurlsRain();
    } else if (Q2 <= 0) {
      curlsSoundArmed = true;
    }
  }

  // 5. Panel transforms & visibility (§6)
  const c = eio(seg(P3, 0, 0.38));

  const vis1 = sc < H;
  setPanel(bg1, -sc, vis1);
  setPanel(t1, -sc, vis1);

  const vis2 = top2 < H && top2 > -H2;
  setPanel(bg2, top2, vis2);
  setPanel(t2, top2, vis2);

  const vis3 = top3 < H && c < 1;
  const y3 = top3 + c * H;
  setPanel(bg3, y3, vis3);
  setPanel(t3, y3, vis3);

  const vis4 = c > 0;
  const y4 = -H + c * H;
  setPanel(bg4, y4, vis4);
  setPanel(t4, y4, vis4);

  // Sync active nav link highlight with current section
  const activeSec: 1 | 2 | 3 | 4 | 5 =
    P4 > 0.15 ? 5 : c > 0.5 ? 4 : top3 < H * 0.45 ? 3 : top2 < H * 0.5 ? 2 : 1;
  navOverlay.setActiveSection(activeSec);

  // 6. Section 4 -> 5 inner copy cross-fades (§7.2)
  if (vis4) {
    const xo = seg(P4, 0, 0.15);
    g4.style.opacity = String(1 - ss(xo));
    g4.style.transform = `translate3d(0, ${-(xo * xo * H * 0.3)}px, 0)`;
    g4.style.visibility = xo >= 1 ? 'hidden' : 'visible';

    const xi = seg(P4, 0.09, 0.2);
    if (xi === 0) {
      g5.style.visibility = 'hidden';
      g5.style.opacity = '0';
    } else {
      g5.style.visibility = 'visible';
      g5.style.opacity = String(ss(xi));
      g5.style.transform = `translate3d(0, ${(1 - eo3(xi)) * H * 0.06}px, 0)`;
    }

    const hy5 = ss(seg(P4, 0.92, 1));
    h5a.style.opacity = String(1 - hy5);
    h5b.style.opacity = String(hy5);
  }

  // 7. Nav instant colour switch (§8)
  const navDark = c * H > NAVH * 0.5;
  const navBg = navDark ? '#1A0807' : top3 < NAVH ? '#F8F1E7' : '#F2E8DA';
  const navFg = navDark ? '#F6EADB' : '#2A0F0D';
  if (navBg !== lastNavBg) {
    navEl.style.background = navBg;
    lastNavBg = navBg;
  }
  if (navFg !== lastNavFg) {
    navEl.style.color = navFg;
    lastNavFg = navFg;
  }

  // 8. Clip time from state (§7.3)
  let ct: number;
  if (P4 > 0) {
    ct =
      P4 < 0.62
        ? lerp(7.6, 9.85, seg(P4, 0.2, 0.6))
        : lerp(9.85, 11.8, seg(P4, 0.63, 0.9));
  } else if (P3 > 0) {
    ct = lerp(5.9, 7.6, seg(P3, 0.38, 1));
  } else if (Q2 > 0) {
    ct = lerp(4.4, 5.9, Q2);
  } else if (Q1 > 0) {
    ct = lerp(2.04, 4.4, Q1);
  } else {
    ct = introCT;
  }

  // 9. Floor shadow opacity (§9.4)
  const onRed = clamp(1 - Math.abs(top2 + H2 / 2 - 0.55 * H) / (0.6 * H), 0, 1);
  const shadowOp =
    (1 - seg(P4, 0.2, 0.45)) *
    (introStarted ? 1 : 0) *
    lerp(1, 0.25, c) *
    lerp(1, 0.8, onRed);
  shadowEl.style.opacity = String(shadowOp);

  // 10. Bar-to-plate placement & WebGL2 draw (§9.2, §9.3)
  const m = eio(seg(P4, 0.2, 0.58));
  const fx = lerp(bx, px, m);
  const fy = lerp(by, py, m);
  const fw = lerp(bw, pw, m);
  const fh = fw * CAR;

  const uExt = ct > 2.08 && ct < 4.4 ? Math.max(0, (fy - NAVH) / fh) : 0;
  const uDark = c;

  const sources = media.getDrawSources(ct);
  renderer.draw({
    sourceA: sources.sourceA,
    sourceB: sources.sourceB,
    mix: sources.mix,
    forceUploadA: sources.forceUploadA,
    forceUploadB: sources.forceUploadB,
    fx,
    fy,
    fw,
    fh,
    uExt,
    uDark,
    navH: NAVH,
    viewW: W,
    viewH: H,
  });

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
