# Morello House — Chocolate & Kirsch Scroll Story

An exact recreation of the five-section scroll story for the artisanal chocolatier **Morello House — Chocolate & Kirsch**, pairing a fixed, live-keyed WebGL2 chocolate bar clip with smooth scrolling across sections 1–3 and gesture-driven timed transitions across sections 3–5.

## User Review & Critical Decisions

> [!IMPORTANT]
> All three architectural preferences from clarification are locked into this plan and govern the build.

- **Confirmed Architecture**: Exact vanilla DOM, plain CSS, and native WebGL2 runtime hosted directly inside the Vite shell, using only **Lenis 1.1.13** (smooth scrolling) and **mp4box 0.5.2** (inside a Blob Web Worker) with zero extra UI frameworks or runtime libraries.
- **Confirmed Interactions**: Strictly faithful links and scroll-only interactions—navigation links point to `/` (in-page `#` links prevent default), the chevron advances sections via `nextSection()`, and all buttons, icons, and the mobile burger icon preserve the exact visual design without unsolicited drawers or popups.
- **Confirmed Playback Resilience**: Primary playback decodes the 306-frame H.264 clip in a Blob Web Worker via `mp4box` + `VideoDecoder` (WebCodecs) with a 48-entry `ImageBitmap` LRU cache, paired with an automatic CORS `<video>` fallback routed through the same WebGL2 chroma-key shader if WebCodecs is unsupported or fails, plus the original WebP load-still failsafe.

---

## 1. Overview & Core Concept

- **What It Does**: Tells the complete five-stage craft story of a single milk-chocolate kirsch cherry bar using one continuous 12.24-second chroma-keyed video clip pinned to the left half of the viewport while editorial typography, rich radial backdrops, and a solid navigation bar transition around it.
- **Target Audience / Persona**: Visitors and luxury confectionery buyers exploring a flagship boutique brand story on desktop, tablet, and mobile browsers.
- **Key Value**: Delivers seamless, frame-accurate visual storytelling—combining fluid natural scroll in the opening acts with choreographed, un-droppable timed gestures for the dramatic dark-slate sealing and cracking finale—without green-screen artifacts or frame clipping.

---

## 2. User Experience & Visual Design

### Key User Flows

1. **Load Intro (Locked Scroll)**: The WebP load still displays the intact solid bar through the live WebGL2 chroma keyer while the Web Worker decodes the H.264 stream. Once fonts are ready, Section 1 elements (`h1`, copy, chevron, dashes, chat) reveal smoothly (`opacity 0 → 1`, `translateY(14px) → 0`, staggered `120 + i × 70 ms`). Once 56 frames are decoded (or after the failsafe), the intro holds `0.35 s` and plays `0 → 2.04 s` over `1.75 s` to crack open the hollow shell before unlocking Lenis scrolling.
2. **Phase A — Free Smooth Scroll (Sections 1 → 2 → 3)**: Lenis smoothly scrolls the page over `#spacer` (`MAXA + H`) while the bar remains pinned in place:
   - **Section 1 → 2 ("Red at Heart")**: The burgundy section (`65%` viewport height on desktop, `100%` on mobile) slides up under the solid cream nav. Crossing halfway triggers `Q1` (`2.04 → 4.4 s`, `1.9 s` duration): kirsch cherries and dark syrup pour in from behind the nav bar (`uExt` extends the quad top edge upward to `NAVH`).
   - **Section 2 → 3 ("Curls Within")**: The warm ivory section rises, instantly switching the nav background to `#F8F1E7` once it reaches the nav bottom. Once `Q1` completes and Section 3 passes `45%` height, `Q2` (`4.4 → 5.9 s`, `1.0 s` duration) rains dark-chocolate curls over the cherries. Reversing scroll rewinds curls first, then the pour, at `1 / 0.6` speed.
3. **Phase B — Timed Gesture Steps (Sections 3 → 4 → 5)**: Once settled at the bottom of Section 3 (`Q2 ≥ 1`, at bottom `> 250 ms`), wheel impulse/sustained gestures, vertical swipes (`> 40 px`), arrow/Page/Space keys, or the chevron trigger locked timed transitions (`lenis.stop()`):
   - **Step 3 → 4 (`P3`, `1.75 s`)**: Over `0 → 0.38`, the dark section (`#1A0807`) descends from the top (`easeInOutCubic`), pushing Section 3 downward, flipping the nav dark instantly when halfway across `NAVH`, and dimming the chocolate bar by 10% (`uDark = c`). Over `0.38 → 1.0`, the chocolate lid drops and seals the shell (`5.9 → 7.6 s`) beside *"SEALED IN CHOCOLATE"*.
   - **Step 4 → 5 (`P4`, `3.2 s`)**: Section 4 copy exits upward while *"MADE TO CRACK"* rises in (`0.09 → 0.20`). Between `0.20 → 0.60`, the dark slate plate rises (`7.6 → 9.85 s`), the bar frame interpolates smoothly to the plate target anchor, and the DOM floor shadow fades out. Between `0.63 → 0.90`, the bar snaps open (`9.85 → 11.8 s`), revealing cherries and crumbs, and from `0.92 → 1.0`, the headline cross-fades to *"CHERRY INSIDE"*.
