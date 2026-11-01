# Lucent

Lucent is a design system for the web, built on Apple's **Liquid Glass** guidance. Apple introduced Liquid Glass at WWDC on 9 June 2025 for iOS/iPadOS 26, macOS Tahoe, watchOS 26, tvOS 26 and visionOS 26, and refined it through the iOS 26.1 Clear/Tinted setting and the iOS 27 transparency slider. Lucent follows Apple's rules: glass only for the floating functional layer, capsules, concentric corners, restraint, and adaptive accessibility. The values come from the Human Interface Guidelines. It is built for **Chrome dashboards first**, and everything degrades gracefully in Safari and Firefox. Lucent does not ship Apple's fonts, SF Symbols or logos.

> Content first. Controls float above it on glass, and there are as few of them as possible.

**What changed in v2:**
- Apple's 2025 system colours (blue is now #0088FF, not #007AFF).
- Two increased-contrast themes built from Apple's published accessible values.
- A `-text` variant of every hue, tuned to pass AA.
- Small and large glass tiers.
- Adaptive light/dark tone for small glass.
- Apple-faithful accessibility: Reduce Transparency frosts the glass rather than flattening it.
- Clear glass with Apple's 35% dimming.
- A desktop (macOS) type scale and figure styles for numbers.
- Control-size tokens.
- Scroll edge effects.
- Pointer illumination and materialize motion.
- A user-adjustable glass level.
- Nine new components and a full dashboard pattern.
- A validated chart palette.

---

## 1. Two layers, never mixed

| Layer | Holds | Surfaces |
|---|---|---|
| **Content** | Cards, KPIs, charts, tables, reading text | `bg-base` page · `bg-elevated` cards · `bg-elevated-2` wells · `bg-overlay` popover content |
| **Glass (functional)** | Toolbars, tab bars, sidebars, buttons, search, menus, popovers, sheets | `glass-regular` (small) · `glass-large` · `glass-clear` · `glass-tint` |

Apple (HIG Materials): *"Don't use Liquid Glass in the content layer… use Liquid Glass effects sparingly."* WWDC25: *"Always avoid glass on glass."*

- **No glass on content.** Tables and charts stay opaque, because they would compete with the navigation and muddy the hierarchy.
- **No glass on glass.** Anything sitting on glass uses fills (`fill-2`), transparency or vibrancy, never another glass shape.
- **Budget: 3–4 glass shapes per view.** The reference dashboard uses four.
- **Exception:** transient controls in the content layer (switch knobs, slider thumbs) turn into glass *while being touched*, then return.
- **At rest, avoid intersections.** When a view first loads, content should not sit under glass controls in a way that hurts legibility.

## 2. The material

Each glass shape has four parts: a **fill**, a **1px lensing rim** (`glass-rim`), a **specular glint** (`glass-highlight`) and a **lift** (`glass-lift`). Apple's glass *bends* light (lensing) where older materials *scattered* it, so the small tier uses a light 16px blur that keeps the content recognisable.

| Tier / variant | Class | Fill | Blur · saturate | Use | Adapts tone? |
|---|---|---|---|---|---|
| Regular, small | `lc-glass` | `glass-regular` 72% / 68% | 16px · 180% | Bars, buttons, search, segmented | **Yes**: flips light/dark with content beneath |
| Regular, large | `lc-glass--large` | `glass-large` 90% / 87% | 30px · 150% | Sidebars, menus, popovers, sheets | No: thicker, deeper shadow |
| Clear | `lc-glass--clear` | `glass-clear` + 35% `glass-dim` | 6px | Only over photos, video, maps; bold white labels | No |
| Tinted | `lc-glass--tint` | `glass-tint` | as small | The ONE primary action | n/a |

**Adaptive tone.** Apple flips small glass (nav bars, tab bars) between light and dark depending on the content behind it. Larger elements stay put. Add `data-lc-adaptive` to small glass and call `Lucent.init()`: the runtime samples what is underneath and sets `data-theme` on the element, so all its tokens follow. Mark ambiguous regions (images, gradients) with `data-lc-tone="dark|light"`.

**Glass level.** `Lucent.setGlassLevel(0…1)` blends every glass fill toward `glass-frost`, like the iOS 26.1 *Clear / Tinted* setting and the iOS 27 slider. Give users this control in your dashboard settings.

**Interaction.** `lc-interactive` makes glass illuminate from the pointer outward and flex (scale 1.04 on a gentle spring). Glass *materializes* in and out (`.lc-materialize`, `Lucent.materialize(el, show)`) with scale and lensing rather than a flat fade. When the window loses focus, glass recedes: no lift, no glint, and the tint is dropped.

**Refraction (Chromium).** `lc-glass--refract` with `Lucent.enableRefraction()` bends the backdrop at the rim with a per-element SVG displacement map. Use it on 1–4 hero surfaces. Safari and Firefox fall back to plain glass. See *Refraction*.

## 3. Legibility (measured)

