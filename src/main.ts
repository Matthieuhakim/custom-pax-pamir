/* UI: landing page, card editor, decks. Card drawing and rules live in draw.ts / model.ts. */
import './style.css';
import { A, forgetImg, getImg, loadFonts, loadMeta } from './assets';
import { cardCanvas, draw } from './draw';
import { buildPdf, buildZip, type Layout, type Paper } from './pdf';
import {
  ACTION_ORDER, ACTS, ART, COUNTED, EVENT_ART_H, EVENT_ART_TOP, EV_MODES, FACT, IMP, KINDS, LOOKS, MAX_IMPACTS, REGIONS, SUITS, W, H, ZOOM_MAX, ZOOM_MIN,
  actionCount, actionSprite, blank, blankOf, fix, samples, hasAbility, isCounted, isFav, maxActions, norm, uid,
  type Action, type Card, type CountedAction, type Kind, type Impact, type Suit,
} from './model';
import { AI_PROMPT, cutUrl, fullUrl, realCards, realFit, thumbUrl, type RealCard } from './portraits';
import { currentDeck, deckById, findCard, newDeck, onSaveError, parseDeckFile, persist, state, type Deck } from './store';

/* ---------- small helpers ---------- */
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const $in = (id: string) => $<HTMLInputElement>(id);
const $$ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => [...root.querySelectorAll<T & Element>(sel)] as T[];
const esc = (s: string) => String(s).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m]!);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

let toastT: number | undefined;
const toast = (t: string) => {
  const e = $('toast');
  e.textContent = t;
  e.classList.add('show');
  clearTimeout(toastT);
  toastT = window.setTimeout(() => e.classList.remove('show'), 2800);
};
onSaveError(toast);

