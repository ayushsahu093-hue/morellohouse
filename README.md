# Morello House — Chocolate & Kirsch

Morello House is a frontend portfolio project that presents a handcrafted milk chocolate and kirsch cherry bar through a five-chapter, scroll-driven story. The experience follows the chocolate shell, kirsch filling, chocolate curls, packaging, and serving ritual. As visitors scroll, the page synchronizes the product footage with chapter transitions, copy, and optional sound effects.

The site also includes a storefront prototype. Visitors can open product details from the story, choose a box size and quantity, add gift wrapping and a personal message, and review their selections in a shopping bag. Search and navigation help visitors move between the story, product details, and the atelier tasting experience.

## Features

- **Scroll-driven storytelling.** Scroll position and chapter transitions control video playback and reveal product details at each stage of the story.
- **WebGL2 video rendering.** A chroma-key shader removes the source footage’s background so the chocolate can appear against the changing page backgrounds. A worker decodes video frames through WebCodecs when supported, with an HTML video fallback.
- **Product configuration and shopping bag.** The product drawer supports three box sizes, quantity selection, gift wrapping, and a gift message. The bag updates quantities and calculates subtotals from the current selection.
- **Navigation and search.** Visitors can jump to story chapters, find product and gift options, or open the atelier tasting panel. The site includes a mobile navigation drawer.
- **Motion and audio controls.** The experience adapts selected animations to the system’s reduced-motion preference and includes a sound toggle.

## Technical Overview

The application uses TypeScript, HTML, and CSS, with Vite producing the static production build. `src/main.ts` coordinates scroll input, chapter transitions, and video timing. `src/decoder.ts` handles media loading and frame selection, while `src/webgl.ts` draws the selected frames. The product drawer and shopping bag share a cart store that manages item options, quantities, and pricing across both views.

## Live Demo


Open  with https://morellohouse.netlify.app/ 
Run the production build locally from the repository root to try the demo.

```sh
npm ci
npm run build
npm run preview
```

 once Vite starts. Scroll through the story, open the product drawer, and add a gift-wrapped item to the bag to try the main interactions.

## Demo Scope

Checkout and tasting reservations generate demonstration confirmations in the browser. Live ordering, payment processing, and reservation storage would require backend integrations. The chat buttons are placeholders.

## Local Development

Use Node.js 22.12 or newer on the Node.js 22 release line and npm. Node.js 24 was also used to verify the build.

```sh
git clone https://github.com/ayushsahu093-hue/morellohouse.git
cd morellohouse
npm ci
npm run dev
```

Open  with https://morellohouse.netlify.app/ 
Run `npm run lint` to check TypeScript. Local development and builds work without a `.env` file.

## Project Structure

| Path | Purpose |
| --- | --- |
| `index.html` | Page markup, story chapters, and dialog structure |
| `src/main.ts`, `src/index.css` | Scroll interactions and site styling |
| `src/decoder.ts`, `src/webgl.ts` | Video decoding and WebGL2 rendering |
| `src/modal.ts`, `src/bag.ts`, `src/cart.ts` | Product options, shopping bag, and cart state |
| `src/nav.ts`, `src/sound.ts` | Navigation, tasting reservations, and audio |
| `vite.config.ts`, `tsconfig.json`, `netlify.toml` | Build, type checking, and Netlify configuration |

## Deployment

On Netlify, import the GitHub repository. The included `netlify.toml` selects Node.js 22, runs `npm run build`, and publishes `dist/`. On another static host, run the same build and serve the contents of `dist/` from the domain root over HTTPS.

Before publishing, add `public/fonts/prata-400.woff2` and `public/fonts/inter-var.woff2`. The page uses fallback fonts until those files are available. The story video and still image load from external URLs defined in `src/decoder.ts`.
