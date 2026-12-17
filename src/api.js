const API_URL = (import.meta.env.VITE_API_URL || '').trim();
const CACHE_KEY = 'jz:games:v1';

export const isDemo = !API_URL;

/** Jogos salvos da última visita (mostrados na hora, enquanto a planilha recarrega). */
export function getCachedGames() {
  try {
    const data = JSON.parse(localStorage.getItem(CACHE_KEY));
    return Array.isArray(data?.games) ? data.games : null;
  } catch {
    return null;
  }
}

function setCachedGames(games) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), games }));
  } catch {
    /* cota cheia ou navegação privada: segue sem cache */
  }
}

export async function fetchGames() {
  const url = isDemo ? '/demo.json' : API_URL;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Erro ${res.status} ao carregar os jogos.`);
  const data = await res.json();
  if (data.error) throw new Error(data.error);
  const games = data.games.map(normalizeGame);
  if (!isDemo) setCachedGames(games);
  return games;
}

/**
 * POST para o Apps Script. O Content-Type text/plain evita o "preflight" de CORS,
 * que o Apps Script não suporta.
 */
async function post(action, payload) {
  if (isDemo) throw new Error('Modo demo: configure VITE_API_URL para cadastrar jogos.');
  const res = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action, ...payload }),
  });
  if (!res.ok) throw new Error(`Erro ${res.status} na comunicação com a planilha.`);
  const data = await res.json();
  if (data.error) throw new Error(data.error);
  return data;
}

export async function searchIgdb(query, platform, password) {
  const { results } = await post('search', { query, platform, password });
  return results;
}

export async function addGame(game, password) {
  const { game: saved, warning } = await post('add', { game, password });
  const normalized = normalizeGame(saved);
  const cached = getCachedGames();
  if (cached) setCachedGames([...cached, normalized]);
  return { game: normalized, warning };
}

function normalizeGame(g) {
  return {
    id: g.id,
    name: g.name,
    platform: g.platform || '',
    hours: g.hours ?? null,
    finishedAt: g.finishedAt || null,
    igdbId: g.igdbId ?? null,
    cover: g.cover || null,
    genres: g.genres || [],
    year: g.year ?? null,
    developer: g.developer || null,
    summary: g.summary || null,
    rating: g.rating ?? null,
    url: g.url || null,
  };
}
