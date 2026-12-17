import './style.css';
import { isDemo, getCachedGames, fetchGames, searchIgdb, addGame } from './api.js';

// ───────────────────────────── Estado ─────────────────────────────

const state = {
  games: [],
  loaded: false,
  error: null,
  q: '',
  platform: '',
  genre: '',
  sort: 'recent',
};

const $ = (sel, root = document) => root.querySelector(sel);

const GENRES_PT = {
  'Adventure': 'Aventura',
  'Arcade': 'Arcade',
  'Card & Board Game': 'Cartas e tabuleiro',
  'Fighting': 'Luta',
  "Hack and slash/Beat 'em up": 'Hack and slash',
  'Indie': 'Indie',
  'MOBA': 'MOBA',
  'Music': 'Música',
  'Pinball': 'Pinball',
  'Platform': 'Plataforma',
  'Point-and-click': 'Point-and-click',
  'Puzzle': 'Quebra-cabeça',
  'Quiz/Trivia': 'Quiz',
  'Racing': 'Corrida',
  'Real Time Strategy (RTS)': 'Estratégia em tempo real',
  'Role-playing (RPG)': 'RPG',
  'Shooter': 'Tiro',
  'Simulator': 'Simulação',
  'Sport': 'Esporte',
  'Strategy': 'Estratégia',
  'Tactical': 'Tático',
  'Turn-based strategy (TBS)': 'Estratégia por turnos',
  'Visual Novel': 'Visual novel',
};
const genrePt = (g) => GENRES_PT[g] || g;

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const fmtNum = (n, digits = 1) => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: digits });
const fmtHours = (h) => `${fmtNum(h)}h`;
const fmtDate = (iso) => {
  const d = new Date(`${iso}T12:00:00`);
  return isNaN(d) ? iso : d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
};
const coverAt = (url, size) => (url ? url.replace('/t_cover_big/', `/t_${size}/`) : null);
const initials = (name) =>
  name.split(/\s+/).filter((w) => /^[\p{L}\p{N}]/u.test(w)).slice(0, 2).map((w) => w[0].toUpperCase()).join('');

/** Cor estável por nome, para capas que faltam. */
function hueOf(text) {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.codePointAt(0)) % 360;
  return h;
}

// ───────────────────────────── Carregamento ─────────────────────────────

async function load() {
  const cached = getCachedGames();
  if (cached) {
    state.games = cached;
    state.loaded = true;
  }
  render();

  try {
    state.games = await fetchGames();
    state.loaded = true;
    state.error = null;
  } catch (err) {
    state.error = err.message;
    if (cached) toast('Mostrando dados salvos: não foi possível atualizar a planilha.');
    else state.loaded = false;
  }
  render();
}

// ───────────────────────────── Filtros ─────────────────────────────

function normalize(s) {
  return String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function filteredGames() {
  const q = normalize(state.q.trim());
  const list = state.games.filter(
    (g) =>
      (!state.platform || g.platform === state.platform) &&
      (!state.genre || g.genres.includes(state.genre)) &&
      (!q || normalize(`${g.name} ${g.developer || ''}`).includes(q)),
  );

  const nullsLast = (a, b, f) => (a == null) - (b == null) || (b ?? 0) - (a ?? 0) || f;
  const sorters = {
    recent: (a, b) => b.id - a.id,
    oldest: (a, b) => a.id - b.id,
    name: (a, b) => a.name.localeCompare(b.name, 'pt-BR'),
    year: (a, b) => nullsLast(a.year, b.year, 0),
    hours: (a, b) => nullsLast(a.hours, b.hours, 0),
    rating: (a, b) => nullsLast(a.rating, b.rating, 0),
  };
  return list.sort(sorters[state.sort] || sorters.recent);
}

function countBy(items) {
  const map = new Map();
  for (const it of items) map.set(it, (map.get(it) || 0) + 1);
  return [...map.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]), 'pt-BR'));
}

// ───────────────────────────── Render: coleção ─────────────────────────────

