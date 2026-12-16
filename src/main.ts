/* UI: the form, the live preview, the deck strip, and exports. */
import './style.css';
import { A, forgetImg, getImg, loadFonts, loadMeta } from './assets';
import { cardCanvas, draw } from './draw';
import { buildPdf, type Paper } from './pdf';
import {
  ACTION_ORDER, ACTS, COUNTED, FACT, IMP, MAX_IMPACTS, REGIONS, SUITS, W,
  actionCount, actionSprite, blank, fix, isCounted, isFav, maxActions, norm, samples, uid,
  type Action, type Card, type Impact,
} from './model';

const KEY = 'pp-family-deck-v1';
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const $in = (id: string) => $<HTMLInputElement>(id);

let deck: Card[];
try {
  deck = JSON.parse(localStorage.getItem(KEY) || 'null');
} catch {
  deck = [];
}
if (!Array.isArray(deck) || !deck.length) deck = samples();
deck = deck.map(fix);
let cur = deck[0];

let toastT: number | undefined;
const toast = (t: string) => {
  const e = $('toast');
  e.textContent = t;
  e.classList.add('show');
  clearTimeout(toastT);
  toastT = window.setTimeout(() => e.classList.remove('show'), 2800);
};

let saveT: number | undefined;
const persist = () => {
  clearTimeout(saveT);
  saveT = window.setTimeout(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(deck));
    } catch {
      toast('Browser storage is full: save the deck file to keep your work.');
    }
  }, 400);
};

/* ---------- form ---------- */
const esc = (s: string) => String(s).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m]!);
const opts = (el: HTMLElement, o: Record<string, string>, none?: string) => {
  el.innerHTML = (none ? `<option value="">${none}</option>` : '') + Object.entries(o).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
};
$('region').innerHTML = REGIONS.map((r) => `<option>${r}</option>`).join('');
opts($('suit'), SUITS);
opts($('patriot'), FACT, 'Not a patriot');
opts($('prize'), FACT, 'No prize');
$('rank').innerHTML = [1, 2, 3].map((n) => `<button type="button" data-r="${n}" aria-pressed="false" aria-label="${n} star${n > 1 ? 's' : ''}">${'★'.repeat(n)}</button>`).join('');
const impIcon = (t: Impact) => `${A}${isFav(t) ? `fav_${t.slice(4)}` : t}.png`;
const impLabel = (t: Impact) => (isFav(t) ? `Favored ${SUITS[t.slice(4) as keyof typeof SUITS].split(' ')[0]}` : IMP[t]);
const impList: Impact[] = [...(Object.keys(IMP) as Impact[]), ...(Object.keys(SUITS).map((s) => `fav-${s}`) as Impact[])];
$('addImpact').innerHTML = impList.map((t) => `<button type="button" data-i="${t}" aria-label="Add ${impLabel(t)}"><img src="${impIcon(t)}" alt="">${impLabel(t)}</button>`).join('');
function actBoxes() {
  $('actions').innerHTML = Object.entries(ACTS)
    .map(([k, v]) => {
      const a = k as Action, n = actionCount(cur, a);
      const count = isCounted(a)
        ? `<select class="count" data-count="${a}" aria-label="${v}: number of icons">${Array.from({ length: COUNTED[a] }, (_, i) => `<option value="${i + 1}"${i + 1 === n ? ' selected' : ''}>×${i + 1}</option>`).join('')}</select>`
        : '';
      return `<div class="act"><label class="chk"><input type="checkbox" value="${a}"><img src="${A}${actionSprite(a, n, cur.suit)}.png" alt="">${v}</label>${count}</div>`;
    })
    .join('');
  syncCounts();
}
/** Count pickers only apply to ticked actions. */
function syncCounts() {
  document.querySelectorAll<HTMLSelectElement>('#actions select[data-count]').forEach((s) => (s.disabled = !cur.actions.includes(s.dataset.count as Action)));
}
const actInputs = () => document.querySelectorAll<HTMLInputElement>('#actions input');

const fields = ['name', 'region', 'num', 'suit', 'patriot', 'prize', 'flavor', 'abT', 'abX', 'look', 'blend', 'zoom', 'px', 'py'] as const;
type Field = (typeof fields)[number];
const numeric: Field[] = ['blend', 'zoom', 'px', 'py'];
const isField = (k: string): k is Field => (fields as readonly string[]).includes(k);

