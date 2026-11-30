/**
 * Jollies Bakery Monitor: a live, read-only dashboard over the "Our Bakeshop!" Google Sheets.
 *
 * Deploy as a web app (Deploy > New deployment > Web app) with "Execute as: Me".
 * Every time someone opens the link it reads the sheets with your Google access, so viewers
 * do not need access to the sheet files themselves. Nothing in the sheets is ever changed.
 */

// ---- Settings you may change ------------------------------------------------------------
const CONFIG = {
  // The three spreadsheets in the "Our Bakeshop!" Drive folder.
  OPS: '14sqGUbQ2th-0tJJwgLz3frhiMZSZCxJBaWLHC24sknU', // [Jollies] Operations
  MKT: '1_Hx9DiWX0ZXZX52bQ49IaJ5ziGLj0uaACgGE1hVX4yk', // [Jollies] Marketing
  FIN: '1O28rmIvXuKKEH0YqvBk1zTEMM3fAh9RseNc1xWxzarw', // [Jollies] Finance
  // Optional passcode. Leave '' for none. If set, viewers type it once per browser.
  PASSCODE: '',
  // 0 = read the sheets only when someone opens the link or presses "Reload now".
  // Set a number (e.g. 5) to also reload an open dashboard every that many minutes.
  REFRESH_MINUTES: 0,
};

// Which cells to read. Hidden rows and columns are always left out.
const SOURCES = {
  ops_settings: { file: 'OPS', range: 'Settings!A3:B10' },
  ops_orders: { file: 'OPS', range: 'Orders!A4:V504', dropColumns: ['Customer name', 'LINE / phone', 'Address', 'Tracking no.'] },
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
  page.needsPasscode = CONFIG.PASSCODE !== '';
  return page.evaluate()
    .setTitle('Jollies Bakery Monitor')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/** Called by the page. Returns the visible cells of every source, as text exactly as shown in the sheet. */
function getDashboardData(passcode) {
  if (CONFIG.PASSCODE !== '' && String(passcode || '') !== CONFIG.PASSCODE) {
    return { ok: false, needPasscode: true };
  }
  const books = {};
  const data = {};
  const errors = {};
  Object.keys(SOURCES).forEach(function (id) {
    const src = SOURCES[id];
    try {
      books[src.file] = books[src.file] || SpreadsheetApp.openById(CONFIG[src.file]);
      data[id] = readVisible_(books[src.file], src.range, src.dropColumns || []);
    } catch (e) {
      errors[id] = String(e && e.message ? e.message : e);
    }
  });
  return { ok: true, at: new Date().toISOString(), data: data, errors: errors };
}

/** Reads a range and leaves out hidden rows and columns (and any columns named in dropColumns). */
function readVisible_(book, a1, dropColumns) {
  const range = book.getRange(a1);
  const sheet = range.getSheet();
  const values = range.getDisplayValues();
  const r0 = range.getRow();
  const c0 = range.getColumn();
  const width = range.getNumColumns();
  const header = values.length ? values[0].map(clean_) : [];
  const keepCol = [];
  for (let j = 0; j < width; j++) {
    keepCol.push(!sheet.isColumnHiddenByUser(c0 + j) && dropColumns.indexOf(header[j]) < 0);
  }
  const out = [];
  values.forEach(function (row, i) {
    const cells = row.map(clean_);
    const blank = cells.every(function (c) { return c === ''; });
    // Only rows with content are checked for being hidden (blank rows change nothing).
    if (!blank && (sheet.isRowHiddenByUser(r0 + i) || sheet.isRowHiddenByFilter(r0 + i))) return;
    out.push(cells.filter(function (c, j) { return keepCol[j]; }));
  });
  while (out.length && out[out.length - 1].every(function (c) { return c === ''; })) out.pop();
  return out;
}

function clean_(v) {
  return String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
}