Every value below is the WCAG contrast ratio, computed from the tokens. Glass values are the **worst case over saturated and black/white backdrops**. The small-glass row assumes adaptive tone is on, so light glass sits over light content.

| Pair | Light | Dark | Light · IC | Dark · IC |
|---|---|---|---|---|
| `label` on `bg-elevated` | 21.0 | 17.0 | 21.0 | 15.5 |
| `label-secondary` on `bg-elevated` | 5.2 | 7.7 | 11.3 | 10.2 |
| `label-secondary` on `bg-base` | 4.7 | 9.5 | 9.6 | 13.8 |
| `accent-text` on `bg-elevated` | 5.1 | 5.6 | 7.5 | 7.2 |
| `on-accent` on `accent-fill` | 4.6 | 4.6 | 7.5 | 7.5 |
| `on-accent` on `glass-tint` (any backdrop) | 4.6 | 4.6 | 7.5 | 7.5 |
| `label` on `glass-regular` (worst) | 10.6 | 5.7 | 19.3 | 19.2 |
| `label` on `glass-large` (any) | 16.1 | 10.3 | 20.1 | 19.8 |
| `label-glass-2` on `glass-large` (any) | 7.0 | 6.1 | 16.3 | 15.8 |
| `positive` / `negative` / `warning` on cards | 4.5 / 4.6 / 4.5 | 8.4 / 5.0 / 7.6 | 7.3 / 7.1 / 7.3 | 8.4 / 7.1 / 7.7 |
| Chart colours vs card (graphics, 3:1 target) | 3.2 | 4.0 | 3.2 | 3.6 |

**Rules that follow:**
- On **small glass**: only `label` and `on-accent`.
- On **large glass**: also `label-glass-2`.
- `label-secondary` is for opaque surfaces only, because it drops to about 2.6:1 on small glass.
- Placeholders on glass are `label` at 70% opacity.
- Show selection on glass with a fill pill and an `accent` glyph, never with coloured text.

## 4. Colour

- **System hues** use the HIG 2025 values for red, orange, yellow, green, mint, teal, cyan, blue, indigo, purple, pink and brown, each in four variants: default light, default dark, increased-contrast light and increased-contrast dark. Use them for fills, marks and glyphs.
- **`<hue>-text`.** Apple's increased-contrast light values all land at about 4.55:1 on white. Lucent starts from them and deepens each one until it also clears 4.5:1 on `bg-base` (light) and on `bg-elevated-2` (dark), so coloured text passes on every surface. The increased-contrast themes take them to 7:1 (HIG Dark Mode recommends 7:1 for custom small text). Washes behind coloured text should be opaque (mix the tint into `bg-elevated`), never a see-through tint over `bg-base`.
- **Accent** is system blue: `accent` for tint and glyphs (3.5:1, so graphics, bold text or ≥18px only), `accent-text` for small links, and `accent-fill` behind white labels.
- **Status** aliases: `positive` → `green-text`, `negative` → `red-text`, `warning` → `orange-text`, `info` → `accent-text`. Always pair them with a sign or glyph, because some markets read red as up.
- **Neutrals**: Apple's grouped backgrounds. In dark mode, cards (`#1c1c1e`) and overlays (`#2c2c2e`) step brighter as they come forward (base vs elevated). The grays are `gray` through `gray-6`, and the fills are `fill-1` through `fill-4` (Apple's system fills).
- **Use colour sparingly on glass.** With colourful content, keep bars monochrome. Only the primary action gets a tinted background, never several controls.

## 5. Themes