function saveFile(name: string, data: Blob | string) {
  const blob = data instanceof Blob ? data : new Blob([data], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
const slug = (s: string) => (s || 'card').normalize('NFD').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'card';
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
const ago = (t: number) => {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return new Date(t).toLocaleDateString();
};

/* ---------- card art ---------- */
const ready = loadMeta()
  .catch(() => toast('Card art could not load.'))
  .then(loadFonts);

/** Draw a small card (deck strips, grids, the home page fan). */
async function paint(cv: HTMLCanvasElement, card: Card) {
  await ready;
  await draw(cv, card, cv.width / W, { hint: false }).catch(console.error);
  cv.classList.add('drawn');
}
const thumbHtml = (c: Card, w = 248) => `<canvas width="${w}" height="${Math.round((w * 1039) / 744)}" data-card="${c.id}" aria-hidden="true"></canvas>`;
function paintAll(root: ParentNode, cards: Card[]) {
  $$<HTMLCanvasElement>('canvas[data-card]', root).forEach((cv) => {
    const c = cards.find((x) => x.id === cv.dataset.card);
    if (c) paint(cv, c);
  });
}

/* ---------- routing ---------- */
type Route = { view: 'home' } | { view: 'create'; id?: string } | { view: 'decks' } | { view: 'deck'; id: string } | { view: 'portraits'; id?: string };
function parse(): Route {
  const [, a, b] = location.hash.split('/');
  if (a === 'card' && b) return { view: 'create', id: b };
  if (a === 'create') return { view: 'create' };
  if (a === 'decks') return { view: 'decks' };
  if (a === 'deck' && b) return { view: 'deck', id: b };
  if (a === 'portraits') return { view: 'portraits', id: b || undefined };
  return { view: 'home' };
}
const go = (hash: string) => {
  if (location.hash === hash) route();
  else location.hash = hash;
};

let shown = '';
function show(view: string) {
  for (const v of ['home', 'create', 'decks', 'deck', 'portraits']) {
    const el = $(`v-${v}`);
    const on = v === view;
    el.hidden = !on;
    if (on && shown !== view) {
      el.classList.remove('enter');
      void el.offsetWidth; // restart the entrance animation
      el.classList.add('enter');
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
  }
  $$('[data-nav]').forEach((a) => a.classList.toggle('on', a.dataset.nav === (view === 'deck' ? 'decks' : view)));
  shown = view;
}

function route() {
  const r = parse();
  if (r.view === 'home') {
    show('home');
    homeView();
  } else if (r.view === 'decks') {
    show('decks');
    decksView();
  } else if (r.view === 'portraits') {
    show('portraits');
    portraitsView(r.id);
  } else if (r.view === 'deck') {
    const d = deckById(r.id);
    if (!d) return go('#/decks');
    show('deck');
    deckView(d);
  } else {
    const hit = r.id ? findCard(r.id) : undefined;
    if (!hit) {
      const d = currentDeck();
      const c = d.cards[d.cards.length - 1];
      return c ? go(`#/card/${c.id}`) : newCard(d);
    }
    show('create');
    openCard(hit.deck, hit.card);
  }
}
window.addEventListener('hashchange', route);

/** Make a new card in a deck and open it in the editor. */
function newCard(deck = currentDeck()) {
  const c = blank();
  c.num = String(deck.cards.length + 1);
  deck.cards.push(c);
  state.current = deck.id;
  persist(deck);
  flipNext = true;
  go(`#/card/${c.id}`);
}
document.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
  if (!b) return;
  if (b.dataset.act === 'new-card') newCard();
  if (b.dataset.act === 'new-card-here') {
    const r = parse();
    newCard(r.view === 'deck' ? deckById(r.id) : undefined);
  }
});

/* ================= HOME ================= */
const showcase: Card[] = (() => {
  const s = samples();
  return [s[0], s[2], s[1]].map((c, i) => ({ ...c, id: `show-${i}` }));
})();
let fanDone = false;
function homeView() {
  if (!fanDone) {
    fanDone = true;
    $('fan').innerHTML = showcase.map((c, i) => `<div class="fan-card" style="--i:${i}">${thumbHtml(c, 372)}</div>`).join('');
    paintAll($('fan'), showcase);
  }
  const decks = [...state.decks].sort((a, b) => b.updated - a.updated).slice(0, 3);
  $('recent').innerHTML = `<div class="sec-head"><h2>Pick up where you left off</h2><a class="link" href="#/decks">All decks →</a></div>
    <div class="deck-grid">${decks.map(deckTile).join('')}</div>`;
  paintAll($('recent'), decks.flatMap((d) => d.cards));
}

/* ================= DECKS ================= */
function deckTile(d: Deck, i = 0) {
  const top = d.cards.slice(0, 3);
  return `<a class="deck-tile" href="#/deck/${d.id}" style="--i:${i}">
    <div class="stack n${top.length}">${top.map((c, k) => `<div class="s" style="--k:${k}">${thumbHtml(c)}</div>`).join('') || '<div class="s empty">Empty deck</div>'}</div>
    <div class="dt-text"><strong>${esc(d.name)}</strong><span class="muted">${plural(d.cards.length, 'card')} · edited ${ago(d.updated)}</span></div>
  </a>`;
}
function decksView() {
  const g = $('deckGrid');
  g.innerHTML = state.decks.map(deckTile).join('') + `<button type="button" class="deck-tile add" id="tileNewDeck" style="--i:${state.decks.length}"><span class="plus">+</span><strong>New deck</strong></button>`;
  paintAll(g, state.decks.flatMap((d) => d.cards));
  $('tileNewDeck').onclick = makeDeck;
}
function makeDeck() {
  const d = newDeck(`Deck ${state.decks.length + 1}`);
  state.decks.push(d);
  state.current = d.id;
  persist(d);
  go(`#/deck/${d.id}`);
  setTimeout(() => $in('deckName').select(), 50);
}
$('bNewDeck').onclick = makeDeck;
$in('imp').addEventListener('change', async (e) => {
  const input = e.target as HTMLInputElement;
  const f = input.files?.[0];
  input.value = '';
  if (!f) return;
  try {
    const d = parseDeckFile(await f.text(), f.name.replace(/\.json$/i, '') || 'Loaded deck');
    state.decks.push(d);
    persist(d);
    toast(`Deck loaded: ${plural(d.cards.length, 'card')}.`);
    go(`#/deck/${d.id}`);
  } catch {
    toast('That file is not a deck file.');
  }
});

/* ================= ONE DECK ================= */
let openDeck: Deck;
function deckView(d: Deck) {
  openDeck = d;
  state.current = d.id;
  $in('deckName').value = d.name;
  deckMeta();
  const g = $('cardGrid');
  g.innerHTML =
    d.cards
      .map(
        (c, i) => `<div class="cg-card" data-id="${c.id}" style="--i:${Math.min(i, 12)}">
      <a href="#/card/${c.id}" class="cg-face" aria-label="Edit ${esc(c.name)}">${thumbHtml(c)}</a>
      <div class="cg-row">
        <label class="check"><input type="checkbox" data-print ${c.print ? 'checked' : ''}> <span class="cg-name">${esc(c.name || 'Untitled')}</span></label>
        <span class="cg-tools">
          <button type="button" class="icon-btn" data-dup title="Duplicate" aria-label="Duplicate ${esc(c.name)}">⧉</button>
          <button type="button" class="icon-btn" data-del title="Delete" aria-label="Delete ${esc(c.name)}">✕</button>
        </span>
      </div>
    </div>`,
      )
      .join('') + `<button type="button" class="cg-card add" data-act="new-card-here" style="--i:${Math.min(d.cards.length, 12)}"><span class="plus">+</span>Add a card</button>`;
  paintAll(g, d.cards);
}
function deckMeta() {
  const d = openDeck;
  const n = d.cards.filter((c) => c.print).length;
  $('deckMeta').textContent = `${plural(d.cards.length, 'card')} · edited ${ago(d.updated)}`;
  $('printCount').textContent = `${n} of ${plural(d.cards.length, 'card')} selected, ${plural(Math.ceil(n / 9), 'page')}`;
}
$in('deckName').addEventListener('input', () => {
  openDeck.name = $in('deckName').value || 'Untitled deck';
  persist(openDeck);
});
$('cardGrid').addEventListener('change', (e) => {
  const t = e.target as HTMLInputElement;
  const id = t.closest<HTMLElement>('.cg-card')?.dataset.id;
  const c = openDeck.cards.find((x) => x.id === id);
  if (c && t.matches('[data-print]')) {
    c.print = t.checked;
    persist(openDeck);
    deckMeta();
  }
});
$('cardGrid').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-dup],button[data-del]');
  if (!b) return;
  const el = b.closest<HTMLElement>('.cg-card')!;
  const i = openDeck.cards.findIndex((x) => x.id === el.dataset.id);
  if (i < 0) return;
  if (b.matches('[data-dup]')) {
    const c = openDeck.cards[i];
    openDeck.cards.splice(i + 1, 0, { ...structuredClone(c), id: uid(), name: `${c.name} (copy)` });
    persist(openDeck);
    deckView(openDeck);
    return;
  }
  if (!armed(b, 'Click again to delete')) return;
  el.classList.add('leaving');
  setTimeout(
    () => {
      openDeck.cards.splice(i, 1);
      persist(openDeck);
      deckView(openDeck);
    },
    reduced ? 0 : 220,
  );
});
const setAllPrint = (v: boolean) => {
  openDeck.cards.forEach((c) => (c.print = v));
  $$<HTMLInputElement>('#cardGrid [data-print]').forEach((i) => (i.checked = v));
  persist(openDeck);
  deckMeta();
};
$('selAll').onclick = () => setAllPrint(true);
$('selNone').onclick = () => setAllPrint(false);
$('bExp').onclick = () => saveFile(`${slug(openDeck.name)}.json`, JSON.stringify({ name: openDeck.name, cards: openDeck.cards }));
$('bDelDeck').onclick = () => {
  const b = $<HTMLButtonElement>('bDelDeck');
  if (!armed(b, 'Click again to delete the deck')) return;
  state.decks.splice(state.decks.indexOf(openDeck), 1);
  if (!state.decks.length) state.decks.push(newDeck('My deck'));
  state.current = state.decks[0].id;
  persist();
  toast(`Deleted “${openDeck.name}”.`);
  go('#/decks');
};
$('bPdf').onclick = async () => {
  const list = openDeck.cards.filter((d) => d.print);
  if (!list.length) return toast('Select at least one card to print.');
  const btn = $<HTMLButtonElement>('bPdf');
  btn.disabled = true;
  btn.classList.add('busy');
  toast('Building the print sheet…');
  try {
    await ready;
    const blob = await buildPdf(list, $<HTMLSelectElement>('paper').value as Paper, $in('backs').checked, $<HTMLSelectElement>('layout').value as Layout);
    saveFile(`${slug(openDeck.name)}.pdf`, blob);
  } catch (e) {
    console.error(e);
    toast('The PDF could not be built. Check your internet connection.');
  }
  btn.disabled = false;
  btn.classList.remove('busy');
};