function render() {
  const view = location.hash.startsWith('#/estatisticas') ? 'stats' : 'collection';
  document.querySelectorAll('.tabs a').forEach((a) => a.a.dataset.view === view ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  $('#view-collection').hidden = view !== 'collection';
  $('#view-stats').hidden = view !== 'stats';
  $('#demo-banner').hidden = !isDemo;

  if (view === 'collection') renderCollection();
  else renderStats();
}

function renderCollection() {
  const grid = $('#grid');

  if (!state.loaded) {
    $('#result-count').textContent = '';
    $('#platform-chips').innerHTML = Array.from({ length: 6 }, () => '<span class="chip skeleton"></span>').join('');
    grid.innerHTML = state.error
      ? errorBox(state.error)
      : Array.from({ length: 18 }, skeletonCard).join('');
    return;
  }

  renderFilters();
  const list = filteredGames();
  const total = state.games.length;
  $('#result-count').textContent =
    list.length === total ? `${total} jogos zerados` : `${list.length} de ${total} jogos`;

  grid.innerHTML = list.length
    ? list.map(card).join('')
    : `<div class="empty"><p>Nenhum jogo encontrado.</p><button class="btn btn-ghost" data-clear>Limpar filtros</button></div>`;

  hydrateImages(grid);
}

function renderFilters() {
  const platforms = countBy(state.games.map((g) => g.platform).filter(Boolean));
  const chip = (value, label, n) =>
    `<button class="chip" type="button" data-platform="${esc(value)}" aria-pressed="${state.platform === value}">
      ${esc(label)} <span class="chip-n">${n}</span></button>`;
  $('#platform-chips').innerHTML =
    chip('', 'Todas', state.games.length) + platforms.map(([p, n]) => chip(p, p, n)).join('');

  const genres = countBy(state.games.flatMap((g) => g.genres));
  const select = $('#genre-filter');
  select.innerHTML =
    '<option value="">Todos os gêneros</option>' +
    genres.map(([g, n]) => `<option value="${esc(g)}">${esc(genrePt(g))} (${n})</option>`).join('');
  select.value = state.genre;
  select.disabled = !genres.length;

  $('#platform-list').innerHTML = platforms.map(([p]) => `<option value="${esc(p)}">`).join('');
}

function skeletonCard() {
  return `<div class="card" aria-hidden="true">
    <div class="cover skeleton"></div>
    <div class="card-body"><span class="line skeleton"></span><span class="line short skeleton"></span></div>
  </div>`;
}

function coverHtml(g, size = 'cover_big', lazy = true) {
  if (!g.cover) {
    const h = hueOf(g.name);
    return `<div class="cover cover-fallback" style="--h:${h}">
      <span class="cover-initials">${esc(initials(g.name))}</span>
      <span class="cover-name">${esc(g.name)}</span></div>`;
  }
  return `<div class="cover skeleton" data-name="${esc(g.name)}">
    <img src="${esc(coverAt(g.cover, size))}" alt="" ${lazy ? 'loading="lazy"' : ''} decoding="async" />
  </div>`;
}

function card(g) {
  const meta = [g.platform, g.year].filter(Boolean).map(esc).join(' · ');
  return `<button class="card" type="button" data-id="${g.id}" aria-label="${esc(g.name)}, ${esc(g.platform)}">
    ${coverHtml(g)}
    ${g.hours != null ? `<span class="badge-hours">${fmtHours(g.hours)}</span>` : ''}
    <div class="card-body">
      <span class="card-title">${esc(g.name)}</span>
      <span class="card-meta">${meta}</span>
    </div>
  </button>`;
}

/** Tira o shimmer quando a imagem carrega; se falhar, troca pela capa gerada. */
function hydrateImages(root) {
  root.querySelectorAll('.cover.skeleton img').forEach((img) => {
    const done = () => img.parentElement.classList.remove('skeleton');
    if (img.complete && img.naturalWidth) return done();
    img.addEventListener('load', done, { once: true });
    img.addEventListener(
      'error',
      () => {
        const box = img.parentElement;
        box.outerHTML = coverHtml({ name: box.dataset.name || '?', cover: null });
      },
      { once: true },
    );
  });
}

function errorBox(msg) {
  return `<div class="empty"><p>Não foi possível carregar os jogos.</p><p class="hint">${esc(msg)}</p>
    <button class="btn btn-ghost" data-retry>Tentar de novo</button></div>`;
}

// ───────────────────────────── Render: estatísticas ─────────────────────────────

function renderStats() {
  const root = $('#view-stats');

  if (!state.loaded) {
    root.innerHTML = state.error
      ? errorBox(state.error)
      : `<div class="tiles">${'<div class="tile skeleton tile-sk"></div>'.repeat(4)}</div>
         <div class="panels">${'<div class="panel skeleton panel-sk"></div>'.repeat(2)}</div>`;
    return;
  }

  const games = state.games;
  const withHours = games.filter((g) => g.hours != null);
  const totalHours = withHours.reduce((s, g) => s + g.hours, 0);
  const platforms = countBy(games.map((g) => g.platform).filter(Boolean));
  const genres = countBy(games.flatMap((g) => g.genres));
  const decades = countBy(games.filter((g) => g.year).map((g) => `${Math.floor(g.year / 10) * 10}s`)).sort((a, b) =>
    a[0].localeCompare(b[0]),
  );
  const byYearFinished = countBy(games.filter((g) => g.finishedAt).map((g) => g.finishedAt.slice(0, 4))).sort((a, b) =>
    a[0].localeCompare(b[0]),
  );
  const longest = [...withHours].sort((a, b) => b.hours - a.hours).slice(0, 5);
  const rated = games.filter((g) => g.rating != null);
  const avgRating = rated.length ? rated.reduce((s, g) => s + g.rating, 0) / rated.length : null;

  const tile = (label, value, sub = '') =>
    `<div class="tile"><span class="tile-label">${label}</span><span class="tile-value">${value}</span>
     ${sub ? `<span class="tile-sub">${sub}</span>` : ''}</div>`;

  root.innerHTML = `
    <div class="tiles">
      ${tile('Jogos zerados', games.length)}
      ${tile('Plataformas', platforms.length, platforms[0] ? `mais usada: ${esc(platforms[0][0])}` : '')}
      ${tile(
        'Horas registradas',
        withHours.length ? fmtNum(totalHours) : '—',
        withHours.length ? `em ${withHours.length} jogo(s) · média ${fmtHours(totalHours / withHours.length)}` : 'preencha as horas ao cadastrar',
      )}
      ${tile(
        'Gênero favorito',
        genres[0] ? esc(genrePt(genres[0][0])) : '—',
        avgRating != null ? `nota média IGDB: ${fmtNum(avgRating, 0)}` : '',
      )}
    </div>
    <div class="panels">
      ${barPanel('Por plataforma', platforms, { filter: 'platform' })}
      ${genres.length ? barPanel('Por gênero', genres.slice(0, 10), { filter: 'genre', label: genrePt }) : ''}
      ${decades.length ? barPanel('Por década de lançamento', decades) : ''}
      ${byYearFinished.length ? barPanel('Zerados por ano', byYearFinished) : ''}
      ${
        longest.length
          ? `<section class="panel"><h3>Mais horas jogadas</h3><ol class="ranking">
          ${longest
            .map((g) => `<li><button type="button" data-id="${g.id}">${esc(g.name)}</button><span>${fmtHours(g.hours)}</span></li>`)
            .join('')}</ol></section>`
          : ''
      }
    </div>`;
}

/** Barras horizontais de uma série só: rótulo, barra e valor escrito (sem depender de cor). */
function barPanel(title, rows, { filter, label = (x) => x } = {}) {
  const max = Math.max(...rows.map((r) => r[1]), 1);
  const total = rows.reduce((s, r) => s + r[1], 0);
  return `<section class="panel"><h3>${title}</h3><ul class="bars">
    ${rows
      .map(([key, n]) => {
        const pct = Math.round((n / total) * 100);
        const inner = `<span class="bar-label">${esc(label(key))}</span>
          <span class="bar-track"><span class="bar-fill" style="width:${(n / max) * 100}%"></span></span>
          <span class="bar-value">${n}</span>`;
        return `<li title="${esc(label(key))}: ${n} jogo(s) · ${pct}%">${
          filter
            ? `<button type="button" class="bar-row" data-filter="${filter}" data-value="${esc(key)}">${inner}</button>`
            : `<div class="bar-row">${inner}</div>`
        }</li>`;
      })
      .join('')}</ul></section>`;
}

// ───────────────────────────── Detalhes ─────────────────────────────

function openDetails(id) {
  const g = state.games.find((x) => String(x.id) === String(id));
  if (!g) return;
  const dlg = $('#details');
  const fact = (label, value) => (value ? `<div><dt>${label}</dt><dd>${value}</dd></div>` : '');
  const igdbUrl = /^https:\/\/www\.igdb\.com\//.test(g.url || '') ? g.url : null;

  dlg.innerHTML = `
    <button class="icon-btn close-float" type="button" data-close aria-label="Fechar">✕</button>
    <div class="details">
      <div class="details-cover">${coverHtml(g, 'cover_big_2x', false)}</div>
      <div class="details-info">
        <p class="eyebrow">${esc(g.platform)}</p>
        <h2>${esc(g.name)}</h2>
        ${g.genres.length ? `<div class="tags">${g.genres.map((x) => `<span class="tag">${esc(genrePt(x))}</span>`).join('')}</div>` : ''}
        <dl class="facts">
          ${fact('Lançamento', g.year)}
          ${fact('Desenvolvedora', esc(g.developer))}
          ${fact('Horas jogadas', g.hours != null ? fmtHours(g.hours) : '')}
          ${fact('Zerado em', g.finishedAt ? esc(fmtDate(g.finishedAt)) : '')}
          ${fact('Nota IGDB', g.rating != null ? `${g.rating}/100` : '')}
        </dl>
        ${g.summary ? `<p class="summary">${esc(g.summary)}</p>` : '<p class="hint">Sem descrição. Confira o IGDB ID na planilha.</p>'}
        ${igdbUrl ? `<a class="link" href="${esc(igdbUrl)}" target="_blank" rel="noopener">Ver no IGDB ↗</a>` : ''}
      </div>
    </div>`;
  hydrateImages(dlg);
  dlg.showModal();
}

// ───────────────────────────── Cadastro ─────────────────────────────

const PASS_KEY = 'jz:pass';
let candidates = [];
let chosenId = null; // null = automático; 0 = salvar sem dados do IGDB

function openAdd() {
  const form = $('#add-form');
  form.reset();
  form.password.value = sessionStorage.getItem(PASS_KEY) || '';
  if (state.platform) form.platform.value = state.platform;
  candidates = [];
  chosenId = null;
  $('#candidates').innerHTML =
    '<p class="hint">Busque para escolher a capa certa. Se pular, o melhor resultado é escolhido automaticamente.</p>';
  setAddError('');
  $('#add-dialog').showModal();
  form.name.focus();
}

function setAddError(msg) {
  $('#add-error').textContent = msg;
}

function setBusy(btn, busy, text) {
  btn.disabled = busy;
  if (busy) {
    btn.dataset.label = btn.textContent;
    btn.innerHTML = `<span class="spinner" aria-hidden="true"></span> ${text}`;
  } else if (btn.dataset.label) {
    btn.textContent = btn.dataset.label;
  }
}

async function doSearch() {
  const form = $('#add-form');
  const btn = $('#search-igdb');
  setAddError('');
  if (!form.name.value.trim()) return setAddError('Digite o nome do jogo primeiro.');
  if (!form.password.value) return setAddError('Digite a senha para buscar.');

  setBusy(btn, true, 'Buscando…');
  $('#candidates').innerHTML = `<div class="cand-grid">${'<div class="cand"><div class="cover skeleton"></div></div>'.repeat(4)}</div>`;
  try {
    candidates = await searchIgdb(form.name.value.trim(), form.platform.value.trim(), form.password.value);
    sessionStorage.setItem(PASS_KEY, form.password.value);
    chosenId = candidates[0]?.igdbId ?? 0;
    renderCandidates();
  } catch (err) {
    setAddError(err.message);
    $('#candidates').innerHTML = '';
  } finally {
    setBusy(btn, false);
  }
}

function renderCandidates() {
  const box = $('#candidates');
  if (!candidates.length) {
    box.innerHTML = '<p class="hint">Nada encontrado no IGDB. O jogo será salvo sem capa (dá pra corrigir depois pelo IGDB ID).</p>';
    return;
  }
  box.innerHTML = `<div class="cand-grid" role="radiogroup" aria-label="Resultados do IGDB">
    ${candidates
      .map(
        (c) => `<button type="button" class="cand" role="radio" aria-checked="${chosenId === c.igdbId}" data-igdb="${c.igdbId}">
        ${coverHtml({ ...c, cover: c.cover }, 'cover_big')}
        <span class="cand-name">${esc(c.name)}</span>
        <span class="cand-meta">${[c.year, c.developer].filter(Boolean).map(esc).join(' · ')}</span>
      </button>`,
      )
      .join('')}
    <button type="button" class="cand cand-none" role="radio" aria-checked="${chosenId === 0}" data-igdb="0">
      <div class="cover cover-none">Nenhum destes</div>
      <span class="cand-name">Salvar sem dados</span>
    </button>
  </div>`;
  hydrateImages(box);
}

async function doSave(e) {
  e.preventDefault();
  const form = $('#add-form');
  const btn = $('#save-btn');
  setAddError('');

  const name = form.name.value.trim();
  const platform = form.platform.value.trim();
  if (!name || !platform) return setAddError('Preencha nome e plataforma.');
  if (!form.password.value) return setAddError('Digite a senha.');
  if (form.hours.value && !(Number(form.hours.value) >= 0)) return setAddError('Horas inválidas.');

  const game = {
    name,
    platform,
    hours: form.hours.value ? Number(form.hours.value) : null,
    finishedAt: form.finishedAt.value || null,
  };
  if (chosenId) game.igdbId = chosenId;
  if (chosenId === 0) game.skipIgdb = true;

  setBusy(btn, true, 'Salvando…');
  try {
    const { game: saved, warning } = await addGame(game, form.password.value);
    sessionStorage.setItem(PASS_KEY, form.password.value);
    state.games = [...state.games, saved];
    $('#add-dialog').close();
    state.q = '';
    $('#search').value = '';
    render();
    warning ? toast(warning, 8000) : toast(`“${saved.name}” adicionado!`);
  } catch (err) {
    setAddError(err.message);
  } finally {
    setBusy(btn, false);
  }
}

let toastTimer;
function toast(msg, ms = 3000) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

// ───────────────────────────── Eventos ─────────────────────────────

let searchTimer;
$('#search').addEventListener('input', (e) => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    state.q = e.target.value;
    renderCollection();
  }, 120);
});
$('#genre-filter').addEventListener('change', (e) => {
  state.genre = e.target.value;
  renderCollection();
});
$('#sort').addEventListener('change', (e) => {
  state.sort = e.target.value;
  renderCollection();
});

