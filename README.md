# Pax Pamir card maker

A web app for making custom court cards, event cards and dominance checks for **Pax Pamir (Second Edition)**, built from the game's own card art. Pick a region, suit, stars, impact icons and card actions, type the name, flavor text and special ability, upload a photo, and the card redraws as you type at real size (63 × 88 mm, 300 dpi).

- Export a card as a 300 dpi PNG, or the deck as a print-ready PDF: a print-shop sheet (6 mm gaps filled with 3 mm bleed around each card, cut marks; 9 cards on A4 or Letter, 16 on A3) or a tight sheet (cards touching, 9 per page), with an optional mirrored page of card backs for double-sided printing.
- Download the deck as a zip of 300 dpi PNGs, at the exact card size and with 3 mm bleed (for online card printers).
- Browse the portraits of all 100 real court cards (Portraits page), already cut out on a transparent background. Download a cut-out or the whole card, or put the portrait on a card exactly where the printed card has it.
- Remove a picture's background in the browser (Remove background, in the Portrait panel): free, nothing is uploaded. It uses [Transformers.js](https://github.com/huggingface/transformers.js) with the [RMBG-1.4](https://huggingface.co/briaai/RMBG-1.4) model (about 45 MB, downloaded from Hugging Face the first time; non-commercial license).
- Keep several decks. They are saved in your browser (localStorage), and each can be saved to and loaded from a JSON deck file.
- The editor follows the real cards' rules: at most 4 impact icons (tribe first and only on political cards, same icons grouped, favored suit last), at most 3 card-based actions, or 1 when the card has a special ability.

## Stack

Vite + TypeScript, no framework. Cards are drawn on a `<canvas>`; PDFs are made with [jsPDF](https://github.com/parallax/jsPDF). Deployed to GitHub Pages by `.github/workflows/deploy.yml` on every push to `main`.

```sh
npm install
npm run dev      # local dev server
npm test         # card rule tests (vitest)
npm run build    # type-check and build to dist/
```

| File | What it does |
| --- | --- |
| `src/model.ts` | Card data, card rules (`norm`, `fix`) |
| `src/draw.ts` | Canvas renderer for court, event and dominance check cards, with layout measured from the real cards |
| `src/pdf.ts` | Print sheet builder |
| `src/main.ts` | Landing page, card editor, decks views, exports |
| `src/store.ts` | Several named decks, saved in localStorage (migrates the older single deck) |
| `src/portraits.ts` | The real card portraits list, their placement, and the AI prompt |
| `src/cutout.ts` | In-browser background remover (loaded only when used) |
| `public/cards/` | Real card portraits: `cut/` cut-outs (WebP with alpha, 300 dpi), `full/` card fronts (150 dpi), `thumb/`, and `cards.json` (number, name, region, suit, portrait position) |
| `public/assets/` | Card art sprites and `meta.json` (sprite positions at 300 dpi) |

## Credits and license

Card art, icons and card back come from the Pax Pamir (Second Edition) print-and-play files and the [Rally the Troops](https://www.rally-the-troops.com/pax-pamir/) module, by Cole Wehrle and Wehrlegig Games, licensed [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). This project is shared under the same license: **personal, non-commercial use only**. Pax Pamir is a trademark of Wehrlegig Games; this is a fan project and is not affiliated with or endorsed by them.