const LAYOUT_HINT: Record<Layout, string> = {
  shop: 'For a print shop: a 6 mm gap between cards, filled with 3 mm of extra art (bleed) around each card so a cut a little off never shows white. Cut on the marks, then ask for 3 mm rounded corners. A4 and Letter hold 9 cards, A3 holds 16. Print at 100%.',
  tight: 'Cards touch, 9 per page, cut marks around the edge: quickest to cut at home with a paper trimmer. Print at 100% (not “fit to page”).',
};
const layoutHint = () => {
  const l = $<HTMLSelectElement>('layout').value as Layout;
  $('layoutHint').textContent = `${LAYOUT_HINT[l]} With card backs on, print double-sided and flip on the long edge.`;
};
$('layout').addEventListener('change', layoutHint);
layoutHint();
$('bZip').onclick = async () => {
  const list = openDeck.cards.filter((d) => d.print);
  if (!list.length) return toast('Select at least one card.');
  const btn = $<HTMLButtonElement>('bZip');
  btn.disabled = true;
  btn.classList.add('busy');
  try {
    await ready;
    const pad = String(list.length).length;
    const blob = await buildZip(list, (c, i) => `${String(i + 1).padStart(pad, '0')}-${slug(c.name)}`, (n) => toast(`Making the PNGs: ${n} of ${list.length}…`));
    saveFile(`${slug(openDeck.name)}-cards.zip`, blob);
    toast('Zip ready.');
  } catch (e) {
    console.error(e);
    toast('The zip could not be made.');
  }
  btn.disabled = false;
  btn.classList.remove('busy');
};

/** Two-step confirm for destructive buttons: returns true on the second click within 3 s. */
function armed(b: HTMLElement, label: string): boolean {
  if (b.dataset.armed) {
    delete b.dataset.armed;
    return true;
  }
  const old = b.innerHTML;
  b.dataset.armed = '1';
  b.classList.add('armed');
  if (!b.classList.contains('icon-btn')) b.textContent = label;
  else b.title = label;
  setTimeout(() => {
    delete b.dataset.armed;
    b.classList.remove('armed');
    b.innerHTML = old;
  }, 3000);
  return false;
}

/* ================= EDITOR ================= */
let cur: Card = blank();
let curDeck: Deck = currentDeck();
let flipNext = false;

const SUIT_SHORT: Record<Suit, string> = { political: 'Political', intelligence: 'Intelligence', economic: 'Economic', military: 'Military' };
const impIcon = (t: Impact) => `${A}${isFav(t) ? `fav_${t.slice(4)}` : t}.png`;
const impLabel = (t: Impact) => (isFav(t) ? `Favored ${SUIT_SHORT[t.slice(4) as Suit].toLowerCase()}` : IMP[t]);
const impList: Impact[] = [...(Object.keys(IMP) as Impact[]), ...(Object.keys(SUITS).map((s) => `fav-${s}`) as Impact[])];
const LOOK_LABEL: Record<(typeof LOOKS)[number], string> = { engraving: 'Old engraving', painted: 'Hand-colored', natural: 'Natural photo' };

/* static pickers */
$('suit').innerHTML = (Object.keys(SUITS) as Suit[])
  .map((s) => `<button type="button" class="tile" data-k="suit" data-v="${s}" aria-pressed="false"><img src="${A}badge_${s}.png" alt=""><span>${SUIT_SHORT[s]}</span></button>`)
  .join('');
$('region').innerHTML = REGIONS.map((r) => `<button type="button" class="tile" data-k="region" data-v="${r}" aria-pressed="false"><img src="${A}region_${r}.png" alt=""><span>${r}</span></button>`).join('');
const KIND_PIC: Record<Kind, string> = { court: 'art_Kabul_economic.jpg', event: 'ev_art_event.jpg', dominance: 'ev_top_dominance.jpg' };
$('kind').innerHTML = (Object.keys(KINDS) as Kind[]).map((k) => `<button type="button" class="tile" data-k="kind" data-v="${k}" aria-pressed="false"><img src="${A}${KIND_PIC[k]}" alt="">${KINDS[k]}</button>`).join('');
$('evIcon').innerHTML =
  '<button type="button" data-k="evIcon" data-v="" aria-pressed="false">Title and effect</button>' +
  (Object.keys(SUITS) as Suit[]).map((s) => `<button type="button" data-k="evIcon" data-v="${s}" aria-pressed="false" title="Favored suit changes to ${SUIT_SHORT[s].toLowerCase()}"><img src="${A}fav_${s}.png" alt="">${SUIT_SHORT[s]} icon</button>`).join('');
$('evMode').innerHTML = Object.entries(EV_MODES).map(([k, v]) => `<button type="button" data-k="evMode" data-v="${k}" aria-pressed="false">${v}</button>`).join('');
$('look').innerHTML = LOOKS.map((l) => `<button type="button" data-k="look" data-v="${l}" aria-pressed="false">${LOOK_LABEL[l]}</button>`).join('');
const facSeg = (k: 'patriot' | 'prize', none: string) =>
  `<button type="button" data-k="${k}" data-v="" aria-pressed="false">${none}</button>` +
  Object.entries(FACT).map(([f, n]) => `<button type="button" data-k="${k}" data-v="${f}" aria-pressed="false"><i class="dot ${f}"></i>${n}</button>`).join('');
$('patriot').innerHTML = facSeg('patriot', 'Not a patriot');
$('prize').innerHTML = facSeg('prize', 'No prize');
$('addImpact').innerHTML = impList.map((t) => `<button type="button" class="pal" data-i="${t}" title="Add ${impLabel(t)}"><img src="${impIcon(t)}" alt=""><span>${impLabel(t)}</span></button>`).join('');