4. **Reverse & Queued Input**: Any upward gesture in states 4 or 5 plays the step backwards at `0.7×` duration, returning smoothly to free Lenis scrolling upon landing back in state 3. Rapid or sustained wheel spins throttle to at most one step per `1.1 s` and queue one deep so gestures are never dropped or stuck.

### Visual Identity & Theme

- **Aesthetic Direction**: Refined European chocolatier editorial—high-contrast classical serif display paired with restrained modern sans-serif copy, generous negative space, crisp hairline dividers, and tactile warm-to-obsidian tonal shifts.
- **Color Palette & Radial Atmospheres**:
  - `ink` `#2A0F0D` (dark typography, Section 1 chat bubble), `light` `#F6EADB` (light typography on red/dark), `button-on-red` `#F8EDE3`
  - `cream` `#F2E8DA` (Section 1 radial `#F7EFE4 → #F2E8DA → #EADCC8`; Sections 1–2 nav)
  - `red` `#8E2A2C` (Section 2 radial `#9A3234 → #8E2A2C → #7A2224`; Section 3 filled CTA & chat)
  - `cream2` `#F8F1E7` (Section 3 radial `#FBF6EE → #F8F1E7 → #EFE3D2`; Section 3 nav)
  - `dark` `#1A0807` (Sections 4–5 radial `#2A120D → #1A0807 → #120504`; dark nav)
- **Typography & Responsive Unit**:
  - Self-hosted woff2 **Prata 400** (`font-display: swap`) for the `"MORELLO HOUSE"` wordmark and all uppercase `72u` headlines (`line-height: 1.11`, `letter-spacing: -0.008em`).
  - Self-hosted woff2 **Inter variable 400–600** (`font-display: swap`) for navigation (`18u`), body copy (`18.5u`, `max-width: 380u`), pill CTA labels (`15u`, `600`, `0.15em` tracking), and logo subtitle (`9.5u`, `500`, `0.34em` tracking).
  - Global desktop scale unit `--u = min(innerWidth / 1440, innerHeight / 900) px` recomputed on resize, paired with dedicated mobile/tablet layout rules when `W <= 820` or portrait `W <= 1100`.
- **Interactive Feedback & Reduced Motion**:
  - Outline pill buttons invert smoothly over `0.25 s` using each section's `--hov` token; Section 3's filled red CTA shifts to `#7A2224`.
  - All moving layers animate exclusively with compositor `translate3d(0, y, 0)` and `opacity`, toggling `visibility: hidden` off-screen.
  - Under `prefers-reduced-motion: reduce`: intro jumps straight to `2.04 s`, `Q1`/`Q2` snap immediately, Phase B steps compress to `0.5 s`, and CSS transitions are disabled.

---

## 3. Key Product Decisions & Trade-Offs

- **WebCodecs Worker + `<video>` Fallback**:
  - *Chosen Approach*: Demux the single-keyframe H.264 MP4 in a Blob Web Worker (`mp4box 0.5.2`) into `VideoDecoder`, rasterize frames at `810×1080` (`image/jpeg` @ 0.9) into a main-thread map with a 48-slot `ImageBitmap` LRU cache and `i - 3 … i + 8` look-ahead; automatically activate a muted, CORS-enabled `<video>` element seeking to `ct` if `VideoDecoder` is missing or errors.
  - *Why*: Because the source MP4 has only one keyframe across 306 frames, standard `<video>` scrubbing stutters heavily on reverse playback; pre-decoded frames make bidirectional scrubbing and fractional frame cross-fading (`uA`/`uB` with `uMix`) instantaneous while the fallback prevents a dead experience on non-WebCodecs browsers.
- **Self-Hosted WOFF2 Fonts**:
  - *Chosen Approach*: Bundle local Prata 400 and Inter variable 400–600 `.woff2` font files directly in the project's static assets with `@font-face` declarations (`font-display: swap`), avoiding runtime dependency on external font CDNs.
  - *Why*: Guarantees deterministic `document.fonts.ready` timing for the Section 1 text reveal and matches the self-hosted requirement cleanly within Vite builds.
- **Direct Vanilla DOM Entry Inside Vite**:
  - *Chosen Approach*: Serve the exact fixed-layer DOM stack (`#spacer`, `#bgs`, `#shadow`, `canvas#gl`, `#texts`, `nav`) and plain CSS directly via Vite's HTML entry and a clean TypeScript/JS runtime module loading Lenis 1.1.13, without React reconciliation overhead in the 60fps rAF loop.
  - *Why*: Preserves 1:1 fidelity with every ID, class, CSS custom property, and compositor transform specified in the brief while remaining cleanly buildable and verifiable with `npm run build` and `npm run lint`.

---

## 4. Technical Architecture & Data Strategy

### System & Render Pipeline Diagram