function fill() {
  for (const k of fields) $in(k).value = String(cur[k] ?? '');
  document.querySelectorAll<HTMLButtonElement>('#rank button').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.r! === cur.rank)));
  actBoxes();
  actInputs().forEach((i) => (i.checked = cur.actions.includes(i.value as Action)));
  chips();
}
function chips() {
  $('impacts').innerHTML = cur.impacts.length
    ? cur.impacts.map((t, i) => `<span class="chip"><img src="${impIcon(t)}" alt="">${esc(impLabel(t))}<button type="button" data-rm="${i}" aria-label="Remove ${esc(impLabel(t))}">✕</button></span>`).join('')
    : '<span class="hint">No impact icons yet.</span>';
  document.querySelectorAll<HTMLButtonElement>('#addImpact button[data-i="tribe"]').forEach((b) => {
    b.disabled = cur.suit !== 'political';
    b.title = b.disabled ? 'Tribes only appear on political cards' : '';
  });
}

/* ---------- preview + deck strip ---------- */
const cv = $<HTMLCanvasElement>('cv');
let rT: number | undefined, busy = false, again = false;
async function render() {
  if (busy) {
    again = true;
    return;
  }
  busy = true;
  try {
    await draw(cv, cur, cv.width / W);
  } catch (e) {
    console.error(e);
  }
  busy = false;
  thumb(cur);
  if (again) {
    again = false;
    render();
  }
}
const changed = () => {
  persist();
  clearTimeout(rT);
  rT = window.setTimeout(render, 30);
};

function strip() {
  $('strip').innerHTML = deck
    .map((d) => `<div class="th${d === cur ? ' on' : ''}" data-id="${d.id}"><canvas width="248" height="346" tabindex="0" role="button" aria-label="Edit ${esc(d.name)}"></canvas><span></span><label><input type="checkbox" data-p="${d.id}" ${d.print ? 'checked' : ''}> print</label></div>`)
    .join('');
  deck.forEach(thumb);
}
function thumb(d: Card) {
  const el = document.querySelector(`.th[data-id="${d.id}"]`);
  if (!el) return;
  draw(el.querySelector('canvas')!, d, 248 / W, { hint: false });
  el.querySelector('span')!.textContent = d.name;
}
function select(d: Card) {
  cur = d;
  fill();
  strip();
  render();
}

/* ---------- rules on edit ---------- */
function limitActs(last?: string) {
  const max = maxActions(cur);
  if (cur.actions.length > max) {
    const keep = last && cur.actions.includes(last as Action) ? [last as Action] : [];
    cur.actions = [...keep, ...cur.actions.filter((a) => a !== last)].slice(0, max).sort((a, b) => ACTION_ORDER.indexOf(a) - ACTION_ORDER.indexOf(b));
    actInputs().forEach((i) => (i.checked = cur.actions.includes(i.value as Action)));
    syncCounts();
    toast(max === 1 ? 'A card with a special ability has 1 card-based action.' : 'A card has at most 3 card-based actions.');
  }
}

$('f').addEventListener('input', (e) => {
  const t = e.target as HTMLInputElement;
  const k = t.id;
  if (isField(k)) {
    (cur as unknown as Record<string, unknown>)[k] = numeric.includes(k) ? +t.value : t.value;
    if (k === 'suit') {
      const n0 = cur.impacts.length;
      cur.impacts = norm(cur.impacts, cur.suit);
      if (cur.impacts.length < n0) toast('Tribes only appear on political cards, so it was removed.');
      chips();
      const keep = cur.actions;
      actBoxes();
      actInputs().forEach((i) => (i.checked = keep.includes(i.value as Action)));
    }
    changed();
  }
  if (t.dataset.count) {
    const a = t.dataset.count as Action;
    if (isCounted(a)) {
      const n = +t.value;
      if (n > 1) cur.actionCounts[a] = n;
      else delete cur.actionCounts[a];
      const img = t.closest('.act')?.querySelector('img');
      if (img) img.src = `${A}${actionSprite(a, n, cur.suit)}.png`;
    }
    changed();
    return;
  }
  if (t.closest('#actions')) {
    cur.actions = [...document.querySelectorAll<HTMLInputElement>('#actions input:checked')].map((i) => i.value as Action).sort((a, b) => ACTION_ORDER.indexOf(a) - ACTION_ORDER.indexOf(b));
    limitActs(t.value);
    syncCounts();
    changed();
  }
  if (k === 'abT' || k === 'abX') limitActs();
});
$('rank').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button');
  if (!b) return;
  cur.rank = +b.dataset.r!;
  document.querySelectorAll('#rank button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  changed();
});
$('addImpact').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button');
  if (!b || b.disabled) return;
  const t = b.dataset.i as Impact;
  let next = [...cur.impacts, t];
  if (isFav(t)) next = [...cur.impacts.filter((x) => !isFav(x)), t];
  if (next.length > MAX_IMPACTS) return toast('A card has at most 4 impact icons.');
  cur.impacts = norm(next, cur.suit);
  chips();
  changed();
});
$('impacts').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button');
  if (!b) return;
  cur.impacts.splice(+b.dataset.rm!, 1);
  chips();
  changed();
});

