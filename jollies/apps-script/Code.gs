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
  // 300 matches SNAPSHOT_MINUTES = 5, so most opens need no read at all.
  FRESHEN_AFTER_SECONDS: 300,
  // Reload an open dashboard every this many minutes. 0 = only on open or "Reload now".
  REFRESH_MINUTES: 0,
  // PIN staff type once (per browser session) before they can add orders from the order page.
  // Leave '' to let anyone with the link add orders (not recommended).
  ORDER_PIN: '',
  // Most pieces (madeleines + cookies) one bag of single pieces may hold on the order pages,
  // unless the Menu tab has a "Maximum pieces per single-pieces bag" row.
  MAX_BAG_PIECES: 5,
};

// Which cells to read. Hidden rows and columns are always left out.
const SOURCES = {
  ops_settings: { file: 'OPS', range: 'Settings!A3:B10' },
  // Customer name and delivery address are shown; phone / LINE and tracking numbers are not.
  ops_orders: { file: 'OPS', range: 'Orders!A4:AH504', dropColumns: ['LINE / phone', 'Tracking no.'] },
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
  // Paid orders copied in automatically from Operations (columns H-K of the same tab).
  fin_tx_scb_auto: { file: 'FIN', range: "'Transaction - SCB'!H3:K500" },
};
// ------------------------------------------------------------------------------------------

function doGet(e) {
  // The order-entry page: <web app link>?page=order
  if (e && e.parameter && e.parameter.page === 'order') {
    const form = HtmlService.createTemplateFromFile('Order');
    form.dashboardUrl = ScriptApp.getService().getUrl();
    form.editUrl = ScriptApp.getService().getUrl() + '?page=edit';
    form.pinRequired = CONFIG.ORDER_PIN !== '';
    return form.evaluate()
      .setTitle('Jollies · New order')
      .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1');
  }
  // The order-editing page: <web app link>?page=edit (optionally &key=<Order ID>|<ship date>)
  if (e && e.parameter && e.parameter.page === 'edit') {
    const ed = HtmlService.createTemplateFromFile('Edit');
    ed.dashboardUrl = ScriptApp.getService().getUrl();
    ed.orderUrl = ScriptApp.getService().getUrl() + '?page=order';
    ed.pinRequired = CONFIG.ORDER_PIN !== '';
    ed.startKey = String(e.parameter.key || '');
    return ed.evaluate()
      .setTitle('Jollies · Edit orders')
      .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1');
  }
  const page = HtmlService.createTemplateFromFile('Index');
  page.orderUrl = ScriptApp.getService().getUrl() + '?page=order';
  page.editUrl = ScriptApp.getService().getUrl() + '?page=edit';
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
  saveSnapshot_(res); // kept even if one tab failed, so the next open is still instant
  return res;
}

