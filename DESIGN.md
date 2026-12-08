# Design System Specification (Architectural Grid-Rail Minimalism)

> **Reference Source:** `https://siddupatel-00.github.io/`
> **Observed Stack:** Next.js static export + Tailwind CSS v4.3.3 + shadcn/ui (Neutral theme) + Radix UI + Framer Motion + Lucide React + Sonner
> **Fonts:** `Geist` (Sans, variable `100–900`) & `Geist Mono` (Monospace, variable `100–900`)

---

## Implementation Notes & Quick Setup

### Font Stacks & CDN Setup
- **Primary Sans:** `'Geist', 'Geist Fallback', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif`
- **Monospace:** `'Geist Mono', 'Geist Mono Fallback', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace`

For CDN-connected web apps:
```html
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Geist+Mono:wght@100..900&family=Geist:wght@100..900&display=swap" rel="stylesheet">
```

> **Note for Zero-CDN / Offline Projects (e.g., `Alltools`):** Bundle `Geist` and `Geist Mono` `.woff2` files locally via `@font-face` (`font-weight: 100 900; font-display: swap;`), or retain locally vendored neutral geometric sans/mono faces (such as IBM Plex Sans / IBM Plex Mono) while adhering strictly to the size, weight, tracking, and line-height tokens below.

Metric-matched fallback declarations (observed on the reference site to prevent layout shift before webfont hydration):
```css
@font-face {
  font-family: "Geist Fallback";
  src: local("Arial");
  ascent-override: 95.94%;
  descent-override: 28.16%;
  line-gap-override: 0%;
  size-adjust: 104.76%;
}

@font-face {
  font-family: "Geist Mono Fallback";
  src: local("Arial");
  ascent-override: 74.67%;
  descent-override: 21.92%;
  line-gap-override: 0%;
  size-adjust: 134.59%;
}
```

### Core CSS Custom Properties (`:root` Light & `.dark` Dark)
Dark mode is the default initial state (`<html class="scroll-smooth dark" style="color-scheme: dark;">`), with first-class Light mode parity (`<html class="scroll-smooth light" style="color-scheme: light;">`).

```css
:root {
  --radius: 0.625rem; /* 10px */
  --background: oklch(100% 0 0);
  --foreground: oklch(14.5% 0 0);
  --card: oklch(100% 0 0);
  --card-foreground: oklch(14.5% 0 0);
  --popover: oklch(100% 0 0);
  --popover-foreground: oklch(14.5% 0 0);
  --primary: oklch(20.5% 0 0);
  --primary-foreground: oklch(98.5% 0 0);
  --secondary: oklch(97% 0 0);
  --secondary-foreground: oklch(20.5% 0 0);
  --muted: oklch(97% 0 0);
  --muted-foreground: oklch(55.6% 0 0);
  --accent: oklch(97% 0 0);
  --accent-foreground: oklch(20.5% 0 0);
  --destructive: oklch(57.7% 0.245 27.325);
  --border: oklch(92.2% 0 0);
  --input: oklch(92.2% 0 0);
  --ring: oklch(70.8% 0 0);
  --chart-1: oklch(64.6% 0.222 41.116);
  --chart-2: oklch(60% 0.118 184.704);
  --chart-3: oklch(39.8% 0.07 227.392);
  --chart-4: oklch(82.8% 0.189 84.429);
  --chart-5: oklch(76.9% 0.188 70.08);
  --sidebar: oklch(98.5% 0 0);
  --sidebar-foreground: oklch(14.5% 0 0);
  --sidebar-primary: oklch(20.5% 0 0);
  --sidebar-primary-foreground: oklch(98.5% 0 0);
  --sidebar-accent: oklch(97% 0 0);
  --sidebar-accent-foreground: oklch(20.5% 0 0);
  --sidebar-border: oklch(92.2% 0 0);
  --sidebar-ring: oklch(70.8% 0 0);
  --edge: var(--border);
}

@supports (color: color-mix(in lab, red, red)) {
  :root {
    --edge: color-mix(in oklab, var(--border) 85%, var(--background));
  }
}

.dark {
  --background: oklch(14.5% 0 0);
  --foreground: oklch(98.5% 0 0);
  --card: oklch(20.5% 0 0);
  --card-foreground: oklch(98.5% 0 0);
  --popover: oklch(20.5% 0 0);
  --popover-foreground: oklch(98.5% 0 0);
  --primary: oklch(92.2% 0 0);
  --primary-foreground: oklch(20.5% 0 0);
  --secondary: oklch(26.9% 0 0);
  --secondary-foreground: oklch(98.5% 0 0);
  --muted: oklch(26.9% 0 0);
  --muted-foreground: oklch(70.8% 0 0);
  --accent: oklch(26.9% 0 0);
  --accent-foreground: oklch(98.5% 0 0);
  --destructive: oklch(70.4% 0.191 22.216);
  --border: oklch(100% 0 0 / 0.1);
  --input: oklch(100% 0 0 / 0.15);
  --ring: oklch(55.6% 0 0);
  --chart-1: oklch(48.8% 0.243 264.376);
  --chart-2: oklch(69.6% 0.17 162.48);
  --chart-3: oklch(76.9% 0.188 70.08);
  --chart-4: oklch(62.7% 0.265 303.9);
  --chart-5: oklch(64.5% 0.246 16.439);
  --sidebar: oklch(20.5% 0 0);
  --sidebar-foreground: oklch(98.5% 0 0);
  --sidebar-primary: oklch(48.8% 0.243 264.376);
  --sidebar-primary-foreground: oklch(98.5% 0 0);
  --sidebar-accent: oklch(26.9% 0 0);
  --sidebar-accent-foreground: oklch(98.5% 0 0);
  --sidebar-border: oklch(100% 0 0 / 0.1);
  --sidebar-ring: oklch(55.6% 0 0);
  --edge: var(--border);
}

@supports (color: color-mix(in lab, red, red)) {
  .dark {
    --edge: color-mix(in oklab, var(--border) 74%, var(--background));
  }
}
```

