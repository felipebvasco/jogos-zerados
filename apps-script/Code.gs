/**
 * Jogos Zerados — API em Google Apps Script
 *
 * - doGet  → devolve todos os jogos da planilha em JSON (leitura pública)
 * - doPost → ações protegidas por senha: "search" (buscar no IGDB) e "add" (cadastrar jogo)
 * - Menu "🎮 Jogos" na planilha → preencher capa/gênero/ano dos jogos que ainda não têm
 *
 * Propriedades do script (Configurações do projeto → Propriedades do script):
 *   TWITCH_CLIENT_ID      → Client ID do app criado em dev.twitch.tv
 *   TWITCH_CLIENT_SECRET  → Client Secret do mesmo app
 *   ADMIN_PASSWORD        → senha pedida pelo site para cadastrar jogos
 *   SHEET_NAME (opcional) → nome da aba; padrão: a primeira aba
 */

const COLS = {
  num: '#',
  name: 'Jogo',
  platform: 'Plataforma',
  hours: 'Horas',
  finishedAt: 'Zerado em',
  igdbId: 'IGDB ID',
  cover: 'Capa',
  genres: 'Gêneros',
  year: 'Ano',
  developer: 'Desenvolvedora',
  summary: 'Resumo',
  rating: 'Nota IGDB',
  url: 'Link IGDB',
  status: 'Status',
};

const STATUS_OK = 'OK';
const STATUS_NOT_FOUND = 'Não encontrado';
const STATUS_SKIPPED = 'Sem IGDB'; // cadastrado com "salvar sem dados": não é reprocessado

/** Plataformas da planilha → IDs de plataforma do IGDB (melhora a precisão da busca). */
const PLATFORM_IDS = {
  'snes': 19, 'super nintendo': 19,
  'nes': 18,
  'n64': 4, 'nintendo 64': 4,
  'gamecube': 21,
  'wii': 5, 'wii u': 41,
  'gba': 24, 'game boy advance': 24,
  'gbc': 22, 'game boy color': 22, 'game boy': 33,
  'nds': 20, 'ds': 20, 'nintendo ds': 20,
  '3ds': 37, 'nintendo 3ds': 37,
  'switch': 130, 'nintendo switch': 130, 'switch 2': 508, 'nintendo switch 2': 508,
  'playstation': 7, 'ps1': 7, 'playstation 2': 8, 'ps2': 8, 'playstation 3': 9, 'ps3': 9,
  'playstation 4': 48, 'ps4': 48, 'playstation 5': 167, 'ps5': 167,
  'psp': 38, 'ps vita': 46,
  'xbox': 11, 'xbox 360': 12, 'xbox one': 49,
  'xbox series s': 169, 'xbox series x': 169, 'xbox series x|s': 169,
  'pc': 6, 'windows': 6,
  'android': 34, 'ios': 39, 'mobile': 34,
};

const GAME_FIELDS = [
  'name', 'slug', 'cover.image_id', 'genres.name', 'first_release_date',
  'involved_companies.company.name', 'involved_companies.developer',
  'summary', 'total_rating', 'platforms', 'url',
].join(',');

// ───────────────────────────── Web App ─────────────────────────────

function doGet() {
  try {
    return json_({ games: readGames_() });
  } catch (err) {
    return json_({ error: String(err.message || err) });
  }
}

function doPost(e) {
  try {
    const body = JSON.parse((e.postData && e.postData.contents) || '{}');
    checkPassword_(body.password);

    if (body.action === 'login') return json_({ ok: true });
    if (body.action === 'search') return json_({ results: searchIgdb_(body.query, body.platform, 8) });
    if (body.action === 'add') return json_(addGame_(body.game || {}));

    throw new Error('Ação desconhecida.');
  } catch (err) {
    return json_({ error: String(err.message || err) });
  }
}

