/**
 * Jollies Bakery Monitor: a live, read-only dashboard over the "Our Bakeshop!" Google Sheets.
 *
 * Deploy as a web app (Deploy > New deployment > Web app) with "Execute as: Me".
 * It reads the sheets with your Google access, so viewers do not need access to the sheet
 * files themselves. Nothing in the sheets is ever changed.
 *
 * Speed: run setupAutoUpdate() once (Run menu). Google then reads the sheets in the background
 * every SNAPSHOT_MINUTES and keeps the result ready, so the page opens with numbers already in it
 * and quietly checks for newer ones.
 */

// ---- Settings you may change ------------------------------------------------------------
const CONFIG = {
  // The three spreadsheets in the "Our Bakeshop!" Drive folder.
  OPS: '14sqGUbQ2th-0tJJwgLz3frhiMZSZCxJBaWLHC24sknU', // [Jollies] Operations
  MKT: '1_Hx9DiWX0ZXZX52bQ49IaJ5ziGLj0uaACgGE1hVX4yk', // [Jollies] Marketing
  FIN: '1O28rmIvXuKKEH0YqvBk1zTEMM3fAh9RseNc1xWxzarw', // [Jollies] Finance
  // Optional passcode. Leave '' for none. If set, viewers type it once per browser
  // (and the page no longer opens with the numbers already in it).
  PASSCODE: '',
  // How often Google prepares fresh numbers in the background (needs setupAutoUpdate once).
  // 5, 10, 15 or 30. Keep 5 or more: free Google accounts get 90 minutes of background time a day.
  SNAPSHOT_MINUTES: 5,
  // When the prepared numbers are older than this many seconds, the open page quietly reads the
  // sheets again and swaps in the newest numbers. 0 = never (show the prepared numbers only).
  FRESHEN_AFTER_SECONDS: 60,
  // Reload an open dashboard every this many minutes. 0 = only on open or "Reload now".
  REFRESH_MINUTES: 0,
};

// Which cells to read. Hidden rows and columns are always left out.
const SOURCES = {
  ops_settings: { file: 'OPS', range: 'Settings!A3:B10' },
  // Customer name is shown; contacts, addresses and tracking numbers are not.
  ops_orders: { file: 'OPS', range: 'Orders!A4:AH504', dropColumns: ['LINE / phone', 'Address', 'Tracking no.'] },
  ops_menu: { file: 'OPS', range: 'Menu!A3:H40' },
  menu_notes: { file: 'OPS', range: 'Menu!A8:B40' },
  ops_recipes: { file: 'OPS', range: 'Recipes!A4:E300' },
  ops_inventory: { file: 'OPS', range: 'Inventory!A4:R80' },
  ops_purchase: { file: 'OPS', range: "'Purchase List'!A4:J60" },
  mkt_ads: { file: 'MKT', range: "'Ads Tracker'!A5:O400" },
  mkt_posts: { file: 'MKT', range: "'Post Tracker'!A5:Q400" },
  mkt_targets: { file: 'MKT', range: 'Targets!A6:B11' },
  fin_summary: { file: 'FIN', range: 'Summary!A1:B10' },
  fin_budget: { file: 'FIN', range: 'Budget!A4:F30' },
  fin_tx_make: { file: 'FIN', range: "'Transaction - Make'!A4:F500" },
  fin_tx_scb: { file: 'FIN', range: "'Transaction - SCB'!A3:F500" },
};
// ------------------------------------------------------------------------------------------