```
┌─────────────────────────────────────────────────────────────────────────┐
│                          INPUT & TIMING LAYER                           │
│  Lenis 1.1.13 (Phase A)   Wheel Impulse+Sustained   Touch / Keys / Chev │
└───────────────┬──────────────────────┬────────────────────────┬─────────┘
                │ sc, velocity         │ step(±1), pending      │ nextSection()
                ▼                      ▼                        ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                    STORY STATE MACHINE (Single rAF Loop)                │
│  • Intro clock (0.35s hold + 1.75s crack → 2.04s)                       │
│  • Phase A beats: Q1 (pour 1.9s), Q2 (curls 1.0s), reverse at 1/0.6×    │
│  • Phase B steps: P3 (dark drop + lid 1.75s), P4 (plate + crack 3.2s)   │
│  • Clip Time (ct) & Placement Anchor Interpolator (Bar ↔ Plate)         │
└───────────┬──────────────────────────┬────────────────────────┬─────────┘
            │ transforms & visibility  │ shadow & nav theme     │ ct, uExt, uDark
            ▼                          ▼                        ▼
┌────────────────────────┐  ┌─────────────────────┐  ┌────────────────────┐
│  FIXED DOM STACK       │  │  NAV & FLOOR SHADOW │  │  WEBGL2 RENDERER   │
│  z:0  #bgs (.bg1–.bg4) │  │  z:5  nav (instant  │  │  z:2  canvas#gl    │
│  z:3  #texts (#t1–#t4) │  │       cream/cream2/ │  │  Premultiplied     │
│       #t4 → #g4 + #g5  │  │       dark switch)  │  │  Chroma Key +      │
│  flow #spacer (MAXA+H) │  │  z:1  #shadow       │  │  Despill + Grade + │
└────────────────────────┘  └─────────────────────┘  │  Frame Cross-Fade  │
                                                     └─────────▲──────────┘
                                                               │ uA, uB textures
                                         ┌─────────────────────┴──────────────┐
                                         │        MEDIA FRAME PROVIDER        │
                                         │  1. Load Still (CORS WebP)         │
                                         │  2. Blob Worker: mp4box 0.5.2 +    │
                                         │     VideoDecoder → 810×1080 JPEG → │
                                         │     48-slot ImageBitmap LRU + LA   │
                                         │  3. Fallback: CORS <video> element │
                                         └────────────────────────────────────┘
```

### Data Model & Core State

- **Viewport & Layout Metrics**: `W`, `H`, `DPR (≤ 2)`, `isMobile (W ≤ 820 || (W ≤ 1100 && H > W))`, `u`, `NAVH`, `H2`, `MAXA`, and per-section CSS custom properties (`--u`, `--hy`, `--cb`, `--db`, `--chb`, `--cy`).
- **Story State**: `state` (`3 | 4 | 5`), `introStarted`, `introDone`, `introT`, `introCT`, `Q1` (`0..1`), `Q2` (`0..1`), `P3` (`0..1`), `P4` (`0..1`), active step animation descriptor (`anim`), bottom dwell timestamp (`atBottomSince`), and gesture queue (`lastStep`, `pending`, `pendingTimer`).
- **Wheel Detector State**: `lastEvt`, magnitude history buffer (max 8 entries), and `armed` boolean—implementing the exact impulse (`> avg × 1.35 + 2`) and sustained (`≥ 2` samples, `≥ avg × 0.98`, `≥ 8`, `≥ 1100 ms`) triggers without quiet-gap deadlock.
- **Media & GL State**: `frames[0..305]` blob array, `bitmapCache` (Map LRU, cap 48, closing evicted `ImageBitmap`s), `stillImg`, optional fallback `<video>`, and WebGL2 texture upload tracking (`texASrc`, `texBSrc`) to avoid redundant `texImage2D` calls.

### Interactive Component & State Mapping

- **Navigation Bar (`nav`)**: Computes `navDark = c × H > NAVH × 0.5` each frame and switches `background` (`#1A0807` / `#F8F1E7` / `#F2E8DA`) and `color` (`#F6EADB` / `#2A0F0D`) instantaneously; in-page `#` links intercept click with `preventDefault()`.
- **Next Chevron (`.chev`)**: Invokes `nextSection()`—advancing via Lenis `scrollTo` across Phase A (`H - round(0.28H)` on desktop or `H` on phones, then `MAXA`), or dispatching `step(+1)` once at `MAXA` or in states 4–5.
- **WebGL2 Quad & Shader**: Maps the 3:4 clip (`CAR = 1440 / 1080`) via bar `(0.50, 0.47, 0.75)` and plate `(0.49, 0.52, 0.88)` anchors, eases placement across `seg(P4, 0.2, 0.58)`, computes `uExt = max(0, (frameTop - NAVH) / frameHeight)` during `2.08 < ct < 4.4`, and uploads only changed texture sources for `floor(f)` and `floor(f) + 1`.
- **Floor Shadow (`#shadow`)**: Tracks bar target geometry (`1.05×` width, `0.13×` height, offset `+0.04 tw` X and `+0.36 tw` Y) and modulates opacity by plate arrival, intro start, dark descent `c`, and red section proximity `onRed`.