document.addEventListener('click', (e) => {
  const t = e.target;

  const chipEl = t.closest('[data-platform]');
  if (chipEl) {
    state.platform = chipEl.dataset.platform;
    return renderCollection();
  }

  const bar = t.closest('[data-filter]');
  if (bar) {
    state[bar.dataset.filter] = bar.dataset.value;
    location.hash = '#/';
    return;
  }

  const cand = t.closest('[data-igdb]');
  if (cand) {
    chosenId = Number(cand.dataset.igdb);
    return renderCandidates();
  }

  const cardEl = t.closest('[data-id]');
  if (cardEl) return openDetails(cardEl.dataset.id);

  if (t.closest('[data-close]')) return t.closest('dialog').close();
  if (t.closest('[data-retry]')) return load();
  if (t.closest('[data-clear]')) {
    Object.assign(state, { q: '', platform: '', genre: '' });
    $('#search').value = '';
    return renderCollection();
  }

  // clique no fundo escuro fecha o modal
  if (t instanceof HTMLDialogElement) t.close();
});

$('#add-btn').addEventListener('click', openAdd);
$('#search-igdb').addEventListener('click', doSearch);
$('#add-form').addEventListener('submit', doSave);
// mudou o nome depois de buscar: a escolha anterior deixa de valer
$('#add-form').name.addEventListener('input', () => {
  if (!candidates.length && chosenId === null) return;
  candidates = [];
  chosenId = null;
  $('#candidates').innerHTML = '<p class="hint">Nome alterado: busque de novo para escolher a capa.</p>';
});
$('#add-form').name.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    doSearch();
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === '/' && !e.target.closest('input, textarea, select') && !document.querySelector('dialog[open]')) {
    e.preventDefault();
    if (location.hash.startsWith('#/estatisticas')) location.hash = '#/';
    $('#search').focus();
  }
});

window.addEventListener('hashchange', () => {
  render();
  window.scrollTo({ top: 0 });
});

load();