function doGet() {
  const page = HtmlService.createTemplateFromFile('Index');
  page.refreshMinutes = CONFIG.REFRESH_MINUTES;
  page.freshenAfter = CONFIG.FRESHEN_AFTER_SECONDS;
  page.needsPasscode = CONFIG.PASSCODE !== '';
  // Put the prepared numbers straight into the page (not when a passcode protects it).
  let snap = null;
  if (CONFIG.PASSCODE === '') { try { snap = loadSnapshot_(); } catch (e) { snap = null; } }
  page.initialJson = JSON.stringify(snap).replace(/</g, '\\u003c');
  return page.evaluate()
    .setTitle('Jollies Bakery Monitor')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/**
 * Called by the page. fresh = true reads the sheets now ("Reload now", or freshening old numbers);
 * otherwise the prepared numbers are returned when there are any.
 */
function getDashboardData(passcode, fresh) {
  if (CONFIG.PASSCODE !== '' && String(passcode || '') !== CONFIG.PASSCODE) {
    return { ok: false, needPasscode: true };
  }
  if (!fresh) {
    const snap = loadSnapshot_();
    if (snap) return snap;
  }
  const res = readAll_();
  if (!Object.keys(res.errors).length) saveSnapshot_(res);
  return res;
}

/** Background job (time trigger): read the sheets and keep the result ready. */
function refreshSnapshot() {
  const res = readAll_();
  if (!Object.keys(res.errors).length) saveSnapshot_(res);
}

/** Run this once from the editor (select it, then Run). Safe to run again after changing SNAPSHOT_MINUTES. */
function setupAutoUpdate() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'refreshSnapshot') ScriptApp.deleteTrigger(t);
  });
  const every = [5, 10, 15, 30].indexOf(CONFIG.SNAPSHOT_MINUTES) >= 0 ? CONFIG.SNAPSHOT_MINUTES : 5;
  ScriptApp.newTrigger('refreshSnapshot').timeBased().everyMinutes(every).create();
  refreshSnapshot();
}

/** Reads every source. */
function readAll_() {
  const started = Date.now();
  const fast = typeof Sheets !== 'undefined'; // the Google Sheets API advanced service is switched on
  const data = {};
  const errors = {};
  ['OPS', 'MKT', 'FIN'].forEach(function (file) {
    const ids = Object.keys(SOURCES).filter(function (id) { return SOURCES[id].file === file; });
    try {
      const got = fast ? readBookFast_(file, ids) : readBookBasic_(file, ids);
      ids.forEach(function (id) { if (got[id]) data[id] = got[id]; else errors[id] = 'Range not returned: ' + SOURCES[id].range; });
    } catch (e) {
      ids.forEach(function (id) { errors[id] = String(e && e.message ? e.message : e); });
    }
  });
  return { ok: true, at: new Date().toISOString(), ms: Date.now() - started, mode: fast ? 'fast' : 'basic', data: data, errors: errors };
}

/** The prepared numbers live in the script cache, split into pieces under 100 KB. */
function saveSnapshot_(res) {
  const text = JSON.stringify(res);
  const size = 90000, parts = {};
  let n = 0;
  for (let k = 0; k < text.length; k += size) parts['jb-snap-' + (n++)] = text.slice(k, k + size);
  parts['jb-snap-n'] = String(n);
  try { CacheService.getScriptCache().putAll(parts, 21600); } catch (e) { /* cache full or unavailable: the page still reads live */ }
}
function loadSnapshot_() {
  const cache = CacheService.getScriptCache();
  const n = Number(cache.get('jb-snap-n') || 0);
  if (!n) return null;
  const keys = [];
  for (let k = 0; k < n; k++) keys.push('jb-snap-' + k);
  const got = cache.getAll(keys);
  let text = '';
  for (let k = 0; k < n; k++) { if (got[keys[k]] == null) return null; text += got[keys[k]]; }
  const res = JSON.parse(text);
  res.cached = true;
  return res;
}