/* suit-dependent pickers */
function rankButtons() {
  $('rank').innerHTML = [1, 2, 3]
    .map((n) => `<button type="button" data-k="rank" data-v="${n}" aria-pressed="false" aria-label="${plural(n, 'star')}">${`<img src="${A}star_${cur.suit}.png" alt="">`.repeat(n)}</button>`)
    .join('');
}
function actionTiles() {
  $('actions').innerHTML = ACTION_ORDER.map((a) => {
    const counts = isCounted(a)
      ? `<div class="cnt" role="group" aria-label="${ACTS[a]}: number of icons">${Array.from({ length: COUNTED[a] }, (_, i) => `<button type="button" data-a="${a}" data-n="${i + 1}" aria-pressed="false" aria-label="${ACTS[a]} ×${i + 1}">×${i + 1}</button>`).join('')}</div>`
      : '';
    return `<div class="act-wrap"><button type="button" class="act" data-a="${a}" aria-pressed="false"><img src="${A}${actionSprite(a, actionCount(cur, a), cur.suit)}.png" alt=""><span>${ACTS[a]}</span></button>${counts}</div>`;
  }).join('');
}

const textFields = ['name', 'num', 'flavor', 'abT', 'abX', 'evT', 'evX', 'evBX', 'blend', 'zoom', 'px', 'py', 'rot'] as const;
type TextField = (typeof textFields)[number];
const numeric: TextField[] = ['blend', 'zoom', 'px', 'py', 'rot'];
const isTextField = (k: string): k is TextField => (textFields as readonly string[]).includes(k);

/** Sync every control with the current card. */
function fill() {
  rankButtons();
  actionTiles();
  for (const k of textFields) $in(k).value = String(cur[k] ?? '');
  pressed();
  chips();
  acts();
  photoUi();
  abUi();
  kindUi();
}
/** Show the editor sections that the card type uses. */
function kindUi() {
  $('f').dataset.kind = cur.kind;
  $in('evName').value = cur.name;
  $in('evNum').value = cur.num;
  $('f').classList.toggle('icon-top', cur.kind === 'event' && !!cur.evIcon);
  $in('name').placeholder = cur.kind === 'court' ? 'Card title' : 'Title of the bottom half';
}
/** Switching type keeps everything typed so far and fills empty event text with the real cards' wording. */
function setKind(k: Kind) {
  const was = cur.kind;
  cur.kind = k;
  if (k === 'court' || k === was) return;
  const d = blankOf(k);
  if (k === 'dominance') {
    cur.name = d.name; // dominance checks are always titled like the real ones
    if (!cur.evT || was === 'event') cur.evT = d.evT;
    if (!cur.evX || was === 'event') cur.evX = d.evX;
    if (!cur.evBX || was === 'event') cur.evBX = d.evBX;
    cur.evIcon = '';
  } else {
    if (!cur.name || /^new card$/i.test(cur.name) || was === 'dominance') cur.name = d.name;
    for (const f of ['evT', 'evX', 'evBX'] as const) if (!cur[f] || was === 'dominance') cur[f] = d[f];
  }
  for (const f of ['name', 'evT', 'evX', 'evBX'] as const) $in(f).value = cur[f];
}
function pressed() {
  $$<HTMLButtonElement>('#f [data-k]').forEach((b) => {
    const v = String(cur[b.dataset.k as keyof Card] ?? '');
    b.setAttribute('aria-pressed', String(v === b.dataset.v));
  });
}
function photoUi() {
  const has = !!cur.photo;
  $('photoTools').hidden = !has;
  $('drop').classList.toggle('has', has);
  $('drop').querySelector('strong')!.textContent = has ? 'Replace the photo' : 'Drop a photo here';
  $<HTMLAnchorElement>('pickReal').href = `#/portraits/${cur.id}`;
  $('cv').classList.toggle('movable', has);
  picOut();
  $('bCutUndo').hidden = !(undoPhoto && undoPhoto.id === cur.id);
  if (!cutBusy) $('cutMsg').textContent = '';
}
function chips() {
  $('impCount').textContent = `${cur.impacts.length} / ${MAX_IMPACTS}`;
  $('impacts').innerHTML = cur.impacts.length
    ? cur.impacts.map((t, i) => `<button type="button" class="pill" data-rm="${i}" title="Remove ${esc(impLabel(t))}"><img src="${impIcon(t)}" alt=""><span>${esc(impLabel(t))}</span><b aria-hidden="true">✕</b></button>`).join('')
    : '<span class="fine empty-row">No icons yet. Pick from the list below.</span>';
  const full = cur.impacts.length >= MAX_IMPACTS;
  const hasFav = cur.impacts.some(isFav);
  $$<HTMLButtonElement>('#addImpact button').forEach((b) => {
    const t = b.dataset.i as Impact;
    const tribeOff = t === 'tribe' && cur.suit !== 'political';
    b.disabled = tribeOff || (full && !(isFav(t) && hasFav));
    b.title = tribeOff ? 'Tribes only appear on political cards' : b.disabled ? 'A card has at most 4 icons' : `Add ${impLabel(t)}`;
  });
}
function acts() {
  const max = maxActions(cur);
  $('actCount').textContent = `${cur.actions.length} / ${max}`;
  $$<HTMLButtonElement>('#actions .act').forEach((b) => {
    const a = b.dataset.a as Action;
    b.setAttribute('aria-pressed', String(cur.actions.includes(a)));
    b.querySelector('img')!.src = `${A}${actionSprite(a, actionCount(cur, a), cur.suit)}.png`;
  });
  $$<HTMLButtonElement>('#actions .cnt button').forEach((b) => {
    const a = b.dataset.a as Action;
    b.setAttribute('aria-pressed', String(actionCount(cur, a) === +b.dataset.n!));
    b.closest('.cnt')!.classList.toggle('on', cur.actions.includes(a));
  });
  $('actHint').textContent = hasAbility(cur)
    ? 'A card with a special ability has 1 action.'
    : 'Up to 3. Tax can show up to 2 coins, move up to 3 flags and battle up to 2. Actions sit centered under short text and to the right when it is long, like the real cards.';
}