/** Background job (time trigger): read the sheets and keep the result ready. */
function refreshSnapshot() {
  saveSnapshot_(readAll_());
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


/* =============================== Order entry =============================== */

const ORDERS_HEADER_ROW = 4;
const H = {
  id: 'Order ID (Date-Order NO.)', date: 'Order date & time', customer: 'Customer name', contact: 'LINE / phone',
  item: 'Item', delivery: 'Delivery method', fee: 'Delivery fee (THB)', override: 'Ship date override',
  ship: 'FINAL ship date', payment: 'Payment status', production: 'Production status',
  address: 'Address', notes: 'Notes / issue', total: 'Order total (THB)', check: 'Flavour check',
  tracking: 'Tracking no.', auto: 'Auto ship date',
};

function ordersSheet_() {
  const book = SpreadsheetApp.openById(CONFIG.OPS);
  const sheet = book.getSheetByName('Orders');
  if (!sheet) throw new Error('The Orders tab was not found in [Jollies] Operations.');
  const head = sheet.getRange(ORDERS_HEADER_ROW, 1, 1, sheet.getLastColumn()).getDisplayValues()[0].map(clean_);
  const col = function (name) { return head.indexOf(name) + 1; }; // 1-based, 0 when missing
  return { book: book, sheet: sheet, head: head, col: col };
}

/** The choices in a cell's dropdown (from a range or a list). */
function dropdown_(range, fallback) {
  try {
    const rule = range.getDataValidation();
    if (rule) {
      const v = rule.getCriteriaValues()[0];
      const list = v && typeof v.getDisplayValues === 'function' ? v.getDisplayValues().map(function (r) { return r[0]; }) : (Array.isArray(v) ? v : []);
      const out = list.map(clean_).filter(String);
      if (out.length) return out;
    }
  } catch (e) { /* fall back */ }
  return fallback;
}

/** Label -> value on the Menu tab (column A label, column B value). */
function menuValues_(book) {
  const rows = book.getSheetByName('Menu').getRange('A1:B60').getDisplayValues();
  return rows.map(function (r) { return { label: clean_(r[0]), value: clean_(r[1]) }; }).filter(function (r) { return r.label; });
}
function num_(s) { const n = Number(String(s || '').replace(/[^0-9.\-]/g, '')); return isFinite(n) ? n : 0; }

/** The next ship dates (every Monday and Thursday from the launch date; cut-off the evening before). */
function shipDates_(book, count) {
  const tz = book.getSpreadsheetTimeZone();
  const set = book.getSheetByName('Settings').getRange('A1:B12').getDisplayValues();
  const find = function (re) { const r = set.find(function (x) { return re.test(x[0]); }); return r ? r[1] : ''; };
  const hm = function (t, d) { const m = String(t).match(/(\d{1,2}):(\d{2})/); return m ? [Number(m[1]), Number(m[2])] : d; };
  const cut = hm(find(/cut-off/i), [20, 0]), shipT = hm(find(/shipping time/i), [12, 0]);
  const launchText = find(/first ship date/i);
  const now = new Date();
  const todayIso = Utilities.formatDate(now, tz, 'yyyy-MM-dd');
  let d = Utilities.parseDate(todayIso, tz, 'yyyy-MM-dd');
  if (launchText) {
    try {
      const L = Utilities.parseDate(launchText.replace(/^[A-Za-z]{3}\s+/, ''), tz, 'dd MMM yyyy');
      if (L > d) d = L;
    } catch (e) { /* no launch date */ }
  }
  const out = [];
  for (let i = 0; out.length < count && i < 60; i++, d = new Date(d.getTime() + 864e5)) {
    const dow = Number(Utilities.formatDate(d, tz, 'u')); // 1 = Monday … 7 = Sunday
    if (dow !== 1 && dow !== 4) continue;
    const iso = Utilities.formatDate(d, tz, 'yyyy-MM-dd');
    const shipAt = Utilities.parseDate(iso + ' ' + shipT[0] + ':' + shipT[1], tz, 'yyyy-MM-dd H:m');
    if (shipAt <= now) continue;
    const bakeIso = Utilities.formatDate(new Date(d.getTime() - 864e5), tz, 'yyyy-MM-dd');
    const cutAt = Utilities.parseDate(bakeIso + ' ' + cut[0] + ':' + cut[1], tz, 'yyyy-MM-dd H:m');
    out.push({ iso: iso, label: Utilities.formatDate(d, tz, 'EEE dd MMM'), open: cutAt > now });
  }
  return out;
}

/** Everything the order page needs to draw its choices. */
function getOrderForm() {
  const o = ordersSheet_();
  const menu = menuValues_(o.book);
  const value = function (re) { const r = menu.find(function (x) { return re.test(x.label); }); return r ? r.value : ''; };
  const items = dropdown_(o.sheet.getRange(ORDERS_HEADER_ROW + 1, o.col(H.item)), menu.slice(1, 3).map(function (r) { return r.label; }));
  const itemInfo = items.map(function (name) {
    const r = menu.find(function (x) { return x.label === name; });
    const price = r ? num_(r.value) : 0;
    return { name: name, kind: price > 0 ? 'box' : 'bag', price: price };
  });
  const payments = dropdown_(o.sheet.getRange(ORDERS_HEADER_ROW + 1, o.col(H.payment)), ['Unpaid', 'Paid']);
  return {
    items: itemInfo,
    madeleines: o.head.filter(function (h) { return /^Madeleine\s+/i.test(h); }),
    cookies: o.head.filter(function (h) { return /^Cookie\s+/i.test(h); }),
    perBox: { m: num_(value(/madeleines per gift set/i)) || 6, c: num_(value(/cookies per gift set/i)) || 2 },
    minBag: num_(value(/minimum pieces/i)) || 2,
    maxBag: num_(value(/maximum pieces/i)) || CONFIG.MAX_BAG_PIECES,
    piecePrice: { m: num_(value(/single madeleine/i)), c: num_(value(/single cookie/i)) },
    hasDiscount: o.head.some(function (h) { return /^(special )?discount/i.test(h); }),
    deliveries: dropdown_(o.sheet.getRange(ORDERS_HEADER_ROW + 1, o.col(H.delivery)), ['Pickup', 'Grab Express', 'Thai Post', 'Other courier']),
    payments: payments.filter(function (p) { return !/refund|cancel/i.test(p); }),
    paymentsAll: payments,
    productions: dropdown_(o.sheet.getRange(ORDERS_HEADER_ROW + 1, o.col(H.production)), ['Pending', 'Baked', 'Packed', 'Shipped', 'Delivered', 'Issue']),
    ships: shipDates_(o.book, 6),
  };
}

/** Saves one order (one row per box or bag) into the first empty rows of the Orders tab. */
function addOrder(pin, order) {
  if (CONFIG.ORDER_PIN !== '' && String(pin || '') !== CONFIG.ORDER_PIN) return { ok: false, needPin: true };
  const customer = clean_(order && order.customer);
  const lines = (order && order.lines) || [];
  if (!customer) return { ok: false, error: 'Please type the customer name.' };
  if (!lines.length) return { ok: false, error: 'Add at least one box or bag.' };
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const o = ordersSheet_();
    const sheet = o.sheet, col = o.col;
    [H.id, H.date, H.customer, H.item].forEach(function (h) { if (!col(h)) throw new Error('Column "' + h + '" was not found on the Orders tab.'); });
    const tz = o.book.getSpreadsheetTimeZone();
    const first = ORDERS_HEADER_ROW + 1, n = sheet.getMaxRows() - ORDERS_HEADER_ROW;
    const read = function (h) { return sheet.getRange(first, col(h), n, 1).getDisplayValues().map(function (r) { return r[0]; }); };
    const ids = read(H.id), names = read(H.customer), items = read(H.item), dates = read(H.date);
    const free = [];
    for (let i = 0; i < n && free.length < lines.length; i++) {
      if (!ids[i] && !names[i] && !items[i] && !dates[i]) free.push(first + i);
    }
    if (free.length < lines.length) throw new Error('The Orders tab has no empty rows left. Add more rows (copy the formulas down) and try again.');

    const now = new Date();
    const override = order.shipDate ? Utilities.parseDate(order.shipDate, tz, 'yyyy-MM-dd') : '';
    const discountCol = o.head.findIndex(function (h) { return /^(special )?discount/i.test(h); }) + 1;
    lines.forEach(function (line, k) {
      const row = free[k];
      const put = function (h, v) { const c = typeof h === 'number' ? h : col(h); if (c) sheet.getRange(row, c).setValue(v); };
      put(H.date, now);
      put(H.customer, customer);
      put(H.contact, clean_(order.contact));
      put(H.item, line.item);
      Object.keys(line.pieces || {}).forEach(function (name) { const v = Number(line.pieces[name]) || 0; if (col(name)) put(name, v > 0 ? v : ''); });
      put(H.delivery, order.delivery || '');
      put(H.fee, k === 0 ? (Number(order.fee) || 0) : 0);
      // Discount (%) column: a number such as 10 means 10% off this row's items.
      const pct = Math.max(0, Math.min(100, Number(order.discount) || 0));
      if (discountCol) put(discountCol, pct > 0 ? pct : '');
      put(H.override, override);
      put(H.payment, order.payment || 'Unpaid');
      put(H.production, 'Pending');
      if (k === 0) { put(H.address, clean_(order.address)); put(H.notes, clean_(order.notes)); }
    });
    SpreadsheetApp.flush();

    // Order ID = day of the ship date + running number for that ship date, e.g. 0302.
    const shipCell = sheet.getRange(free[0], col(H.ship));
    const shipVal = shipCell.getValue();
    const shipText = shipCell.getDisplayValue();
    const dd = shipVal instanceof Date ? Utilities.formatDate(shipVal, tz, 'dd') : '00';
    const allIds = sheet.getRange(first, col(H.id), n, 1).getDisplayValues().map(function (r) { return r[0]; });
    const allShips = sheet.getRange(first, col(H.ship), n, 1).getDisplayValues().map(function (r) { return r[0]; });
    let seq = 0;
    allIds.forEach(function (id, i) { if (id && allShips[i] === shipText && id.indexOf(dd) === 0) seq = Math.max(seq, Number(id.slice(dd.length)) || 0); });
    const id = dd + ('0' + (seq + 1)).slice(-2);
    free.forEach(function (row) { sheet.getRange(row, col(H.id)).setNumberFormat('@').setValue(id); });
    SpreadsheetApp.flush();

    const total = col(H.total) ? sheet.getRange(free[0], col(H.total)).getDisplayValue() : '';
    const checks = col(H.check) ? free.map(function (row) { return sheet.getRange(row, col(H.check)).getDisplayValue(); }) : [];
    return { ok: true, id: id, ship: shipText, total: total, checks: checks, rows: free };
  } catch (e) {
    return { ok: false, error: String(e && e.message ? e.message : e) };
  } finally {
    lock.releaseLock();
  }
}