---

## 1. Visual Theme & Atmosphere

This design system embodies **Architectural Blueprint-Rail Minimalism** (drawing from Vercel, shadcn/ui, and Chanh Dai's grid-framed editorial aesthetic). Rather than floating cards in unbounded blank whitespace or relying on glowing gradients, every band on the page—header, hero, content sections, and footer—sits cleanly locked between two continuous `1px` vertical architectural guide rails (`max-width: 1024px`).

**Key Characteristics:**
- **Dark-first canvas, full light parity:** Opens in deep neutral carbon (`#0a0a0a`) with crisp off-white ink (`#fafafa`) and seamlessly flips to stark paper white (`#ffffff`) with carbon ink (`#0a0a0a`).
- **Strict achromatic foundation:** All base surfaces, text inks, inputs, and borders use zero-chroma `oklch(... 0 0)` neutrals.
- **Architectural framing & hatch dividers:** Continuous `1px` `--edge` vertical side rails run edge-to-edge vertically, segmented horizontally by `32px`-tall `315deg` diagonal-hatched ribbons and `40px`-tall hairline-bordered section heading bars.
- **Dot-matrix hero field:** The top `45%–50%` of the hero block renders a `10px × 10px` micro-dot radial matrix (`1.5px` dots in `--edge`), anchoring the circular avatar with a stepped `ring-offset` frame.
- **Disciplined typographic restraint:** Display headings top out at `24px` (`text-2xl`), letting structural borders, negative space inside rails, and `Geist` / `Geist Mono` pairing establish hierarchy without oversized marketing hype.
- **Surgical chromatic punctuation:** Color appears only where semantically meaningful—verified identity blue (`#1d9bf0`) on the `20×20px` badge, 5-step emerald (`#002c22`–`#00d492`) on contribution heatmaps, semantic destructive/toast states, and multi-color product/tool icons.
- **Border-first flat elevation:** Hierarchy uses hairline borders (`--edge` and `--border`) and `1px` nested bezels rather than heavy drop shadows (`shadow-xs` / `shadow-sm` appear only subtly on interactive hover frames and showcase wrappers).

---

## 2. Color Palette & Roles

### Core Surface & Ink Tokens (Achromatic Neutral Scale)

| Token | Role | Light (`:root`) OKLCH | Light Hex / RGBA | Dark (`.dark`) OKLCH | Dark Hex / RGBA |
|---|---|---|---|---|---|
| `--background` | Page canvas & nested window bg | `oklch(100% 0 0)` | `#ffffff` | `oklch(14.5% 0 0)` | `#0a0a0a` |
| `--foreground` | Base text & icon foreground | `oklch(14.5% 0 0)` | `#0a0a0a` | `oklch(98.5% 0 0)` | `#fafafa` |
| `--card` / `--popover` | Elevated surface / detail card | `oklch(100% 0 0)` | `#ffffff` | `oklch(20.5% 0 0)` | `#171717` |
| `--card-foreground` / `--popover-foreground` | Ink on cards & popovers | `oklch(14.5% 0 0)` | `#0a0a0a` | `oklch(98.5% 0 0)` | `#fafafa` |
| `--primary` | Headings, strong labels, inverted tooltips | `oklch(20.5% 0 0)` | `#171717` | `oklch(92.2% 0 0)` | `#e5e5e5` |
| `--primary-foreground` | Text inside `--primary` fills | `oklch(98.5% 0 0)` | `#fafafa` | `oklch(20.5% 0 0)` | `#171717` |
| `--secondary` / `--muted` / `--accent` | Showcase well bg, pill fills, hover tint | `oklch(97% 0 0)` | `#f5f5f5` | `oklch(26.9% 0 0)` | `#262626` |
| `--secondary-foreground` / `--accent-foreground` | Ink on secondary/hover fills | `oklch(20.5% 0 0)` | `#171717` | `oklch(98.5% 0 0)` | `#fafafa` |
| `--muted-foreground` | Descriptions, nav links, captions, timestamps | `oklch(55.6% 0 0)` | `#737373` | `oklch(70.8% 0 0)` | `#a1a1a1` |

### Structural Hairlines, Controls & Focus Ring

| Token | Role | Light Value | Dark Value |
|---|---|---|---|
| `--edge` | Primary vertical rails, header/footer lines, section header borders, hero dots, dashed cards | `color-mix(in oklab, var(--border) 85%, var(--background))` (`#e9e9e9`) | `color-mix(in oklab, var(--border) 74%, var(--background))` (composited `#202020` over `#0a0a0a`) |
| `--border` | Card outer/inner borders, hatch pattern lines (`70%`/`90%`), pill borders | `oklch(92.2% 0 0)` (`#e5e5e5`) | `oklch(100% 0 0 / 0.1)` (`rgba(255, 255, 255, 0.10)`, composited `#232323`) |
| `--input` | Outline button fill/border in dark mode, input chrome | `oklch(92.2% 0 0)` (`#e5e5e5`) | `oklch(100% 0 0 / 0.15)` (`rgba(255, 255, 255, 0.15)`, composited `#2f2f2f`) |
| `--ring` | `3px` keyboard focus ring (`--ring` at `50%` opacity) | `oklch(70.8% 0 0)` (`#a1a1a1`) | `oklch(55.6% 0 0)` (`#737373`) |

Additional neutral utility shades used in heatmap empty states and code line numbers:
- `neutral-200`: `oklch(92.2% 0 none)` (`#e5e5e5`)
- `neutral-300`: `oklch(87% 0 none)` (`#d4d4d4`)
- `neutral-600`: `oklch(43.9% 0 none)` (`#525252`) — Shiki line-number gutter text
- `neutral-700`: `oklch(37.1% 0 none)` (`#404040`)
- `neutral-800`: `oklch(26.9% 0 none)` (`#262626`)

### Semantic, Accent & Data Visualization Palette

- **Verified Identity Accent:** `#1d9bf0` (Twitter/X verification blue; reserved exclusively for the `20×20px` verified badge adjacent to the hero `<h1>`).
- **Destructive:** Light `oklch(57.7% 0.245 27.325)` (`#e7000b`) | Dark `oklch(70.4% 0.191 22.216)` (`#ff6467`).
- **5-Step Emerald Activity / Heatmap Scale:**

| Level | Light Fill & Border | Light Hex (Fill) | Dark Fill & Border | Dark Hex (Fill) |
|---|---|---|---|---|
| Level 0 (Empty) | `neutral-200` + `neutral-300/40` border | `#e5e5e5` | `neutral-800/80` + `neutral-700/30` border | `rgba(38, 38, 38, 0.80)` |
| Level 1 | `emerald-300` + `emerald-400/40` border | `#5ee9b5` | `emerald-950` + `emerald-800/50` border | `#002c22` |
| Level 2 | `emerald-400` + `emerald-500/40` border | `#00d492` | `emerald-800` + `emerald-700/60` border | `#006045` |
| Level 3 | `emerald-500` + `emerald-600/40` border | `#00bc7d` | `emerald-600` + `emerald-500/60` border | `#009966` |
| Level 4 (Peak) | `emerald-600` + `emerald-700/40` border | `#009966` | `emerald-400` + `emerald-300/60` border | `#00d492` |

- **Metric Highlight:** `text-emerald-500` (`#00bc7d`) in light mode, `dark:text-emerald-400` (`#00d492`) in dark mode. *(See Section 8 on Light-mode text contrast.)*
- **Chart Palette Tokens:**
  - Light: `--chart-1` `#f54900`, `--chart-2` `#009689`, `--chart-3` `#104e64`, `--chart-4` `#ffb900`, `--chart-5` `#fe9a00`
  - Dark: `--chart-1` `#1447e6`, `--chart-2` `#00bc7d`, `--chart-3` `#fe9a00`, `--chart-4` `#ad46ff`, `--chart-5` `#ff2056`
- **Toast Semantic Tokens (Sonner):**
  - Light: Success `hsl(143 85% 96%)` bg / `hsl(145 92% 87%)` border / `hsl(140 100% 27%)` text; Info `hsl(208 100% 97%)` / `hsl(221 91% 93%)` / `hsl(210 92% 45%)`; Warning `hsl(49 100% 97%)` / `hsl(49 91% 84%)` / `hsl(31 92% 45%)`; Error `hsl(359 100% 97%)` / `hsl(359 100% 94%)` / `hsl(360 100% 45%)`.
  - Dark: Normal `#000000` bg (`#1f1f1f` hover) / `#333333` border; Success `hsl(150 100% 6%)` / `hsl(147 100% 12%)` / `hsl(150 86% 65%)`; Info `hsl(215 100% 6%)` / `hsl(223 43% 17%)` / `hsl(216 87% 65%)`; Warning `hsl(64 100% 6%)` / `hsl(60 100% 9%)` / `hsl(46 87% 65%)`; Error `hsl(358 76% 10%)` / `hsl(357 89% 16%)` / `hsl(358 100% 81%)`.

### WCAG Contrast Verification Summary
- **Dark Mode:** `--foreground` (`#fafafa`) on `--background` (`#0a0a0a`) = **18.96:1** (AAA); `--primary` (`#e5e5e5`) on `#0a0a0a` = **15.72:1** (AAA); `--muted-foreground` (`#a1a1a1`) on `#0a0a0a` = **7.63:1** (AAA); `--muted-foreground` on `--card` (`#171717`) = **6.91:1** (AA/AAA); `emerald-400` (`#00d492`) on `#0a0a0a` = **10.24:1** (AAA).
- **Light Mode:** `--foreground` (`#0a0a0a`) on `--background` (`#ffffff`) = **19.79:1** (AAA); `--primary` (`#171717`) on `#ffffff` = **17.91:1** (AAA); `--muted-foreground` (`#737373`) on `#ffffff` = **4.73:1** (AA); `emerald-500` (`#00bc7d`) on `#ffffff` = **2.46:1** (graphical cell fill OK; use `emerald-700` `#007a55` if strict AA text contrast is required on small numbers).

---

## 3. Typography Rules

### Font Families & Global Rendering
- **Primary Sans (`--font-geist-sans`):** `Geist, "Geist Fallback", system-ui, sans-serif` (weights `400`, `500`, `600`, `700`).
- **Monospace (`--font-geist-mono`):** `"Geist Mono", "Geist Mono Fallback", ui-monospace, monospace` (weights `400`, `500`).
- **Global Antialiasing:** `.antialiased` (`-webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale;`) applied directly to `<body>`.

### Typography Hierarchy

| Role | Family | Size (Mobile → Desktop) | Weight | Line Height | Letter Spacing | Usage |
|---|---|---|---|---|---|---|
| Display / Utility 3XL | Geist Sans | `1.875rem` (`30px`) | `700` | `1.2` (`36px`) | `-0.025em` | Optional page-level hero/KPI metrics |
| Hero Name & Section Title (`<h1>`, `<h2>`) | Geist Sans | `1.25rem` (`20px`) → `1.5rem` (`24px`) at `md` | `700` | `1.4` → `1.333` (`32px`) | `-0.025em` (`tracking-tight` on section `h2`) | Hero name, `About`, `Projects`, `Tech Stack`, `Contributions`, detail `h1` |
| Header Brand Wordmark | Geist Sans | `0.875rem` (`14px`) → `1.25rem` (`20px`) at `sm` | `700` | `1.429` → `1.4` (`28px`) | `+0.025em` (`tracking-wide`) on mobile, `normal` on desktop | Uppercase brand wordmark (`CHIRU CHIRU`) |
| Body / Bullet Copy | Geist Sans | `0.875rem` (`14px`) → `1rem` (`16px`) at `sm` | `400` (`600` lead-ins) | `1.5` (`leading-normal`) | `normal` | About section bullets, readable prose |
| Card Title (`<h3>`) | Geist Sans | `0.875rem` (`14px`) → `1rem` (`16px`) at `sm` | `500` | `1.375` (`leading-snug`) | `normal` (`text-balance`) | Project card titles, detail showcase heading |
| Nav Link / Button / Stack Label | Geist Sans | `0.875rem` (`14px`) | `500` | `1.429` (`20px`) | `normal` | Top nav links, `More`/`Less` button, Tech Stack labels, dashed action titles |
| Card Description | Geist Sans | `0.75rem` (`12px`) → `0.875rem` (`14px`) at `sm` | `400` | `1.375` (`leading-snug`) | `normal` | 2–3 line card summaries (`min-h-[38px]`) |
| Detail Lead Summary | Geist Mono | `0.75rem` (`12px`) → `0.875rem` (`14px`) at `sm` | `400` | `1.429` | `normal` | Technical summary paragraph on detail pages |
| Footer Colophon | Geist Mono | `0.75rem` (`12px`) | `400` | `1.333` (`16px`) | `normal` | Bottom colophon bar (`text-balance`) |
| Preview Label / Tooltip / CTA | Geist Sans | `0.75rem` (`12px`) | `500` (`400` CTA) | `1.333` (`16px`) | `normal` | Card top-left label, `View Project`, Radix tooltips, detail badges |
| Compact Tech Pill | Geist Sans | `0.6875rem` (`11px`) | `500` | `1.333` | `normal` | Card tag pills (`Turso`, `Drizzle ORM`) + `+N` overflow count |
| Micro Axis Labels | Geist Sans | `0.625rem` (`10px`) / `0.5625rem` (`9px`) | `400` | `1.2` | `normal` | Heatmap month labels & legend (`10px`), day labels (`9px`) |

### Typography Principles
- **Restrained scale ceiling:** Never exceed `24px–30px` for headings in standard views. Hierarchy comes from bold `700` weight, `tight` `-0.025em` tracking, and framed header strips rather than giant `48px–72px` banners.
- **Purposeful monospace split:** Reserve `Geist Mono` for code, technical lead summaries on detail views, metrics/line numbers, and the bottom colophon—never for generic body paragraphs.
- **Balanced multi-line wrapping:** Apply `text-wrap: balance` (`text-balance`) on card titles, tooltips, and footer credits.

---

## 4. Architectural Chrome & Signature Surface Patterns

Four reusable structural recipes define the look of every page and route:

### 4.1 Continuous Vertical Rail Container
Wrap `<header>`, `<main>`, and `<footer>` in matching centered rail containers so vertical `1px` side lines run unbroken from `y: 0` to the bottom of the viewport:
```css
.rail-outer {
  margin-inline: auto;
  width: 100%;
  max-width: 64rem; /* 1024px */
  padding-inline: 1rem; /* 16px outer gutter -> 992px box width at >=1024px */
}

.rail-inner {
  height: 100%;
  border-inline: 1px solid var(--edge); /* 990px inner content width */
}
```

### 4.2 Diagonal-Hatched Section Divider Ribbon (`32px`)
Placed between every major band (and above/below the detail breadcrumb and showcase):
```css
.hatch-divider {
  position: relative;
  display: flex;
  height: 2rem; /* 32px */
  width: 100%;
  overflow: hidden;
  border-block: 1px solid var(--edge);
  --pattern-foreground: color-mix(in oklab, var(--border) 70%, transparent);
  background-image: repeating-linear-gradient(
    315deg,
    var(--pattern-foreground) 0,
    var(--pattern-foreground) 1px,
    transparent 0,
    transparent 50%
  );
  background-size: 10px 10px;
}
```

### 4.3 Dot-Matrix Hero Backdrop
Covers the top `45%` on mobile and `50%` on `>=640px` behind the hero avatar:
```css
.hero-dot-matrix {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 45%;
  background-image: radial-gradient(var(--edge) 1.5px, transparent 0);
  background-size: 10px 10px;
  background-repeat: round;
}

@media (min-width: 40rem) {
  .hero-dot-matrix {
    height: 50%;
  }
}
```

### 4.4 Framed Section Header Strip (`40px`)
Used at the top of each content band (`About`, `Projects`, `Tech Stack`, `Contributions`):
```css
.section-header-strip {
  display: flex;
  height: 2.5rem; /* 40px */
  width: 100%;
  align-items: center;
  justify-content: flex-start;
  border-bottom: 1px solid var(--edge);
}

.section-header-strip h2 {
  padding: 0.5rem; /* 8px */
  scroll-margin-top: 4rem; /* 64px sticky header offset */
}
```

---

## 5. Component Stylings & Micro-Interactions

All standard UI icons use `Lucide` strokes (`stroke-width: 2`, `stroke-linecap: round`, `stroke-linejoin: round`).

### 5.1 Sticky Frosted Navigation Bar (`<header>`)
- **Geometry:** `height: 48px` (`h-12`), `position: sticky; top: 0; z-index: 50`, `border-bottom: 1px solid var(--edge)`, `backdrop-filter: blur(4px)` (`backdrop-blur-xs`).
- **Inner Padding:** `px-2` (`8px`) inside the `rail-inner` container (`47px` inner content height).
- **Desktop (`>=640px`):**
  - Left: Bold uppercase wordmark (`text-primary font-bold sm:text-xl`).
  - Right (`ul.flex.items-center.gap-x-3`): Text links (`h-9 px-4 py-2 text-sm font-medium text-muted-foreground hover:text-primary hover:underline underline-offset-4`) + Theme toggle button.
- **Mobile (`<640px`):**
  - Hides nav links; displays `14px` `tracking-wide` brand wordmark left and Theme toggle right.
- **Theme Toggle Button:** `36×36px` (`p-2`, `rounded-md` `6px`), `hover:bg-accent/50`, `transition-colors`, `20×20px` Lucide `Sun` (dark mode) / `Moon` (light mode).

### 5.2 Hero Identity Module
- **Height:** `244px` desktop (`pb-6`, `min-h-[200px]`) / `258px` mobile; top `45%–50%` covered by `.hero-dot-matrix`.
- **Foreground Wrapper:** `z-40 mt-10 w-full px-4`.
- **Avatar:** `112×112px` (`size-28`), `rounded-full`, `ring-1 ring-border ring-offset-2 ring-offset-edge`, centered on `<640px`, left-aligned on `>=640px`.
- **Title Row (`sm:mt-2`, `gap-1`):** `<h1>` (`text-xl md:text-2xl font-bold text-primary`) + `20×20px` (`size-5`) verified badge SVG (`fill="#1d9bf0"`).
- **Animated Tagline (`<h2>`):** `text-sm md:text-base text-muted-foreground`, stacked vertically on mobile (`min-h-[44px]`), inline `Role | <rotating phrase>` on `>=640px`. Rotating phrases animate word-by-word inside an `overflow-hidden h-6` container via `opacity: 0 → 1`, `filter: blur(4px) → blur(0px)`, and slight vertical `translateY`.

### 5.3 Structured Bullet List (`About`)
- **Container:** `p-3` (`12px`), list `space-y-2.5` (`10px` vertical gap).
- **Bullet Dot:** Custom `6×6px` (`size-1.5`) `rounded-full bg-primary` positioned `mt-2 shrink-0` alongside `flex items-start gap-2.5`.
- **Copy Format:** `<strong class="font-semibold text-primary">Label:</strong> Description` in `text-primary/90 text-sm sm:text-base leading-normal`.

### 5.4 Recessed Double-Bezel Showcase Card (Signature Component)
Used in a 2-column grid (`grid-cols-1 gap-2 py-4 sm:grid-cols-2`, each grid item wrapped in `p-3`, `467px` outer card width at `1280px` viewport).

- **Outer Frame:**
  - `rounded-[10px] border border-border p-[4px] transition-all duration-300`
  - Hover (`group-hover`): `border-primary/40 shadow-xs`
- **Inner Aspect-Video Viewport:**
  - `aspect-video w-full overflow-hidden rounded-[6px] border border-border bg-muted relative select-none`
  - Background pattern: `315deg` `10px × 10px` hatch transitioning from `--pattern-foreground: color-mix(in oklab, var(--edge) 0%, transparent)` to `color-mix(in oklab, var(--border) 90%, transparent)` over `300ms`.
- **Hover Choreography (`duration-300`):**
  1. **Floating Corner Caption:** Rests at `top-2 left-2` (`text-xs font-medium text-muted-foreground`), glides horizontally to centered `left-1/2 -translate-x-1/2` on `group-hover`.
  2. **Nested Browser Window:** Bottom-anchored (`bottom-0 left-1/2 -translate-x-1/2 w-[80%] h-[80%] bg-background rounded-t-[6px] p-[2px] pb-0`), smoothly compresses to `h-[75%]` on `group-hover` to expose more of the revealed hatch backdrop behind it.
  3. **Theme-Matched Screenshot:** `rounded-t-[4px] object-cover`, switching between `block dark:hidden` (light screenshot) and `hidden dark:block` (dark screenshot).
- **Metadata & Action Footer (`px-2`, `gap-1`):**
  - Title (`<h3>`): `text-primary/95 mb-0.5 text-sm sm:text-base font-medium leading-snug text-balance`.
  - Description: `text-muted-foreground min-h-[38px] text-xs sm:text-sm leading-snug`.
  - Tech Pills (`pt-1 flex flex-wrap gap-1.5`): Max 3 compact chips (`bg-muted/80 text-muted-foreground/90 text-[11px] font-medium px-2 py-0.5 rounded-md border border-border/60`, height `22.5px`) + optional overflow counter (`+2` in `text-muted-foreground/60 text-[11px] font-medium px-1 py-0.5`).
  - Bottom Row (`pt-1.5 flex items-center justify-between gap-1`):
    - Left: `size-6` (`24×24px` hit target, `16×16px` `Link` & `Github` icons, `text-muted-foreground hover:text-foreground`), wrapped in Radix inverted tooltips (`bg-primary text-primary-foreground rounded-md px-3 py-1.5 text-xs animate-in fade-in-0 zoom-in-95`).
    - Right: `View Project` (`text-xs text-foreground`) + `ArrowRight` (`size-3 sm:size-4`, resting at `-rotate-45` `↗`, rotating to `rotate-0` `→` on `group-hover`).

### 5.5 Buttons & Interactive Triggers
- **Outline Expand/Collapse Button (`More` / `Less`):**
  - `h-8` (`32px`), `px-4 py-2`, `rounded-md` (`6px`), `text-sm font-medium`, `gap-1.5`
  - Light: `border border-border bg-background shadow-xs hover:bg-accent hover:text-accent-foreground`
  - Dark: `dark:bg-input/30 dark:border-input dark:hover:bg-input/50`
  - Icon: `ChevronDown` (`size-4`, transitions `rotate-180` `duration-300` when expanded)
- **Focus-Visible State (Global Interactive Controls):**
  - `outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]`
- **Invalid State:**
  - `aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40`

### 5.6 Tech / Tool Tile Grid
- **Grid:** `my-2 grid w-full grid-cols-3 gap-2 p-2 sm:grid-cols-4 md:grid-cols-5`.
- **Tile (`46px` desktop height):** `group flex items-center justify-center sm:justify-start gap-2.5 rounded-lg border border-transparent p-2 transition-all duration-200 hover:border-border hover:bg-muted/50 hover:shadow-xs`.
- **Icon Slot:** `size-7` (`28×28px`) wrapper holding `size-6` (`24×24px`) `object-contain` SVG/image that scales `group-hover:scale-110`.
- **Label:** `text-sm font-medium text-primary/85 group-hover:text-primary hidden sm:inline-block`.

### 5.7 Contributions / Activity Heatmap Card
- **Outer Container (`p-3` wrapper):** `rounded-xl` (`14px`) `border border-border/80 bg-card/40 p-3 sm:p-4`.
- **Header Row (`mb-3 flex items-center justify-between`):** Total count (`text-xs sm:text-sm font-medium text-primary`) with emerald-highlighted integer (`193`) + right-aligned profile link (`text-xs text-muted-foreground hover:text-primary`, `Github` `size-3.5`).
- **Grid Anatomy (`overflow-x-auto pb-1`):**
  - Month ticks: `pl-6 flex text-[10px] text-muted-foreground`, `w-[14px] shrink-0` per week column.
  - Weekday axis: `h-[88px] flex flex-col justify-between text-[9px] text-muted-foreground pr-1` (`Mon`, `Wed`, `Fri`).
  - Cells: Weekly columns in `flex gap-[3px]`, daily squares `size-[11px] rounded-[2px] transition-transform duration-100 hover:scale-125 cursor-pointer` with 5-step emerald scale + Radix hover tooltips.
  - Legend (`mt-3 flex items-center justify-end gap-1.5 text-[10px] text-muted-foreground`): `Less` + five `size-[10px] rounded-[2px]` swatches + `More`.

### 5.8 Secondary / Detail Page Components (`/projects/[slug]`)
- **Breadcrumb Bar:** Wrapped between two `32px` hatch dividers; `<a class="flex items-center gap-x-1 px-1">` with `size-6` `ArrowLeft` (`size-5` icon) + bordered tab label (`border-edge border-b-[1px] px-2`, `text-base font-medium hover:underline`).
- **Enlarged Showcase Card (`p-2 md:p-4`):** `bg-card text-card-foreground rounded-xl border shadow-sm group p-2`. Inside the `aspect-video` frame, the caption shifts to `top-3 left-2 sm:text-base` and the nested screenshot frame expands to `w-[90%] h-[80%] sm:h-[90%]`, compressing to `h-[85%]` on hover.
- **Twin Dashed Split Action Cards (`flex w-full gap-x-4 p-2 md:p-4`):**
  - Each action card (`w-1/2`): `border-edge rounded-sm border-[1px] border-dashed flex flex-row cursor-pointer`.
  - Inner layout (`p-2 gap-x-2 flex items-center w-full`): icon container (`md:size-10`) → vertical dashed separator (`border-edge h-[80%] border-r-[1px] border-dashed`) → label (`text-primary text-[14px] font-medium`) + muted subtitle (`hidden sm:block text-sm text-muted-foreground`).
- **Detail Spec Body (`flex flex-col gap-2 p-2 sm:p-4`):**
  - Title link (`text-base sm:text-xl md:text-2xl font-bold text-primary/90`)
  - Monospace summary (`font-mono text-xs sm:text-sm text-primary/90`)
  - Disc feature bullets (`list-disc pl-5 flex flex-col gap-1`, `text-sm leading-snug text-primary`)
  - Outlined badges (`data-slot="badge"`, `rounded-md border px-2 py-0.5 text-xs font-medium text-foreground`)

### 5.9 Footer Colophon
- **Container (`61px` height):** `border-edge w-full border-b-[1px] py-3` enclosing the `rail-outer` > `rail-inner` frame.
- **Typography:** Centered `font-mono text-xs text-muted-foreground text-balance px-4`; inline links use `text-primary underline underline-offset-4 h-9`.

---

## 6. Layout Principles, Spacing & Border Radius Scale

### Spacing Rhythm (4px Base Unit: `--spacing: 0.25rem`)
- **Micro gaps:** `3px` (`gap-[3px]` heatmap cells), `4px` (`p-[4px]` card outer bezel, `gap-1` inline icons/titles), `6px` (`gap-1.5` tech pills, legend swatches, subtitle gaps).
- **Component gaps:** `8px` (`gap-2`, `p-2` section headers, tech tiles, detail cards), `10px` (`space-y-2.5` bullet lists), `12px` (`p-3` section bodies, card wrappers, heatmap outer pad, `gap-x-3` nav items).
- **Section & Rail rhythm:** `16px` (`px-4` page gutter, `p-4` detail padding, `gap-x-4` split cards), `24px` (`pb-6` hero/more bottom padding), `32px` (`h-8` hatch dividers), `40px` (`h-10` section header strips, `mt-10` hero top offset), `48px` (`h-12` sticky nav).

### Border Radius Scale (`--radius: 0.625rem` / `10px`)

| Step | CSS Expression / Value | Pixel Value | Usage |
|---|---|---|---|
| Micro | `rounded-[2px]` | `2px` | Heatmap day cells & legend swatches |
| Small | `rounded-sm` (`--radius - 4px`) / `rounded-[4px]` | `6px` / `4px` | Dashed split action cards (`6px`), embedded screenshot `<img>` top corners (`4px`) |
| Control | `rounded-md` (`--radius - 2px`) / `rounded-[6px]` | `8px` / `6px` | Buttons, nav links, pills, tooltips, inner showcase viewport (`6px`), browser frame top (`6px`) |
| Tile | `rounded-lg` (`--radius`) | `10px` | Tech stack items |
| Card Bezel | `rounded-[10px]` | `10px` | Outer project card preview frame (wraps `6px` inner frame with `4px` padding for concentric radii) |
| Panel | `rounded-xl` (`--radius + 4px`) | `14px` | Contributions heatmap container, detail showcase card |
| Full | `rounded-full` | `9999px` | Hero avatar (`112×112px`), About custom bullet dots (`6×6px`) |

### Whitespace & Grid Framing Philosophy
Instead of letting cards float on empty canvas, whitespace is bounded inside structural architectural cells. Every band sits inside `max-w-5xl` (`1024px`) vertical rails and is separated by `32px` diagonal-hatched buffers, giving high visual structure even when content density varies between sections.

---

## 7. Depth, Elevation & Motion

### Elevation Hierarchy

| Level | Surface / Treatment | Shadow / Filter | Usage |
|---|---|---|---|
| Level 0 (Canvas) | `--background` (`#0a0a0a` dark / `#ffffff` light) | None | Page root & nested browser preview bezel |
| Level 1 (Translucent Well) | `bg-card/40` + `border-border/80` | None | Contributions heatmap panel |
| Level 2 (Muted Frame) | `bg-muted` (`#262626` / `#f5f5f5`) + `1px` `--border` | None | Inner `aspect-video` showcase well |
| Level 3 (Interactive Hover) | `--border-primary/40` or `bg-muted/50 border-border` | `shadow-xs` (`0 1px 2px 0 #0000001a`) | Project card bezel hover, Tech tile hover, Outline button |
| Level 4 (Detail Showcase) | `bg-card` (`#171717` / `#ffffff`) + `1px` `--border` | `shadow-sm` (`0 1px 3px #0000001a, 0 1px 2px -1px #0000001a`) | Detail route showcase card |
| Level 5 (Sticky Chrome) | Translucent over page + `border-b` `--edge` | `backdrop-filter: blur(4px)` (`backdrop-blur-xs`) | Sticky `48px` top header |
| Level 6 (Floating Overlay) | `--primary` inverted surface (`#e5e5e5`/`#171717`) or Sonner `--normal-bg` | Radix enter/exit zoom; Sonner `0 4px 12px rgba(0,0,0,0.1)` | Tooltips (`z-50`), toast notifications |

### Motion & Timing System
- **Default CSS Easing:** `cubic-bezier(0.4, 0, 0.2, 1)` at `150ms`.
- **Duration Tiers:**
  - `100ms` (`duration-100`): Heatmap day cell `hover:scale-125`.
  - `200ms` (`duration-200`): Tech stack tile border/bg reveal + icon `scale-110`.
  - `300ms` (`duration-300`): Showcase card hover choreography (hatch reveal, label center-slide, nested window height compression `80% → 75%`, `ArrowRight` `-45deg → 0deg` rotation, `ChevronDown` `180deg` rotation).
- **Hero Word Rotator:** Cycles phrases word-by-word with `opacity: 0 ↔ 1`, `filter: blur(4px ↔ 0)`, and subtle vertical `translateY` inside a clipped `24px` line box.
- **Scroll Behavior:** Global `html { scroll-behavior: smooth; }` paired with `scroll-mt-16` / `scroll-mt-20` on section anchors to clear the `48px` sticky header.
- **Reduced Motion Requirement:** Always disable or flatten transforms, blurs, and keyframe animations under `@media (prefers-reduced-motion: reduce)` (following the Sonner `@media (prefers-reduced-motion)` pattern already present in the stack).

---

## 8. Do's and Don'ts

### Do
- **Lock every band inside aligned vertical rails:** Header, main sections, dividers, and footer must share identical `max-w-5xl` (`1024px`) outer widths and `1px` `--edge` left/right rails.
- **Separate `--edge` from `--border`:** Use `--edge` (`color-mix` subtle structural line) for architectural rails, header strips, hero dots, and dashed cards; use `--border` for inner cards, pills, and hatch stripes.
- **Keep the palette strictly achromatic:** Rely on lightness steps (`#0a0a0a` → `#171717` → `#262626` in dark; `#ffffff` → `#f5f5f5` → `#e5e5e5` in light) and reserve color for functional signals only.
- **Use concentric radii inside preview bezels:** Pair a `10px` outer border radius + `4px` padding around a `6px` inner frame (`10 - 4 = 6`), and `6px` + `2px` padding around a `4px` nested image (`6 - 2 = 4`).
- **Serve theme-matched screenshots/previews:** Toggle `dark:block` and `block dark:hidden` embeds inside showcase windows so bright white mockups do not clash on `#0a0a0a` (and vice versa).
- **Use `Geist Mono` intentionally:** Apply monospace to technical lead summaries, code/line numbers, timestamps/counts where tabular alignment helps, and the footer colophon.

### Don't
- **Don't add decorative gradients, neon glows, or glassmorphic cards everywhere:** Blur is strictly restricted to the `48px` sticky header (`4px` blur). All cards remain crisp, flat, hairline-bordered surfaces.
- **Don't inflate display typography:** Keep headings within `20px–24px` (`30px` max for exceptional metrics). Oversized `64px–72px` SaaS headings break the compact blueprint proportions.
- **Don't use heavy drop shadows on dark surfaces:** Communicate depth with hairline borders and luminance steps (`#0a0a0a` → `#171717` → `#262626`), not dark blur shadows.
- **Don't use `emerald-500` (`#00bc7d`) for small text on white backgrounds:** Its `2.46:1` contrast fails WCAG AA for text; use `emerald-700` (`#007a55`, **5.36:1** on `#ffffff`) if strict text contrast is required on light surfaces, while keeping `emerald-400` (`#00d492`) on dark surfaces (`10.24:1`).
- **Don't skip `@media (hover: hover)` or reduced-motion guards:** Touch devices should not trap hover-only affordances, and blur/translate animations must degrade cleanly when `prefers-reduced-motion: reduce` is active.

---

## 9. Responsive Behavior & Agent Prompt Guide

### Breakpoints & Collapsing Strategy

| Breakpoint | Width | Key Layout & Component Adaptations |
|---|---|---|
| Mobile | `< 640px` (`< 40rem`) | Header hides nav links and shrinks brand wordmark to `14px` `tracking-wide`. Hero centers `112px` avatar, name, and stacks `Role` above rotating tagline (`min-h-[44px]`), dot backdrop `45%` height. Project grid is `1` column. Tech Stack is `3` columns of **icons only** (`labels` hidden). Detail split action cards hide muted subtitles (`hidden sm:block`). |
| `sm` | `>= 640px` (`40rem`) | Desktop header nav links appear (`flex`), wordmark scales to `20px`. Hero aligns avatar/title left, tagline turns inline (`Role | Phrase`), dot backdrop `50%` height. Project grid becomes `2` columns. Tech Stack becomes `4` columns with text labels shown. Heatmap card padding increases `12px → 16px`. |
| `md` | `>= 768px` (`48rem`) | Hero `<h1>` and Section `<h2>` headings step up from `20px` to `24px`. Tech Stack expands to `5` columns. Detail showcase padding increases `8px → 16px`, dashed action icon boxes expand to `40×40px`. |
| `lg` | `>= 1024px` (`64rem`) | Inner container locks at `max-w-5xl` (`1024px` outer, `992px` rail wrapper with `16px` horizontal viewport padding, `990px` content column). |
| Hover Cap | `@media (hover: hover)` | Enables card hatch reveal, caption center-slide, nested window compression, and `ArrowRight` rotation on pointer devices only. |

### Quick Color & Token Reference
- **Dark Mode (Default):** Canvas `#0a0a0a` | Card `#171717` | Muted/Well `#262626` | Primary Ink `#e5e5e5` / `#fafafa` | Muted Ink `#a1a1a1` | Border `rgba(255,255,255,0.10)` | Edge `color-mix(in oklab, var(--border) 74%, var(--background))`
- **Light Mode:** Canvas `#ffffff` | Card `#ffffff` | Muted/Well `#f5f5f5` | Primary Ink `#171717` / `#0a0a0a` | Muted Ink `#737373` | Border `#e5e5e5` | Edge `color-mix(in oklab, var(--border) 85%, var(--background))` (`#e9e9e9`)
- **Functional Accents:** Verified Badge `#1d9bf0` | Heatmap Scale `#002c22` → `#006045` → `#009966` → `#00d492` (Dark) / `#5ee9b5` → `#00d492` → `#00bc7d` → `#009966` (Light) | Destructive `#ff6467` (Dark) / `#e7000b` (Light)

### Example Component Prompts

1. **Architectural Shell & Hatch Dividers:**
   > "Create a page layout using continuous vertical rails: wrap `<header>`, `<main>`, and `<footer>` in `mx-auto w-full max-w-5xl px-4` with an inner `border-x border-[var(--edge)]` container. Use a `48px` sticky frosted header (`backdrop-blur-[4px] border-b border-[var(--edge)]`) with Geist Sans `20px` bold wordmark left, `14px` muted nav links (`h-9 px-4`) and a `36×36px` theme toggle button right. Separate every section with a `32px` tall `border-y border-[var(--edge)]` band filled with a `315deg` `10px × 10px` repeating `1px` diagonal stripe at `70%` `--border` opacity."

2. **Dot-Matrix Hero Header:**
   > "Build a `244px` tall hero inside the vertical rails with a top-half (`h-[50%]`) dot-matrix background (`radial-gradient(var(--edge) 1.5px, transparent 0)` at `10px × 10px`). Place a `112×112px` circular avatar (`ring-1 ring-[var(--border)] ring-offset-2 ring-offset-[var(--edge)]`), a `24px` bold `Geist` heading with a `20×20px` `#1d9bf0` verified icon, and a `16px` `--muted-foreground` subtitle (`Role | Phrase`) that animates word-by-word with blur fade and stacks cleanly on `<640px`."

3. **Recessed Double-Bezel Showcase Card:**
   > "Design a 2-column (`sm:grid-cols-2`) showcase card: outer `rounded-[10px] border border-[var(--border)] p-[4px]` frame wrapping an `aspect-video rounded-[6px] border border-[var(--border)] bg-[var(--muted)] relative overflow-hidden` container. On `group-hover` (`300ms`), fade in a `315deg` `10px` diagonal stripe, slide the `12px` top-left `--muted-foreground` label horizontally to center, and shrink a bottom-anchored nested preview window (`w-[80%] h-[80%] bg-[var(--background)] rounded-t-[6px] p-[2px] pb-0`) to `h-[75%]`. Below, show a `16px` medium title, `14px` muted description (`min-h-[38px]`), up to 3 `11px` pill tags (`rounded-md border border-border/60 bg-muted/80 px-2 py-0.5`), left `24×24px` icon links with inverted `--primary` tooltips, and a right `12px` CTA whose `ArrowRight` rotates from `-45deg` to `0deg` on hover."

4. **Twin Dashed Split Action Cards (Detail / Action Row):**
   > "Create a two-column split action bar (`flex gap-x-4`) where each half is a `border border-dashed border-[var(--edge)] rounded-[6px]` link card (`p-2 flex items-center gap-x-2`). Inside, render a `40×40px` icon slot, an `80%`-height vertical dashed divider (`border-r border-dashed border-[var(--edge)]`), a `14px` medium primary label, and a `14px` muted subtitle hidden below `640px`."

5. **Adapting to a Developer Toolbox / Utility App (`Alltools`-style Catalog & Tool Workspace):**
   > "Apply this Architectural Grid-Rail Minimalism system to a multi-tool web utility app: keep the `max-w-5xl` `1px` `--edge` vertical rails across the `48px` sticky top bar, search/drop-zone hero (with top-half `10px` dot-matrix field), `32px` `315deg` hatch section dividers, and `Geist Mono` colophon footer. Render category tiles in the `grid-cols-3 sm:grid-cols-4 md:grid-cols-5` border-on-hover icon grid (`hover:bg-muted/50 hover:border-border`), render tool workspaces inside `rounded-xl border border-border bg-card p-3 sm:p-4` panels with `rounded-md` `--input` controls and `3px` `--ring/50` focus halos, and reserve `#1d9bf0` / emerald / `--destructive` strictly for verification, success, and error states."

### Implementation Checklist
1. `--background` defaults to `#0a0a0a` (`.dark`) with full `#ffffff` (`:root`) light parity and matching `color-scheme`.
2. `--edge` defines all continuous vertical rails (`max-w-5xl`), `40px` section header rules, hero dot-matrix (`1.5px` @ `10px`), and `32px` hatch divider borders.
3. No oversized display type (`<= 24px–30px`), no decorative gradients, and no heavy shadows on dark surfaces.
4. Concentric radii (`10px → 6px → 4px`) and `300ms` hover choreography preserved on recessed showcase cards.
5. `prefers-reduced-motion: reduce` disables keyframe/blur/transform transitions cleanly.