/* preview */
const cv = $<HTMLCanvasElement>('cv');
let busy = false, again = false, rT: number | undefined;
async function render() {
  if (busy) {
    again = true;
    return;
  }
  busy = true;
  await ready;
  await draw(cv, cur, cv.width / W).catch(console.error);
  busy = false;
  const t = document.querySelector<HTMLCanvasElement>(`#strip canvas[data-card="${cur.id}"]`);
  if (t) paint(t, cur);
  if (again) {
    again = false;
    render();
  }
}
const changed = () => {
  persist(curDeck);
  clearTimeout(rT);
  rT = window.setTimeout(render, 25);
  const n = document.querySelector(`#strip .th[data-id="${cur.id}"] .th-name`);
  if (n) n.textContent = cur.name || 'Untitled';
};

function openCard(deck: Deck, card: Card) {
  const same = card === cur;
  cur = card;
  curDeck = deck;
  state.current = deck.id;
  $('deckSel').innerHTML = state.decks.map((d) => `<option value="${d.id}" ${d === deck ? 'selected' : ''}>${esc(d.name)}</option>`).join('') + '<option value="__new">+ New deck</option>';
  $('cardPos').textContent = `Card ${deck.cards.indexOf(card) + 1} of ${deck.cards.length}`;
  $('filmTitle').textContent = deck.name;
  $<HTMLAnchorElement>('toDeck').href = `#/deck/${deck.id}`;
  fill();
  strip();
  if (!same) render();
  if (flipNext) {
    flipNext = false;
    flipIn();
    setTimeout(() => {
      $in('name').focus({ preventScroll: true });
      $in('name').select();
    }, reduced ? 0 : 450);
  }
}
function strip() {
  $('strip').innerHTML =
    curDeck.cards
      .map((c) => `<a class="th${c === cur ? ' on' : ''}" data-id="${c.id}" href="#/card/${c.id}" aria-label="Edit ${esc(c.name)}"${c === cur ? ' aria-current="true"' : ''}>${thumbHtml(c)}<span class="th-name">${esc(c.name || 'Untitled')}</span></a>`)
      .join('') + '<button type="button" class="th add" data-act="new-card-here-ed" aria-label="New card in this deck"><span class="plus">+</span><span class="th-name">New card</span></button>';
  paintAll($('strip'), curDeck.cards);
  document.querySelector('#strip .th.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
$('strip').addEventListener('click', (e) => {
  if ((e.target as HTMLElement).closest('[data-act="new-card-here-ed"]')) newCard(curDeck);
});

function flipIn() {
  if (reduced) return;
  const f = $('flip');
  f.classList.add('no-anim', 'flipped');
  void f.offsetWidth;
  f.classList.remove('no-anim');
  requestAnimationFrame(() => f.classList.remove('flipped'));
}

/* edits */
$('f').addEventListener('input', (e) => {
  const t = e.target as HTMLInputElement;
  if (t.id === 'evName' || t.id === 'evNum') {
    if (t.id === 'evName') cur.name = $in('name').value = t.value;
    else cur.num = $in('num').value = t.value;
    changed();
    return;
  }
  if (!isTextField(t.id)) return;
  (cur as unknown as Record<string, unknown>)[t.id] = numeric.includes(t.id) ? +t.value : t.value;
  if (t.id === 'abT' || t.id === 'abX') limitActs();
  if (t.id === 'zoom' || t.id === 'rot') picOut();
  changed();
});
$('f').addEventListener('submit', (e) => e.preventDefault());
$('f').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-k]');
  if (!b) return;
  const k = b.dataset.k as 'suit' | 'region' | 'rank' | 'look' | 'patriot' | 'prize' | 'kind' | 'evIcon' | 'evMode';
  const v = b.dataset.v!;
  if (k === 'kind') setKind(v as Kind);
  else (cur as unknown as Record<string, unknown>)[k] = k === 'rank' ? +v : v;
  if (k === 'kind' || k === 'evIcon') kindUi();
  if (k === 'suit') {
    const n0 = cur.impacts.length;
    cur.impacts = norm(cur.impacts, cur.suit);
    if (cur.impacts.length < n0) toast('Tribes only appear on political cards, so it was removed.');
    rankButtons();
    actionTiles();
    chips();
    acts();
  }
  pressed();
  pulse(b);
  changed();
});
const pulse = (el: Element) => {
  el.classList.remove('pop');
  void (el as HTMLElement).offsetWidth;
  el.classList.add('pop');
};

function limitActs(last?: Action) {
  const max = maxActions(cur);
  if (cur.actions.length > max) {
    const keep = last ? [last] : [];
    cur.actions = [...keep, ...cur.actions.filter((a) => a !== last)].slice(0, max).sort((a, b) => ACTION_ORDER.indexOf(a) - ACTION_ORDER.indexOf(b));
    toast(max === 1 ? 'A card with a special ability has 1 action.' : 'A card has at most 3 actions.');
  }
  for (const k of Object.keys(cur.actionCounts) as CountedAction[]) if (!cur.actions.includes(k)) delete cur.actionCounts[k];
  acts();
}
$('actions').addEventListener('click', (e) => {
  const n = (e.target as HTMLElement).closest<HTMLButtonElement>('.cnt button');
  if (n) {
    const a = n.dataset.a as Action;
    if (!isCounted(a)) return;
    const k = +n.dataset.n!;
    if (k > 1) cur.actionCounts[a] = k;
    else delete cur.actionCounts[a];
    // picking a count also puts the action on the card
    if (!cur.actions.includes(a)) {
      cur.actions = [...cur.actions, a].sort((x, y) => ACTION_ORDER.indexOf(x) - ACTION_ORDER.indexOf(y));
      limitActs(a);
    }
    if (!cur.actions.includes(a)) delete cur.actionCounts[a];
    acts();
    pulse(n);
    changed();
    return;
  }
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button.act');
  if (!b) return;
  const a = b.dataset.a as Action;
  const on = cur.actions.includes(a);
  cur.actions = (on ? cur.actions.filter((x) => x !== a) : [...cur.actions, a]).sort((x, y) => ACTION_ORDER.indexOf(x) - ACTION_ORDER.indexOf(y));
  limitActs(on ? undefined : a);
  pulse(b);
  changed();
});