/** Fast path: one Sheets API request per spreadsheet, cells and hidden flags together. */
function readBookFast_(file, ids) {
  const book = Sheets.Spreadsheets.get(CONFIG[file], {
    ranges: ids.map(function (id) { return SOURCES[id].range; }),
    includeGridData: true,
    fields: 'sheets(properties(title),data(startRow,startColumn,rowMetadata(hiddenByUser,hiddenByFilter),columnMetadata(hiddenByUser),rowData(values(formattedValue))))',
  });
  const out = {};
  ids.forEach(function (id) {
    const want = parseA1_(SOURCES[id].range);
    let block = null;
    (book.sheets || []).forEach(function (sh) {
      if (sh.properties.title !== want.sheet) return;
      (sh.data || []).forEach(function (d) {
        if ((d.startRow || 0) === want.row && (d.startColumn || 0) === want.col && !block) block = d;
      });
    });
    if (!block) return;
    const width = Math.max((block.columnMetadata || []).length, ...(block.rowData || []).map(function (r) { return ((r && r.values) || []).length; }), 0);
    const hiddenCol = [];
    for (let j = 0; j < width; j++) { const m = (block.columnMetadata || [])[j]; hiddenCol.push(!!(m && m.hiddenByUser)); }
    const n = Math.max((block.rowData || []).length, (block.rowMetadata || []).length);
    const grid = [];
    for (let i = 0; i < n; i++) {
      const vals = ((block.rowData || [])[i] || {}).values || [];
      const meta = (block.rowMetadata || [])[i] || {};
      const cells = [];
      for (let j = 0; j < hiddenCol.length; j++) cells.push(clean_(vals[j] && vals[j].formattedValue));
      grid.push({ cells: cells, hidden: !!(meta.hiddenByUser || meta.hiddenByFilter) });
    }
    out[id] = finish_(grid, hiddenCol, SOURCES[id].dropColumns || []);
  });
  return out;
}

/** Basic path (Sheets API not switched on): SpreadsheetApp, checking each filled row. Slower. */
function readBookBasic_(file, ids) {
  const book = SpreadsheetApp.openById(CONFIG[file]);
  const out = {};
  const filtered = {};
  ids.forEach(function (id) {
    const range = book.getRange(SOURCES[id].range);
    const sheet = range.getSheet();
    const name = sheet.getName();
    if (!(name in filtered)) filtered[name] = !!sheet.getFilter();
    const values = range.getDisplayValues();
    const r0 = range.getRow(), c0 = range.getColumn();
    const hiddenCol = [];
    for (let j = 0; j < range.getNumColumns(); j++) hiddenCol.push(sheet.isColumnHiddenByUser(c0 + j));
    const grid = values.map(function (row, i) {
      const cells = row.map(clean_);
      const blank = cells.every(function (c) { return c === ''; });
      const hidden = !blank && (sheet.isRowHiddenByUser(r0 + i) || (filtered[name] && sheet.isRowHiddenByFilter(r0 + i)));
      return { cells: cells, hidden: hidden };
    });
    out[id] = finish_(grid, hiddenCol, SOURCES[id].dropColumns || []);
  });
  return out;
}

/** Leaves out hidden rows with content, hidden columns and dropped columns; trims blank rows at the end. */
function finish_(grid, hiddenCol, dropColumns) {
  const header = grid.length ? grid[0].cells : [];
  const keep = hiddenCol.map(function (h, j) { return !h && dropColumns.indexOf(header[j]) < 0; });
  const out = [];
  grid.forEach(function (r) {
    const blank = r.cells.every(function (c) { return c === ''; });
    if (r.hidden && !blank) return;
    out.push(r.cells.filter(function (c, j) { return keep[j]; }));
  });
  while (out.length && out[out.length - 1].every(function (c) { return c === ''; })) out.pop();
  return out;
}

/** "'Purchase List'!A4:J60" -> { sheet: 'Purchase List', row: 3, col: 0 } (zero-based start). */
function parseA1_(a1) {
  const bang = a1.lastIndexOf('!');
  const sheet = a1.slice(0, bang).replace(/^'(.*)'$/, '$1').replace(/''/g, "'");
  const m = a1.slice(bang + 1).match(/^([A-Z]+)(\d+)/);
  let col = 0;
  for (let k = 0; k < m[1].length; k++) col = col * 26 + (m[1].charCodeAt(k) - 64);
  return { sheet: sheet, row: Number(m[2]) - 1, col: col - 1 };
}

function clean_(v) {
  return String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
}