function json_(data) {
  return ContentService.createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Lê uma Propriedade do script ignorando espaços, quebras de linha, caracteres
 * invisíveis (ex.: espaço sem quebra, zero-width, LRM/RLM) e aspas em volta (retas ou “tipográficas”) — erros comuns
 * ao copiar e colar valores de páginas da web.
 * Com compact = true remove também espaços no meio (chaves da Twitch nunca têm espaço).
 */
function prop_(name, compact) {
  const raw = PropertiesService.getScriptProperties().getProperty(name);
  if (raw == null) return '';
  return String(raw)
    .replace(/[\u00AD\u200B-\u200F\u2060\uFEFF]/g, '')
    .replace(/^[\s\u00A0]+|[\s\u00A0]+$/g, '')
    .replace(/^\s*(?:"([\s\S]*)"|'([\s\S]*)'|“([\s\S]*)”|‘([\s\S]*)’)\s*$/, (m, a, b, c, d) => [a, b, c, d].find(x => x != null))
    .replace(compact ? /[\s\u00A0]+/g : /^\s+|\s+$/g, '');
}

function checkPassword_(password) {
  const expected = prop_('ADMIN_PASSWORD');
  if (!expected) throw new Error('ADMIN_PASSWORD não configurada no Apps Script.');
  if (!password || password !== expected) {
    Utilities.sleep(800); // atrasa tentativas de adivinhar a senha
    throw new Error('Senha incorreta.');
  }
}

// ───────────────────────────── Planilha ─────────────────────────────

function getSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const name = prop_('SHEET_NAME');
  if (!name) return ss.getSheets()[0];
  const sheet = ss.getSheetByName(name);
  if (!sheet) throw new Error('Aba "' + name + '" não encontrada. Confira a propriedade SHEET_NAME (ou apague-a para usar a primeira aba).');
  return sheet;
}

/** Mapa nome-da-coluna → índice (0-based). Cria colunas que faltarem no fim. */
function getColumnMap_(sheet) {
  const lastCol = Math.max(sheet.getLastColumn(), 1);
  const header = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
  const map = {};
  Object.keys(COLS).forEach(key => {
    let idx = header.indexOf(COLS[key]);
    if (idx === -1) {
      idx = header.length;
      header.push(COLS[key]);
      sheet.getRange(1, idx + 1).setValue(COLS[key]);
    }
    map[key] = idx;
  });
  return map;
}

function readGames_() {
  const sheet = getSheet_();
  const map = getColumnMap_(sheet);
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];

  const values = sheet.getRange(2, 1, lastRow - 1, sheet.getLastColumn()).getValues();
  const tz = Session.getScriptTimeZone();

  return values
    .map((row, i) => ({ row, i }))
    .filter(({ row }) => String(row[map.name]).trim())
    .map(({ row, i }) => rowToGame_(row, map, i + 1, tz));
}