/* =============================== Order editing =============================== */

/** Every order on the Orders tab, grouped by Order ID + FINAL ship date (one entry per order). */
function listOrders() {
  const o = ordersSheet_();
  const sheet = o.sheet, col = o.col, tz = o.book.getSpreadsheetTimeZone();
  const first = ORDERS_HEADER_ROW + 1, n = sheet.getMaxRows() - ORDERS_HEADER_ROW, width = o.head.length;
  const disp = sheet.getRange(first, 1, n, width).getDisplayValues();
  const overrideVals = col(H.override) ? sheet.getRange(first, col(H.override), n, 1).getValues() : [];
  const at = function (r, h) { const c = col(h); return c ? clean_(disp[r][c - 1]) : ''; };
  const pieceCols = o.head.map(function (h, j) { return { h: h, j: j }; }).filter(function (x) { return /^(Madeleine|Cookie)\s+/i.test(x.h); });
  const discountCol = o.head.findIndex(function (h) { return /^(special )?discount/i.test(h); });
  const map = {}, list = [];
  for (let i = 0; i < n; i++) {
    const id = at(i, H.id);
    if (!id) continue;
    const ship = at(i, H.ship), key = id + '|' + ship;
    let ord = map[key];
    if (!ord) {
      const ov = overrideVals[i] && overrideVals[i][0];
      ord = map[key] = {
        key: key, id: id, ship: ship, customer: at(i, H.customer), contact: at(i, H.contact),
        delivery: at(i, H.delivery), fee: at(i, H.fee), address: at(i, H.address), notes: at(i, H.notes),
        tracking: at(i, H.tracking), payment: at(i, H.payment), production: at(i, H.production),
        discount: discountCol >= 0 ? clean_(disp[i][discountCol]) : '', total: at(i, H.total),
        auto: at(i, H.auto), override: ov instanceof Date ? Utilities.formatDate(ov, tz, 'yyyy-MM-dd') : '',
        ordered: at(i, H.date), lines: [],
      };
      list.push(ord);
    }
    const pieces = {};
    pieceCols.forEach(function (x) { const v = Number(disp[i][x.j]) || 0; if (v) pieces[x.h] = v; });
    ord.lines.push({ row: first + i, item: at(i, H.item), pieces: pieces, check: at(i, H.check) });
  }
  return list;
}

