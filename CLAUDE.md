# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a Jekyll-based personal website and blog for an author, featuring interactive science fiction worldbuilding tools. The site uses Jekyll 4.3.3 for static site generation, Open Props plus a hand-written `assets/site.css` for styling, and Stimulus JS for progressive enhancement. There is no build step for CSS — `assets/site.css` is served as-is.

## Development Commands

### Starting Development
```bash
pnpm dev           # Runs bundle exec jekyll serve (see package.json)
# OR
bin/dev            # Shell script that runs `pnpm dev`
```

### Available scripts (package.json)
```bash
pnpm jekyll       # bundle exec jekyll serve
pnpm dev          # bundle exec jekyll serve
pnpm build        # bundle exec jekyll build
pnpm test         # node --test, Trade Computer rules and storage (_test/)
```

### Jekyll Commands
```bash
bundle exec jekyll serve    # Start development server on http://localhost:4000
bundle exec jekyll build    # Build static site to _site directory
```

## Architecture

### Technology Stack
- **Jekyll 4.3.3** - Static site generator
- **Open Props** - CSS custom-property design tokens (`assets/vendor/open-props*.css`)
- **`assets/site.css`** - Hand-written stylesheet with the site's own utility-ish classes (`.card`, `.surface-2`, `.bg-amber-100`, `.prosed`, etc.) and theme tokens. No Tailwind, no PostCSS build.
- **Stimulus 3.2.2** - JavaScript framework for HTML-driven apps (loaded per-page from unpkg)
- **Ruby** - Backend scripting and Jekyll plugins

### Directory Structure
- `_layouts/` - Jekyll page templates (default, post, book, tool, home)
- `_includes/` - Reusable HTML components and SVG graphics (`head.html` lists the stylesheets)
- `_posts/` - Blog posts in Markdown format
- `_tools/` - Interactive web tools for science fiction writing
- `assets/controllers/` - Stimulus JavaScript controllers (one more lives in `assets/js/controllers/`)
- `assets/*.css` - Stylesheets served directly: `site.css`, `fonts.css`, `cal-heatmap.css`, plus `assets/vendor/` for Open Props
- `assets/js/` - JavaScript files

### Key Stimulus Controllers
Located in `assets/controllers/` (each tool page loads its own controller via a `<script type="module">` tag):
- `astromap_controller.js` - Interactive star map visualization
- `color_scheme_controller.js` - Dark/light theme switching
- `orbital_calculator_controller.js` / `travel_calculator_controller.js` - Space travel calculations
- `calendar_graph_controller.js` - Contribution heatmaps
- `uwp_translator_controller.js` - Traveller UWP translator: per-ruleset tables, trade codes and the T5 Importance (Ix) extension
- `wordcount_budget_controller.js`, `plot_generator_controller.js`, `season_shaper_controller.js`, `haiku_controller.js`, `drifter_saga_controller.js`, `c_story_engine_controller.js`, `days_clock_controller.js`, `shape_export_controller.js`

Most controllers self-start the Stimulus application with `window.Stimulus = Application.start()`. When a page loads more than one controller, the second one should reuse the existing app via `window.Stimulus || Application.start()` rather than starting a second application.

### Styling System
- Dark mode via `data-color-scheme` attribute on the `:root`/HTML element
- CSS custom properties for the color palette and theme tokens, defined at the top of `assets/site.css`
- Typography: Atkinson Hyperlegible (body), Fjalla One and Outfit (headings) — see `assets/fonts.css`
- Utility-style classes are hand-defined in `assets/site.css`; classes referenced only from JS controllers must exist there (nothing scans/generates them)
- Calculator-style tools (travel, orbital, UWP translator) share `assets/calculator.css`: a `.calc` wrapper that breaks out of the tool column, with cards, fields, stat tiles, a big headline number and reference tables, built only on site tokens and contrast-checked to WCAG AA. Each page links it and keeps only its own diagram styles in a page `<style>` block. Reuse it for new calculators.
- Name generators (ship names, Bloc names) share `assets/name-generator.css` (`.namegen`) and `assets/js/name_list.js` (random picks, names with Copy buttons). Reuse them for new name generators.
- The Trade Computer keeps its rules in `assets/trade-computer/`: `data.js` (tables), `engine.js` (pure rules: no DOM, storage, clock, or `Math.random`; open rules questions are in `DEFAULTS`), and `store.js` (localStorage, validation, import/export). `trade_computer_controller.js` only draws and handles events. Its rules come from the spec's SRD tables; don't add Mongoose rules. It is Open Game Content: keep `LICENSE-OGL.md` and `_includes/ogl.txt` identical.
- World sizes come from `assets/js/traveller_worlds.js`: the Classic, Mongoose, T5 and Cepheus size tables (gravity where the ruleset gives it, T5 gas giants converted from miles), the UWP parser, and the remembered ruleset choice. The two calculators and the UWP Translator import it.