function rowToGame_(row, map, fallbackId, tz) {
  const finished = row[map.finishedAt];
  const text = v => String(v || '').replace(/^'(?=[=+\-@])/, '').trim(); // tira o ' de proteção contra fórmula
  return {
    id: Number(row[map.num]) || fallbackId,
    name: text(row[map.name]),
    platform: text(row[map.platform]),
    hours: toNumber_(row[map.hours]),
    finishedAt: finished instanceof Date
      ? Utilities.formatDate(finished, tz, 'yyyy-MM-dd')
      : text(finished) || null,
    igdbId: toNumber_(row[map.igdbId]),
    cover: text(row[map.cover]) || null,
    genres: text(row[map.genres]).split(',').map(s => s.trim()).filter(Boolean),
    year: toNumber_(row[map.year]),
    developer: text(row[map.developer]) || null,
    summary: text(row[map.summary]) || null,
    rating: toNumber_(row[map.rating]),
    url: text(row[map.url]) || null,
  };
}

/** Texto que começa com = + - @ viraria fórmula na planilha: o ' na frente impede isso. */
function safeText_(v) {
  const s = String(v == null ? '' : v);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function toNumber_(v) {
  if (v === '' || v === null || v === undefined) return null;
  const n = Number(String(v).replace(',', '.'));
  return isFinite(n) ? n : null;
}

function addGame_(input) {
  const name = String(input.name || '').trim();
  const platform = String(input.platform || '').trim();
  if (!name) throw new Error('Informe o nome do jogo.');
  if (!platform) throw new Error('Informe a plataforma.');

  const hours = toNumber_(input.hours);
  if (hours !== null && (hours < 0 || hours > 10000)) throw new Error('Horas inválidas.');

  // Busca os dados no IGDB antes de travar a planilha (é a parte lenta)
  let info = null;
  let warning = null;
  if (!input.skipIgdb) {
    try {
      info = input.igdbId ? getIgdbById_(input.igdbId) : bestMatch_(name, platform);
    } catch (err) {
      console.warn('IGDB falhou: ' + err);
      warning = 'O IGDB não respondeu: o jogo foi salvo sem capa. ' +
        'Use "🎮 Jogos → Preencher dados faltantes" na planilha mais tarde.';
    }
  }

  let saved;
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sheet = getSheet_();
    const map = getColumnMap_(sheet);
    const width = sheet.getLastColumn();
    const lastRow = sheet.getLastRow();

    let nextNum = 1;
    if (lastRow >= 2) {
      const nums = sheet.getRange(2, map.num + 1, lastRow - 1, 1).getValues()
        .map(r => Number(r[0])).filter(n => isFinite(n));
      nextNum = nums.length ? Math.max.apply(null, nums) + 1 : lastRow;
    }

    const row = new Array(width).fill('');
    row[map.num] = nextNum;
    row[map.name] = safeText_(name);
    row[map.platform] = safeText_(platform);
    row[map.hours] = hours === null ? '' : hours;
    row[map.finishedAt] = /^\d{4}-\d{2}-\d{2}$/.test(String(input.finishedAt || '')) ? input.finishedAt : '';
    if (input.skipIgdb) row[map.status] = STATUS_SKIPPED;
    else if (!warning) writeInfo_(row, map, info);
    // com warning o Status fica vazio: "Preencher dados faltantes" tenta de novo depois

    sheet.appendRow(row);
    saved = rowToGame_(row, map, nextNum, Session.getScriptTimeZone());
  } finally {
    lock.releaseLock();
  }

  return { game: saved, warning: warning };
}

/** Escreve os dados do IGDB nas posições certas de uma linha (array). */
function writeInfo_(row, map, info) {
  if (!info) {
    row[map.status] = STATUS_NOT_FOUND;
    return;
  }
  row[map.igdbId] = info.igdbId;
  row[map.cover] = info.cover || '';
  row[map.genres] = safeText_(info.genres.join(', '));
  row[map.year] = info.year || '';
  row[map.developer] = safeText_(info.developer || '');
  row[map.summary] = safeText_(info.summary || '');
  row[map.rating] = info.rating || '';
  row[map.url] = info.url || '';
  row[map.status] = STATUS_OK;
}

// ───────────────────────────── IGDB ─────────────────────────────

function getToken_() {
  const cache = CacheService.getScriptCache();
  const cached = cache.get('igdb_token');
  if (cached) return cached;

  const id = prop_('TWITCH_CLIENT_ID', true);
  const secret = prop_('TWITCH_CLIENT_SECRET', true);
  if (!id || !secret) throw new Error('TWITCH_CLIENT_ID / TWITCH_CLIENT_SECRET não configurados nas Propriedades do script.');
  if (id === secret) throw new Error('TWITCH_CLIENT_ID e TWITCH_CLIENT_SECRET estão com o mesmo valor. O ID e o segredo são códigos diferentes: copie cada um de novo na Twitch.');

  const res = UrlFetchApp.fetch('https://id.twitch.tv/oauth2/token', {
    method: 'post',
    payload: { client_id: id, client_secret: secret, grant_type: 'client_credentials' },
    muteHttpExceptions: true,
  });
  if (res.getResponseCode() !== 200) throw new Error(twitchAuthError_(res.getResponseCode(), res.getContentText()));

  const data = JSON.parse(res.getContentText());
  // CacheService guarda no máximo 6h; o token dura bem mais que isso
  cache.put('igdb_token', data.access_token, Math.min(data.expires_in - 60, 21600));
  return data.access_token;
}

/** Traduz os erros de autenticação da Twitch para uma mensagem que diz o que corrigir. */
function twitchAuthError_(code, body) {
  let msg = '';
  try { msg = String(JSON.parse(body).message || '').toLowerCase(); } catch (e) { msg = String(body || '').toLowerCase(); }
  if (msg.indexOf('invalid client secret') !== -1) {
    return 'Client Secret inválido: a Twitch reconheceu o TWITCH_CLIENT_ID, mas recusou o TWITCH_CLIENT_SECRET. ' +
      'Na Twitch, abra o app em "Gerenciar", clique em "Novo segredo" e cole o valor novo na propriedade.';
  }
  if (msg.indexOf('invalid client') !== -1) {
    return 'Client ID inválido: a Twitch não reconheceu o TWITCH_CLIENT_ID. ' +
      'Copie de novo o "ID do cliente" em dev.twitch.tv/console/apps → Gerenciar e confira se não trocou com o segredo.';
  }
  return 'Falha ao autenticar na Twitch (HTTP ' + code + '): ' + body;
}

function igdb_(endpoint, query) {
  const request = () => UrlFetchApp.fetch('https://api.igdb.com/v4/' + endpoint, {
    method: 'post',
    contentType: 'text/plain',
    headers: {
      'Client-ID': prop_('TWITCH_CLIENT_ID', true),
      'Authorization': 'Bearer ' + getToken_(),
    },
    payload: query,
    muteHttpExceptions: true,
  });

  let res = request();
  if (res.getResponseCode() === 401) { // token expirou: renova e tenta de novo
    CacheService.getScriptCache().remove('igdb_token');
    res = request();
  }
  if (res.getResponseCode() === 429) { // limite de 4 req/s
    Utilities.sleep(1000);
    res = request();
  }
  if (res.getResponseCode() !== 200) throw new Error('IGDB ' + res.getResponseCode() + ': ' + res.getContentText());
  return JSON.parse(res.getContentText());
}

function escapeQuery_(s) {
  return String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function searchIgdb_(query, platform, limit) {
  query = String(query || '').trim();
  if (!query) return [];
  const platformId = PLATFORM_IDS[String(platform || '').trim().toLowerCase()];
  const build = where =>
    'search "' + escapeQuery_(query) + '"; fields ' + GAME_FIELDS + ';' +
    (where ? ' where ' + where + ';' : '') + ' limit ' + (limit || 8) + ';';

  let results = [];
  if (platformId) results = igdb_('games', build('platforms = (' + platformId + ')'));
  if (!results.length) results = igdb_('games', build(null)); // sem filtro de plataforma
  return results.map(toInfo_);
}

function getIgdbById_(id) {
  const results = igdb_('games', 'fields ' + GAME_FIELDS + '; where id = ' + Number(id) + ';');
  return results.length ? toInfo_(results[0]) : null;
}

/** Escolhe o resultado mais parecido com o nome digitado. */
function bestMatch_(name, platform) {
  const results = searchIgdb_(name, platform, 10);
  if (!results.length) return null;
  const target = normalize_(name);
  const score = r => {
    const n = normalize_(r.name);
    if (n === target) return 3;
    if (n.indexOf(target) === 0 || target.indexOf(n) === 0) return 2;
    if (n.indexOf(target) !== -1 || target.indexOf(n) !== -1) return 1;
    return 0;
  };
  // sort estável: em empate mantém a ordem de relevância do IGDB
  return results
    .map((r, i) => ({ r, i, s: score(r) }))
    .sort((a, b) => b.s - a.s || a.i - b.i)[0].r;
}

function normalize_(s) {
  return String(s).toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function toInfo_(g) {
  const dev = (g.involved_companies || []).find(c => c.developer);
  return {
    igdbId: g.id,
    name: g.name,
    cover: g.cover ? 'https://images.igdb.com/igdb/image/upload/t_cover_big/' + g.cover.image_id + '.jpg' : null,
    genres: (g.genres || []).map(x => x.name),
    year: g.first_release_date ? new Date(g.first_release_date * 1000).getUTCFullYear() : null,
    developer: dev && dev.company ? dev.company.name : null,
    summary: g.summary || null,
    rating: g.total_rating ? Math.round(g.total_rating) : null,
    url: g.url || null,
  };
}

// ───────────────────────────── Menu da planilha ─────────────────────────────

function onOpen() {
  SpreadsheetApp.getUi().createMenu('🎮 Jogos')
    .addItem('Preencher dados faltantes', 'preencherFaltantes')
    .addItem('Atualizar linha selecionada', 'atualizarLinhaSelecionada')
    .addSeparator()
    .addItem('Testar conexão com o IGDB', 'testarIgdb')
    .addToUi();
}

/**
 * Preenche capa, gêneros etc. das linhas com Status vazio.
 * - Se a coluna "IGDB ID" estiver preenchida, usa esse jogo exato (correção manual).
 * - Para refazer uma linha, apague o Status dela e rode de novo (ou use "Atualizar linha selecionada").
 * Para em ~4,5 min por causa do limite de 6 min do Apps Script: é só rodar de novo.
 */
function preencherFaltantes() {
  const started = Date.now();
  const sheet = getSheet_();
  const map = getColumnMap_(sheet);
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return;

  const width = sheet.getLastColumn();
  const values = sheet.getRange(2, 1, lastRow - 1, width).getValues();
  let done = 0, pending = 0, notFound = 0;

  for (let i = 0; i < values.length; i++) {
    const row = values[i];
    if (!String(row[map.name]).trim() || String(row[map.status]).trim()) continue;

    if (Date.now() - started > 270000) { pending++; continue; }

    const id = toNumber_(row[map.igdbId]);
    let info = null;
    try {
      info = id ? getIgdbById_(id) : bestMatch_(row[map.name], row[map.platform]);
    } catch (err) {
      console.warn('Linha ' + (i + 2) + ': ' + err);
      pending++;
      continue;
    }
    clearInfo_(row, map);
    writeInfo_(row, map, info);
    if (!info) notFound++;
    sheet.getRange(i + 2, 1, 1, width).setValues([row]);
    done++;
    Utilities.sleep(300); // respeita o limite do IGDB
  }

  const msg = done + ' jogo(s) processado(s)' +
    (notFound ? ', ' + notFound + ' não encontrado(s) (preencha o IGDB ID e apague o Status)' : '') +
    (pending ? '. Ainda faltam ' + pending + ': rode de novo.' : '.');
  SpreadsheetApp.getActiveSpreadsheet().toast(msg, '🎮 Jogos', 10);
}

/**
 * Refaz só a linha selecionada.
 * - Com "IGDB ID" preenchido: usa exatamente esse jogo (é assim que se corrige um match errado).
 * - Com "IGDB ID" vazio: busca de novo pelo nome e plataforma.
 */
function atualizarLinhaSelecionada() {
  const sheet = getSheet_();
  const map = getColumnMap_(sheet);
  const r = sheet.getActiveRange().getRow();
  const ui = SpreadsheetApp.getActiveSpreadsheet();
  if (r < 2) return ui.toast('Selecione uma linha de jogo.', '🎮 Jogos', 5);

  const width = sheet.getLastColumn();
  const row = sheet.getRange(r, 1, 1, width).getValues()[0];
  if (!String(row[map.name]).trim()) return ui.toast('Essa linha não tem jogo.', '🎮 Jogos', 5);

  const id = toNumber_(row[map.igdbId]);
  let info;
  try {
    info = id ? getIgdbById_(id) : bestMatch_(row[map.name], row[map.platform]);
  } catch (err) {
    return ui.toast('IGDB falhou: ' + err.message, '🎮 Jogos', 10);
  }
  clearInfo_(row, map);
  writeInfo_(row, map, info);
  sheet.getRange(r, 1, 1, width).setValues([row]);
  ui.toast(info ? 'Atualizado: ' + info.name : 'Não encontrado no IGDB.', '🎮 Jogos', 8);
}

function clearInfo_(row, map) {
  ['cover', 'genres', 'year', 'developer', 'summary', 'rating', 'url', 'status']
    .forEach(k => { row[map[k]] = ''; });
}

function testarIgdb() {
  const ui = SpreadsheetApp.getUi();
  let r;
  try {
    CacheService.getScriptCache().remove('igdb_token'); // testa as credenciais atuais, não um token antigo
    r = searchIgdb_('Hollow Knight', 'PC', 1);
  } catch (e) {
    ui.alert('Falha na conexão', String(e && e.message || e), ui.ButtonSet.OK);
    return;
  }
  ui.alert(r.length
    ? 'Conexão OK! Exemplo: ' + r[0].name + ' (' + r[0].year + ')'
    : 'Conectou, mas não achou o jogo de teste.');
}