/* ---------- portrait ---------- */
$in('photo').addEventListener('change', async (e) => {
  const input = e.target as HTMLInputElement;
  const f = input.files?.[0];
  input.value = '';
  if (!f) return;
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
  const png = /png|webp|gif/.test(f.type);
  cur.photo = c.toDataURL(png ? 'image/png' : 'image/jpeg', 0.9);
  cur.zoom = 100;
  cur.px = 0;
  cur.py = 0;
  fill();
  changed();
});
$('noPhoto').onclick = () => {
  cur.photo = '';
  changed();
};

/* ---------- deck ---------- */
const byId = (id: string) => deck.find((x) => x.id === id)!;
$('strip').addEventListener('click', (e) => {
  const t = e.target as HTMLInputElement;
  if (t.dataset.p) {
    byId(t.dataset.p).print = t.checked;
    persist();
    return;
  }
  const th = t.closest<HTMLElement>('.th');
  if (th && t.tagName === 'CANVAS') select(byId(th.dataset.id!));
});
$('strip').addEventListener('keydown', (e) => {
  const t = e.target as HTMLElement;
  if ((e.key === 'Enter' || e.key === ' ') && t.tagName === 'CANVAS') {
    e.preventDefault();
    select(byId(t.closest<HTMLElement>('.th')!.dataset.id!));
  }
});
$('bNew').onclick = () => {
  const d = blank();
  d.num = String(deck.length + 1);
  deck.push(d);
  persist();
  select(d);
};
$('bDup').onclick = () => {
  const d = { ...structuredClone(cur), id: uid(), name: `${cur.name} (copy)` };
  deck.splice(deck.indexOf(cur) + 1, 0, d);
  persist();
  select(d);
};
let delArm = 0;
$('bDel').onclick = () => {
  if (Date.now() - delArm > 3000) {
    delArm = Date.now();
    $('bDel').textContent = 'Click again to delete';
    setTimeout(() => ($('bDel').textContent = 'Delete this card'), 3000);
    return;
  }
  delArm = 0;
  $('bDel').textContent = 'Delete this card';
  const i = deck.indexOf(cur);
  deck.splice(i, 1);
  if (!deck.length) deck.push(blank());
  persist();
  select(deck[Math.max(0, i - 1)]);
};

/* ---------- exports ---------- */
function saveFile(name: string, data: Blob | string) {
  const blob = data instanceof Blob ? data : new Blob([data]);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
const slug = (s: string) => (s || 'card').normalize('NFD').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'card';

$('bPng').onclick = async () => {
  const c = await cardCanvas(cur, true);
  c.toBlob((b) => b && saveFile(`${slug(cur.name)}.png`, b), 'image/png');
};

$('bPdf').onclick = async () => {
  const list = deck.filter((d) => d.print);
  if (!list.length) return toast('Tick “print” on at least one card.');
  const btn = $<HTMLButtonElement>('bPdf');
  btn.disabled = true;
  toast('Building the print sheet…');
  try {
    const blob = await buildPdf(list, $<HTMLSelectElement>('paper').value as Paper, $in('backs').checked);
    saveFile('pax-pamir-cards.pdf', blob);
  } catch (e) {
    console.error(e);
    toast('The PDF could not be built. Check your internet connection.');
  }
  btn.disabled = false;
};

$('bExp').onclick = () => saveFile('pax-pamir-deck.json', JSON.stringify(deck));
$in('imp').addEventListener('change', async (e) => {
  const input = e.target as HTMLInputElement;
  const f = input.files?.[0];
  input.value = '';
  if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (!Array.isArray(d) || !d.length) throw new Error('not a deck');
    deck = d.map(fix);
    persist();
    select(deck[0]);
    toast(`Deck loaded: ${deck.length} cards.`);
  } catch {
    toast('That file is not a deck file.');
  }
});

/* ---------- start ---------- */
fill();
strip();
loadMeta()
  .catch(() => toast('Card art could not load.'))
  .then(loadFonts)
  .then(() => {
    render();
    deck.forEach(thumb);
  });