/**
 * Saves changes to one order. `key` is "<Order ID>|<FINAL ship date>" as listOrders gave it and
 * `rows` the sheet rows it listed; if someone changed those rows since, nothing is written.
 * change: {payment, production, shipDate ('' = auto, or yyyy-MM-dd), delivery, fee, address,
 *          notes, tracking, customer, contact, discount, lines: [{row, item, pieces}]}
 */
function updateOrder(pin, key, rows, change) {
  if (CONFIG.ORDER_PIN !== '' && String(pin || '') !== CONFIG.ORDER_PIN) return { ok: false, needPin: true };
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const o = ordersSheet_();
    const sheet = o.sheet, col = o.col, tz = o.book.getSpreadsheetTimeZone();
    const parts = String(key).split('|'), id = parts[0], ship = parts.slice(1).join('|');
    if (!rows || !rows.length) throw new Error('No rows given for this order.');
    rows.forEach(function (r) {
      const nowId = clean_(sheet.getRange(r, col(H.id)).getDisplayValue());
      const nowShip = clean_(sheet.getRange(r, col(H.ship)).getDisplayValue());
      if (nowId !== id || nowShip !== ship) throw new Error('This order was changed in the sheet since you opened it. Go back to the list and open it again.');
    });
    const put = function (r, h, v) { const c = typeof h === 'number' ? h : col(h); if (c && v !== undefined) sheet.getRange(r, c).setValue(v); };
    const discountCol = o.head.findIndex(function (h) { return /^(special )?discount/i.test(h); }) + 1;
    const c = change || {};
    rows.forEach(function (r, k) {
      // Whole-order fields go on every row of the order.
      if (c.payment !== undefined) put(r, H.payment, c.payment);
      if (c.production !== undefined) put(r, H.production, c.production);
      if (c.delivery !== undefined) put(r, H.delivery, c.delivery);
      if (c.customer !== undefined) put(r, H.customer, clean_(c.customer));
      if (c.contact !== undefined) put(r, H.contact, clean_(c.contact));
      if (c.discount !== undefined && discountCol) { const pct = Math.max(0, Math.min(100, Number(c.discount) || 0)); put(r, discountCol, pct > 0 ? pct : ''); }
      if (c.shipDate !== undefined) put(r, H.override, c.shipDate ? Utilities.parseDate(c.shipDate, tz, 'yyyy-MM-dd') : '');
      // Delivery fee, address, notes and tracking live on the order's first row.
      if (k === 0) {
        if (c.fee !== undefined) put(r, H.fee, Number(c.fee) || 0);
        if (c.address !== undefined) put(r, H.address, clean_(c.address));
        if (c.notes !== undefined) put(r, H.notes, clean_(c.notes));
        if (c.tracking !== undefined) put(r, H.tracking, clean_(c.tracking));
      }
    });
    (c.lines || []).forEach(function (line) {
      if (rows.indexOf(line.row) < 0) return; // only rows of this order
      if (line.item !== undefined) put(line.row, H.item, line.item);
      Object.keys(line.pieces || {}).forEach(function (name) {
        if (!/^(Madeleine|Cookie)\s+/i.test(name) || !col(name)) return;
        const v = Number(line.pieces[name]) || 0;
        put(line.row, name, v > 0 ? v : '');
      });
    });
    SpreadsheetApp.flush();

    // A new ship date means a new ship day, so the order gets the next Order ID for that day.
    let newId = id;
    const shipCell = sheet.getRange(rows[0], col(H.ship));
    const newShipText = clean_(shipCell.getDisplayValue());
    if (newShipText !== ship) {
      const shipVal = shipCell.getValue();
      const dd = shipVal instanceof Date ? Utilities.formatDate(shipVal, tz, 'dd') : id.slice(0, 2);
      const first = ORDERS_HEADER_ROW + 1, n = sheet.getMaxRows() - ORDERS_HEADER_ROW;
      const ids = sheet.getRange(first, col(H.id), n, 1).getDisplayValues().map(function (r) { return r[0]; });
      const ships = sheet.getRange(first, col(H.ship), n, 1).getDisplayValues().map(function (r) { return clean_(r[0]); });
      let seq = 0;
      ids.forEach(function (x, i) {
        if (rows.indexOf(first + i) >= 0) return;
        if (x && ships[i] === newShipText && x.indexOf(dd) === 0) seq = Math.max(seq, Number(x.slice(dd.length)) || 0);
      });
      newId = dd + ('0' + (seq + 1)).slice(-2);
      rows.forEach(function (r) { sheet.getRange(r, col(H.id)).setNumberFormat('@').setValue(newId); });
      SpreadsheetApp.flush();
    }
    const total = col(H.total) ? sheet.getRange(rows[0], col(H.total)).getDisplayValue() : '';
    const checks = col(H.check) ? rows.map(function (r) { return sheet.getRange(r, col(H.check)).getDisplayValue(); }) : [];
    return { ok: true, id: newId, oldId: id, ship: newShipText, key: newId + '|' + newShipText, total: total, checks: checks };
  } catch (e) {
    return { ok: false, error: String(e && e.message ? e.message : e) };
  } finally {
    lock.releaseLock();
  }
}