$('addImpact').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
  if (!b || b.disabled) return;
  const t = b.dataset.i as Impact;
  let next = [...cur.impacts, t];
  if (isFav(t)) next = [...cur.impacts.filter((x) => !isFav(x)), t];
  if (next.length > MAX_IMPACTS) return toast('A card has at most 4 impact icons.');
  cur.impacts = norm(next, cur.suit);
  chips();
  const idx = cur.impacts.lastIndexOf(t);
  const p = $$('#impacts .pill')[idx];
  if (p) p.classList.add('pop');
  changed();
});
$('impacts').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-rm]');
  if (!b) return;
  const i = +b.dataset.rm!;
  const done = () => {
    cur.impacts.splice(i, 1);
    chips();
    changed();
  };
  if (reduced) return done();
  b.classList.add('out');
  setTimeout(done, 160);
});

/* portrait: click or drag and drop */
async function takePhoto(f: File | undefined) {
  if (!f || !f.type.startsWith('image/')) return f && toast('That file is not an image.');
  const url = URL.createObjectURL(f);
  const i = await getImg(url);
  forgetImg(url);
  if (!i) return toast('That image could not be read.');
  const m = 1400, k = Math.min(1, m / Math.max(i.width, i.height));
  const c = document.createElement('canvas');
  c.width = Math.round(i.width * k);
  c.height = Math.round(i.height * k);
  c.getContext('2d')!.drawImage(i, 0, 0, c.width, c.height);
  URL.revokeObjectURL(url);
  cur.photo = c.toDataURL(/png|webp|gif/.test(f.type) ? 'image/png' : 'image/jpeg', 0.9);
  undoPhoto = null;
  resetPic();
  photoUi();
  changed();
}
$in('photo').addEventListener('change', (e) => {
  const input = e.target as HTMLInputElement;
  takePhoto(input.files?.[0]);
  input.value = '';
});
const drop = $('drop');
['dragenter', 'dragover'].forEach((t) =>
  drop.addEventListener(t, (e) => {
    e.preventDefault();
    drop.classList.add('over');
  }),
);
['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, () => drop.classList.remove('over')));
drop.addEventListener('drop', (e) => {
  e.preventDefault();
  takePhoto((e as DragEvent).dataTransfer?.files[0]);
});
// dropping a photo anywhere on the editor also works
$('v-create').addEventListener('dragover', (e) => e.preventDefault());
$('v-create').addEventListener('drop', (e) => {
  if ((e.target as HTMLElement).closest('#drop')) return;
  e.preventDefault();
  takePhoto(e.dataTransfer?.files[0]);
});
$in('abOn').addEventListener('change', () => {
  cur.ability = $in('abOn').checked;
  abUi();
  limitActs();
  changed();
  if (cur.ability && !cur.abT && !cur.abX) $in('abT').focus();
});
/** The ability fields show while the ability is switched on; switching it off keeps the text. */
function abUi() {
  $in('abOn').checked = cur.ability;
  $('abFields').hidden = !cur.ability;
}
$('noPhoto').onclick = () => {
  cur.photo = '';
  undoPhoto = null;
  photoUi();
  changed();
};

/* picture controls: size, rotation, mirror, and dragging on the preview */
/** The picture area of the current card, in card px at 300 dpi. */
const picArea = () => (cur.kind === 'court' ? { top: 0, w: W, h: ART } : { top: EVENT_ART_TOP, w: W, h: EVENT_ART_H });
function picOut() {
  $('zoomOut').textContent = `${Math.round(cur.zoom)}%`;
  $('rotOut').textContent = `${Math.round(cur.rot)}°`;
  $('bFlip').setAttribute('aria-pressed', String(!!cur.flip));
}
function picSync() {
  for (const k of ['zoom', 'px', 'py', 'rot'] as const) $in(k).value = String(cur[k]);
  picOut();
}
function resetPic() {
  Object.assign(cur, { zoom: 100, px: 0, py: 0, rot: 0, flip: false });
  picSync();
}
/** Zoom that makes the (rotated) photo just fit inside the area, or just cover it. */
async function zoomFor(mode: 'fit' | 'fill'): Promise<number | null> {
  const i = await getImg(cur.photo);
  if (!i) return null;
  const { w: aw, h: ah } = picArea();
  const r = (cur.rot * Math.PI) / 180, c = Math.abs(Math.cos(r)), s = Math.abs(Math.sin(r));
  const bw = i.width * c + i.height * s, bh = i.width * s + i.height * c; // rotated bounding box
  const base = Math.max(aw / i.width, ah / i.height); // zoom 100
  const k = mode === 'fit' ? Math.min(aw / bw, ah / bh) : Math.max(aw / bw, ah / bh);
  return Math.round(((100 * k) / base) * 10) / 10;
}
const clampZoom = (z: number) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));
for (const [id, mode] of [['bFit', 'fit'], ['bFill', 'fill']] as const) {
  $(id).onclick = async () => {
    const z = await zoomFor(mode);
    if (z == null) return;
    Object.assign(cur, { zoom: clampZoom(z), px: 0, py: 0 });
    picSync();
    changed();
  };
}
const turn = (d: number) => {
  cur.rot = ((((cur.rot + d + 180) % 360) + 360) % 360) - 180;
  picSync();
  changed();
};
$('bRotL').onclick = () => turn(-90);
$('bRotR').onclick = () => turn(90);
$('bFlip').onclick = () => {
  cur.flip = !cur.flip;
  picOut();
  changed();
};
$('bPicReset').onclick = () => {
  resetPic();
  changed();
};