`light` · `dark` · `light-hc` · `dark-hc`. `Lucent.init()` follows `prefers-color-scheme` and `prefers-contrast`; `Lucent.setTheme('auto'|'light'|…)` pins a theme. The increased-contrast themes make glass predominantly black or white with a contrasting border (Apple's behaviour), turn off glints and refraction, and add an on-glyph to switches.

## 6. Typography

The system stack resolves to **SF Pro** on Apple devices and Inter or Helvetica elsewhere. Apple's system fonts can't be redistributed, so Lucent doesn't embed them.

| Scale | Use | Body | Minimum |
|---|---|---|---|
| **Desktop (macOS)**: `mac-*` | Chrome dashboards, dense tools | 13/16 | 10px (footnotes, opaque only) |
| **Touch (iOS)** | Tablets, touch kiosks, big screens | 17/22 | 11px |
| **Figures** | `figure-hero` 56 (one per view) · `figure-lg` 34 · `figure-md` 22 · `figure-mono` for columns | n/a | n/a |

- Tracking follows Apple's SF Pro table (e.g. 13px −0.08, 17px −0.43, 28px +0.38).
- Titles use the *emphasized* weights.
- Large standalone numbers use proportional figures. Columns use `tabular-nums`.
- Section headers use title case, not all caps, as in iOS 26.

## 7. Shape, spacing, sizes

- **Capsules** for everything that floats and can be pressed. Radii: `radius-xs` 6 · `sm` 10 · `md` 16 · `lg` 26 (cards, sidebars, menus) · `xl` 36 (sheets) · `capsule`.
- **Concentric rule:** inner radius = outer radius − padding (`.lc-concentric` does the maths).
- **Control sizes (HIG):** `control-mini` 20 (macOS minimum) · `control-sm` 28 (macOS default / iOS minimum) · `control-md` 36 · `control-lg` 44 (iOS default) · `control-xl` 52.
- **Spacing:** a 4px base. Leave about 12px around bezeled controls and about 24px around unbezeled ones.
- **Layout:** reflow by the space the pane actually has (container queries), not by device. Don't put controls or critical information at the bottom of a desktop window.

## 8. Motion

| Use | Duration | Curve |
|---|---|---|
| Small state change | `--lc-dur-fast` 150ms | `--lc-ease` |
| Press, toggle | `--lc-dur` 300ms | `--lc-spring` (gentle 6% overshoot, CSS `linear()`) |
| Materialize, morph | `--lc-dur-morph` 450ms | `--lc-spring` |

- Motion supports the experience and never gates it, so it is always cancellable.
- Never animate the blur radius.
- Under Reduce Motion, elastic flex is off and morphs become 150ms fades.

## 9. Accessibility checklist

- **Reduce Transparency:** frostier glass (`glass-frost`, 40px), no glint, solid tint.
- **Increase Contrast:** the `-hc` themes, plus a CSS fallback with solid glass and a 1.5px `label` border.
- **Reduce Motion:** see §8.
- **Not colour alone:** deltas carry ▲/▼ and a sign, charts carry legends and direct labels, and switches get an on-glyph in increased contrast.
- **Targets:** ≥28px on desktop and ≥44px on touch. Every icon-only control has an `aria-label`. Focus rings are 3px `focus-ring`.
- **Charts:** an `aria-label` summary with real numbers and unambiguous dates, plus a table view.

## 10. Components

| Group | Components |
|---|---|
| Material | Glass · Refraction · ScrollEdge |
| Controls | Button · SegmentedControl · Toggle (switch + checkbox) · Slider · SearchField |
| Navigation | Toolbar · TabBar · Sidebar |
| Containers | Menu (+ popover) · Sheet |
| Dashboard | StatTile · ChartCard · DataTable |
| Pattern | Dashboard (everything together) |

The components are CSS classes in `components/bundle.css` (prefix `lc-`). `components/bundle.js` adds `window.Lucent`:

```js
Lucent.init({ theme: 'auto', glassLevel: 0, adaptive: true, refraction: false });
Lucent.init({ theme: false });   // the page manages data-theme itself; mark increased contrast with html.lc-theme-hc
Lucent.setTheme('dark-hc');       // or 'auto'
Lucent.setGlassLevel(0.5);        // Clear 0 … Tinted 1
Lucent.refreshTones();            // after custom scrolling
Lucent.materialize(el, true);     // show / hide glass with the lensing ramp
Lucent.enableRefraction({ scale: 48, edge: 24 });
```

## 11. Charts

- Categorical `chart-1…6` (blue, orange, teal, purple, ochre, indigo). Assign them in order and never cycle; the colour follows the entity.
- Validated: lightness band, chroma, **colour-blind separation ΔE ≥ 8 between adjacent slots**, and 3:1 against the card, in both modes.
- Slots 1–4 also pass all-pairs separation in light mode. In dark mode, blue and purple sit at ΔE 7.1, which is legal only with a legend plus direct labels. Slots 5–6 collide with slot 2 under protanopia, so above four series use small multiples.
- Lines are 2px, dots ≥8px with a 2px ring, gridlines 1px solid `chart-grid`, axis on the trailing side. Use one axis only.

## 12. Where Lucent deviates from Apple, and why

- **Prominent blue** uses Apple's *increased-contrast* blue (#1E6EF4) behind white labels. The default #0088FF gives 3.5:1, which passes HIG's bold rule but not WCAG AA at 15px.
- **Secondary labels** are opaque greys (Apple's increased-contrast systemGray) instead of 60%-alpha, so they pass AA on white.
- **No true lensing in Safari or Firefox.** Browsers can't refract backdrops yet except through Chromium's SVG filters.
- **Adaptive tone** samples background colours in the DOM. Images and gradients need `data-lc-tone`.

## Sources

- Apple Human Interface Guidelines: Materials, Color, Typography, Layout, Accessibility, Dark Mode, Motion, Buttons, Toolbars, Tab bars, Sidebars, Search fields, Segmented controls, Toggles, Sliders, Menus, Popovers, Sheets, Scroll views, Lists and tables, Charts, Charting data (revisions through June 2026).
- Apple, *Adopting Liquid Glass* (Technology Overviews) and *Applying Liquid Glass to custom views* (SwiftUI).
- WWDC25 session 219, *Meet Liquid Glass*.
- TechCrunch (iOS 26.1 Clear/Tinted) and GadgetBond (iOS 27 transparency slider, WWDC 2026).