### Jekyll Collections
- **_posts** - Blog articles
- **_books** - Author's published works
- **_tools** - Interactive web utilities

### Data Files
- `assets/terradoma/` - The Terradoma star chart (Imperium, Decline and Expanse layers as JSON + SVG), copied from the Postal Marines repo; the astromap tool reads the Imperium layer. See its README.
- `assets/nc-half-population/` - Census map data (paths, dots, yearly stats) for the "Where Half of North Carolina Lives" post, drawn by `population_map_controller.js` and `assets/population-map.css`. See its README.
- `assets/gendaldea*.json` - The retired Gendaldea chart, kept for reference
- `assets/wordcount.json` - Writing progress tracking
- Various CSV/JSON files supporting interactive tools

## Tool Page Rules

Every page in `_tools/` must share the same basic view. No tool gets its own look.

- **Layout:** `layout: tool` (back link, centered title), then the intro in `<aside class="mb-4 prosed md:prose-lg">`, then the tool. Don't hide the layout's title or add a custom page header. Dashboard-style tools (Travel, Orbital, UWP Translator) may use the wide `.calc` layout from `assets/calculator.css`. That's the only sanctioned variation.
- **Colors:** one standard accent for every tool: `--accent` (fills, rings), `--accent-ink` (text on it), `--accent-text` (accent-colored text), plus `--line` and `--line-strong`, all set per theme in `assets/site.css`. Never redefine them in a page. Otherwise site tokens only (`--surface-*`, `--text-*`, `--gray-*`, `--primary-*` in `assets/site.css`, or the `.calc` tokens in `assets/calculator.css`). No self-contained palettes, and no panels that ignore the theme (Stellar Drift's console was brought into line for this).
- **Theme:** every tool must work in both light and dark mode (`:root[data-color-scheme="dark"]`). Nothing may stay dark in light mode, or the reverse.
- **Contrast:** all text must meet WCAG AA in both themes: 4.5:1, or 3:1 for large text (24px+, or 18.66px+ bold). Count opacity and translucent backgrounds. Don't dim text with `opacity` below what passes. Text on an accent fill uses an ink color: white on deep accents, near-black on the bright dark-mode accents. Accent-colored text needs a shade that passes on its actual background, including tinted rows.
- **Phones:** no horizontal scroll at 320px or 390px. Hover-only UI must also work by tap.
- **Fonts:** the site fonts (`--font-sans`, `--font-display`). Monospace only for data, such as codes, numbers and generated language.
- **Before committing a new or restyled tool:** compare it with the other tool pages, and audit its contrast in both themes.

## Important Notes

- Always check for existing Stimulus controllers before creating new ones
- There is NO Tailwind/PostCSS pipeline. Styling is Open Props + the hand-written `assets/site.css`. If you use a utility class (e.g. `bg-amber-100`, `text-amber-900`), confirm it is defined in `assets/site.css` — otherwise add it. Nothing purges or generates CSS.
- Jekyll builds to `_site/` directory (gitignored)
- The only tests are for the Trade Computer: `pnpm test`, or `node --test "_test/*.test.mjs"`. Run them after changing anything in `assets/trade-computer/`
- Site is licensed under BSD 3-Clause License