/** Zoom by a factor, keeping the point under the pointer (card px) where it is. */
function zoomAt(f: number, u: number, v: number) {
  const { top, w: aw, h: ah } = picArea();
  const z = clampZoom(cur.zoom * f);
  const ratio = z / cur.zoom;
  const cx = aw / 2 + (cur.px / 100) * aw, cy = top + ah / 2 + (cur.py / 100) * ah;
  cur.px = ((u + (cx - u) * ratio - aw / 2) / aw) * 100;
  cur.py = ((v + (cy - v) * ratio - top - ah / 2) / ah) * 100;
  cur.zoom = z;
  picSync();
  changed();
}
/** Pointer position in card px (300 dpi). */
const cardPt = (e: { clientX: number; clientY: number }) => {
  const r = cv.getBoundingClientRect();
  return { u: ((e.clientX - r.left) / r.width) * W, v: ((e.clientY - r.top) / r.height) * H };
};
const inPic = (v: number) => {
  const { top, h } = picArea();
  return v >= top && v <= top + h;
};
const ptrs = new Map<number, { u: number; v: number }>();
let picDrag = false;
cv.addEventListener('pointerdown', (e) => {
  if (!cur.photo || !inPic(cardPt(e).v)) return;
  e.preventDefault();
  cv.setPointerCapture(e.pointerId);
  ptrs.set(e.pointerId, cardPt(e));
  picDrag = true;
  cv.classList.add('dragging');
  tilt.style.setProperty('--rx', '0deg');
  tilt.style.setProperty('--ry', '0deg');
});
cv.addEventListener('pointermove', (e) => {
  const was = ptrs.get(e.pointerId);
  if (!was) return;
  const now = cardPt(e);
  const { w: aw, h: ah } = picArea();
  if (ptrs.size === 1) {
    cur.px += ((now.u - was.u) / aw) * 100;
    cur.py += ((now.v - was.v) / ah) * 100;
    ptrs.set(e.pointerId, now);
    picSync();
    changed();
    return;
  }
  // two fingers: pinch to resize around their middle
  const other = [...ptrs.entries()].find(([id]) => id !== e.pointerId)![1];
  const d0 = Math.hypot(was.u - other.u, was.v - other.v), d1 = Math.hypot(now.u - other.u, now.v - other.v);
  ptrs.set(e.pointerId, now);
  if (d0 > 4) zoomAt(d1 / d0, (now.u + other.u) / 2, (now.v + other.v) / 2);
});
const endDrag = (e: PointerEvent) => {
  ptrs.delete(e.pointerId);
  if (ptrs.size) return;
  picDrag = false;
  cv.classList.remove('dragging');
};
cv.addEventListener('pointerup', endDrag);
cv.addEventListener('pointercancel', endDrag);
cv.addEventListener(
  'wheel',
  (e) => {
    const p = cardPt(e);
    if (!cur.photo || !inPic(p.v)) return;
    e.preventDefault();
    zoomAt(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.004), p.u, p.v);
  },
  { passive: false },
);

/* background remover: runs in the browser, loaded on first use */
let undoPhoto: { id: string; photo: string } | null = null;
let cutBusy = false;
$('bCut').onclick = async () => {
  if (!cur.photo || cutBusy) return;
  const card = cur, deck = curDeck, btn = $<HTMLButtonElement>('bCut'), msg = $('cutMsg');
  cutBusy = true;
  btn.disabled = true;
  btn.classList.add('busy');
  try {
    const { removeBackground } = await import('./cutout');
    const before = card.photo;
    const png = await removeBackground(before, (t) => (msg.textContent = t));
    card.photo = png;
    undoPhoto = { id: card.id, photo: before };
    if (card === cur) {
      photoUi();
      changed();
    } else persist(deck);
    msg.textContent = 'Background removed. Not clean? Undo it, or try a picture with a plainer background.';
  } catch (e) {
    console.error(e);
    msg.textContent = 'The background could not be removed. Check your internet connection (the tool downloads once), then try again.';
  }
  cutBusy = false;
  btn.disabled = false;
  btn.classList.remove('busy');
};
$('bCutUndo').onclick = () => {
  if (!undoPhoto || undoPhoto.id !== cur.id) return;
  cur.photo = undoPhoto.photo;
  undoPhoto = null;
  photoUi();
  changed();
};
$('bPhotoDl').onclick = async () => {
  if (!cur.photo) return;
  const blob = await pngBlob(cur.photo);
  if (blob) saveFile(`${slug(cur.name)}-portrait.png`, blob);
};
/** Any image URL as a PNG file (keeps transparency). */
async function pngBlob(src: string): Promise<Blob | null> {
  const i = await getImg(src);
  if (!i) return null;
  const c = document.createElement('canvas');
  c.width = i.naturalWidth;
  c.height = i.naturalHeight;
  c.getContext('2d')!.drawImage(i, 0, 0);
  return new Promise((r) => c.toBlob(r, 'image/png'));
}

/* ================= REAL CARD PORTRAITS ================= */
const ptFilter = { q: '', region: '', suit: '' };
let ptFor: string | undefined; // card id when picking a portrait for an existing card
let ptSel: RealCard | undefined;
$in('aiPrompt').value = AI_PROMPT;
$('bCopyPrompt').onclick = async () => {
  try {
    await navigator.clipboard.writeText(AI_PROMPT);
    toast('Prompt copied.');
  } catch {
    $in('aiPrompt').select();
    toast('Press Ctrl+C (⌘C on a Mac) to copy.');
  }
};
$('ptRegion').innerHTML =
  '<button type="button" data-pr="" aria-pressed="true">All regions</button>' +
  REGIONS.map((r) => `<button type="button" data-pr="${r}" aria-pressed="false"><img src="${A}region_${r}.png" alt="">${r}</button>`).join('');
$('ptSuit').innerHTML =
  '<button type="button" data-ps="" aria-pressed="true">All suits</button>' +
  (Object.keys(SUITS) as Suit[]).map((s) => `<button type="button" data-ps="${s}" aria-pressed="false"><img src="${A}badge_${s}.png" alt="">${SUIT_SHORT[s]}</button>`).join('');
function segPick(id: string, attr: 'pr' | 'ps', key: 'region' | 'suit') {
  $(id).addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>(`[data-${attr}]`);
    if (!b) return;
    ptFilter[key] = b.dataset[attr]!;
    $$(`#${id} [data-${attr}]`).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    ptGrid();
  });
}
segPick('ptRegion', 'pr', 'region');
segPick('ptSuit', 'ps', 'suit');
$in('ptQ').addEventListener('input', () => {
  ptFilter.q = $in('ptQ').value.trim().toLowerCase();
  ptGrid();
});
function portraitsView(id?: string) {
  ptFor = id && findCard(id) ? id : undefined;
  const back = $<HTMLAnchorElement>('ptBack');
  back.hidden = !ptFor;
  if (ptFor) back.href = `#/card/${ptFor}`;
  $('ptUse').textContent = ptFor ? 'Use on my card' : 'Use on a new card';
  ptGrid();
}
async function ptGrid() {
  const all = await realCards();
  const f = ptFilter;
  const hits = all.filter(
    (c) => (!f.region || c.region === f.region) && (!f.suit || c.suit === f.suit) && (!f.q || c.name.toLowerCase().includes(f.q) || String(c.n) === f.q),
  );
  $('ptGrid').innerHTML = hits.length
    ? hits
        .map(
          (c, i) => `<button type="button" class="pt-tile" data-n="${c.n}" style="--i:${Math.min(i, 16)}">
      <span class="pt-thumb"><img src="${thumbUrl(c)}" alt="" loading="lazy"></span>
      <span class="pt-cap"><strong>${esc(c.name)}</strong><span class="muted">#${c.n} · ${c.region}</span></span>
    </button>`,
        )
        .join('')
    : `<p class="muted">${all.length ? 'No card matches.' : 'The card pictures could not load.'}</p>`;
}
$('ptGrid').addEventListener('click', async (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-n]');
  if (!b) return;
  const c = (await realCards()).find((x) => x.n === Number(b.dataset.n));
  if (c) openPortrait(c);
});
const dlg = $<HTMLDialogElement>('ptDlg');
function openPortrait(c: RealCard) {
  ptSel = c;
  const full = $<HTMLImageElement>('ptFull'), cut = $<HTMLImageElement>('ptCut');
  full.src = fullUrl(c);
  full.alt = `The real ${c.name} card`;
  cut.src = cutUrl(c);
  cut.alt = `${c.name}, cut out`;
  $('ptName').textContent = c.name;
  $('ptMeta').textContent = `Card ${c.n} · ${c.region} · ${SUIT_SHORT[c.suit]}`;
  dlg.showModal();
}
$('ptClose').onclick = () => dlg.close();
dlg.addEventListener('click', (e) => {
  if (e.target === dlg) dlg.close(); // click on the backdrop
});
$('ptDlCut').onclick = async () => {
  if (!ptSel) return;
  const blob = await pngBlob(cutUrl(ptSel));
  if (blob) saveFile(`${ptSel.n}-${slug(ptSel.name)}-cutout.png`, blob);
  else toast('The picture could not load.');
};
$('ptDlFull').onclick = async () => {
  if (!ptSel) return;
  const r = await fetch(fullUrl(ptSel)).catch(() => null);
  if (r?.ok) saveFile(`${ptSel.n}-${slug(ptSel.name)}.jpg`, await r.blob());
  else toast('The picture could not load.');
};
$('ptUse').onclick = () => {
  if (!ptSel) return;
  const rc = ptSel;
  const hit = ptFor ? findCard(ptFor) : undefined;
  let deck: Deck, card: Card;
  if (hit) ({ deck, card } = hit);
  else {
    deck = currentDeck();
    card = blank();
    card.num = String(deck.cards.length + 1);
    card.region = rc.region;
    card.suit = rc.suit;
    deck.cards.push(card);
    state.current = deck.id;
    flipNext = true;
  }
  // the real portrait goes exactly where the printed card has it
  Object.assign(card, { photo: cutUrl(rc), look: 'natural', blend: 0 }, realFit(rc));
  undoPhoto = null;
  if (card === cur) changed();
  else persist(deck);
  dlg.close();
  toast(`${rc.name}'s portrait is on the card.`);
  go(`#/card/${card.id}`);
};


/* top bar */
$<HTMLSelectElement>('deckSel').addEventListener('change', (e) => {
  const v = (e.target as HTMLSelectElement).value;
  if (v === '__new') {
    const d = newDeck(`Deck ${state.decks.length + 1}`);
    state.decks.push(d);
    persist(d);
    return newCard(d);
  }
  const d = deckById(v)!;
  state.current = d.id;
  const c = d.cards[0];
  if (c) go(`#/card/${c.id}`);
  else newCard(d);
});
$('bDup').onclick = () => {
  const d = { ...structuredClone(cur), id: uid(), name: `${cur.name} (copy)` };
  curDeck.cards.splice(curDeck.cards.indexOf(cur) + 1, 0, d);
  persist(curDeck);
  flipNext = true;
  go(`#/card/${d.id}`);
  toast('Card duplicated.');
};
$('bDel').onclick = () => {
  const b = $<HTMLButtonElement>('bDel');
  if (!armed(b, 'Click again')) return;
  const i = curDeck.cards.indexOf(cur);
  curDeck.cards.splice(i, 1);
  persist(curDeck);
  toast(`Deleted “${cur.name}”.`);
  const next = curDeck.cards[Math.max(0, i - 1)];
  go(next ? `#/card/${next.id}` : `#/deck/${curDeck.id}`);
};
$('bPng').onclick = async () => {
  await ready;
  const c = await cardCanvas(cur, true);
  c.toBlob((b) => b && saveFile(`${slug(cur.name)}.png`, b), 'image/png');
};

/* gentle 3D tilt of the preview under the pointer */
const tilt = $('tilt');
if (!reduced && matchMedia('(hover: hover)').matches) {
  tilt.addEventListener('pointermove', (e) => {
    if (picDrag) return;
    const r = tilt.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
    tilt.style.setProperty('--rx', `${(-y * 7).toFixed(2)}deg`);
    tilt.style.setProperty('--ry', `${(x * 9).toFixed(2)}deg`);
    tilt.style.setProperty('--gx', `${((x + 0.5) * 100).toFixed(1)}%`);
    tilt.style.setProperty('--gy', `${((y + 0.5) * 100).toFixed(1)}%`);
  });
  tilt.addEventListener('pointerleave', () => {
    tilt.style.setProperty('--rx', '0deg');
    tilt.style.setProperty('--ry', '0deg');
  });
}

/* ---------- start ---------- */
// Repair anything odd in saved data once, then show the page asked for.
state.decks.forEach((d) => (d.cards = d.cards.map(fix)));
route();
