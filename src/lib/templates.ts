export const API_JS_SNIPPET = `// api.js — חיבור אפליקציית GitHub Pages אל Google Apps Script
// שימוש ב-text/plain מונע בעיות CORS מול Apps Script בדפדפן
const SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbyGwblWgDG0IYEfJ2IOVrusS9MOhexKuALE6DI1eLEDciS5ulnvWqiGWsrf5Wc7HrCH1g/exec';

async function callBackend(action, payload = {}) {
  const response = await fetch(SCRIPT_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action, ...payload }),
  });
  const json = await response.json();
  if (!json.ok) throw new Error(json.error || 'שגיאת תקשורת');
  return json.data;
}

// דוגמה לכניסת מפקד או חייל (פורמט גדוד+פלוגה+מחלקה+תפקיד):
// const dashboard = await callBackend('loginAndFetch', { userId: '121MM', pin: '3333' });`;

export const WEBHOOK_INBOUND_SUBMIT = `{
  "action": "submitRequest",
  "soldierId": "121-04",
  "channel": "WhatsApp",
  "requestType": "שגרה",
  "constraints": "פנוי אחה\\"צ"
}`;

export const WEBHOOK_INBOUND_APPROVE = `{
  "action": "approveRequest",
  "reqId": "REQ-104201"
}`;

export const WEBHOOK_OUTBOUND_SAMPLE = `{
  "targetId": "121C",
  "targetRole": "חופל",
  "type": "APPROVAL_NEEDED",
  "message": "בקשת מפגש חופ\\"ל (שגרה) מחייל 121-04. אילוצים: פנוי אחה\\"צ. לאישור אוטומטי השב: אשר REQ-104201"
}`;

export const GITHUB_ACTIONS_YAML = `name: Deploy to GitHub Pages
on:
  push:
    branches: ["main"]
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

jobs:
  build-and-deploy:
    environment:
      name: github-pages
      url: \${{ steps.deployment.outputs.page_url }}
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - uses: oven-sh/setup-bun@v2
      - name: Install dependencies
        run: |
          if [ -f package-lock.json ]; then
            npm ci
          elif [ -f bun.lock ] || [ -f bun.lockb ]; then
            bun install --frozen-lockfile || bun install
          else
            npm install --no-audit --no-fund --legacy-peer-deps
          fi
      - run: npm run build
      - uses: actions/configure-pages@v5
      - uses: actions/upload-pages-artifact@v3
        with:
          path: ./dist
      - id: deployment
        uses: actions/deploy-pages@v4`;

export const CODE_GS_REFERENCE = `/**
 * קוד מלא ומוכן להפעלה עבור Google Apps Script (Code.gs)
 * 1) הדבק הכל ב-Extensions -> Apps Script -> Code.gs ושמור (Ctrl+S)
 * 2) הרץ פעם אחת את הפונקציה initDatabase (אשר הרשאות פעם אחת)
 * 3) Deploy -> Manage deployments -> Edit -> Version: New version -> Deploy
 *    (Execute as: Me | Who has access: Anyone)
 */

var SHEET_NAMES = {
  users: 'users',
  requests: 'requests',
  tracking: 'tracking',
  slots: 'slots',
  audit: 'audit_log'
};

function doGet() {
  return jsonOut({ ok: true, service: 'hopelet-sheets-backend' });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    ensureSheets();
    var raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    if (raw.length > 2000000) throw new Error('Payload too large');
    var body = JSON.parse(raw);
    var action = String(body.action || '');
    var data;

    if (action === 'ping') data = { ok: true };
    else if (action === 'loginAndFetch') data = loginAndFetch(body);
    else if (action === 'submitRequest') data = submitRequest(body);
    else if (action === 'approveRequest') data = approveRequest(body);
    else if (action === 'rejectRequest') data = rejectRequest(body);
    else if (action === 'addAvailabilitySlot') data = addAvailabilitySlot(body);
    else if (action === 'deleteSlot') data = deleteSlot(body);
    else if (action === 'updateFollowUp') data = updateFollowUp(body);
    else if (action === 'exportMilitary') data = exportMilitary(body);
    else if (action === 'listUsers') data = listUsers(body);
    else if (action === 'setUserPin') data = setUserPin(body);
    else if (action === 'upsertUser') data = upsertUser(body);
    else if (action === 'deleteUser') data = deleteUser(body);
    else if (action === 'sendBackupEmail') data = sendBackupEmail(body);
    else if (action === 'syncCalendar') data = syncCalendar(body);
    else if (action === 'resetUnitData') data = resetUnitData(body);
    else throw new Error('Unknown action: ' + action);

    return jsonOut({ ok: true, data: data });
  } catch (err) {
    try { appendAuditLog('ERROR', err && err.message ? err.message : String(err)); } catch (_) {}
    return jsonOut({ ok: false, error: err && err.message ? err.message : String(err) });
  } finally {
    lock.releaseLock();
  }
}

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function initDatabase() {
  ensureSheets();
  appendAuditLog('INIT', 'Database initialized');
}

function getOrCreateSheet(name, headers) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.appendRow(headers);
  }
  return sheet;
}

function ensureSheets() {
  var usersSheet = getOrCreateSheet(SHEET_NAMES.users, [
    'userId', 'pin', 'role', 'unitCode', 'label', 'active', 'isProtected', 'updatedAt', 'initials'
  ]);
  if (usersSheet.getLastColumn() < 9) {
    usersSheet.getRange(1, 9).setValue('initials');
  }
  if (usersSheet.getLastRow() < 2) {
    var now = new Date().toISOString();
    usersSheet.appendRow(['oriyayo007', '140868', 'אדמין', 'ALL', 'בעלת החשבון (Admin מלא)', true, true, now, '']);
    usersSheet.appendRow(['12MP', '4444', 'מפ', '12', 'מ"פ גדוד 1, פלוגה 2', true, false, now, 'א.מ']);
    usersSheet.appendRow(['121MM', '3333', 'ממ', '121', 'מ"מ גדוד 1, פלוגה 2, מחלקה 1', true, false, now, 'נ.ש']);
    usersSheet.appendRow(['121C', '2222', 'מפקד_ישיר', '121', 'מפקד כיתה גדוד 1, פלוגה 2, מחלקה 1', true, false, now, 'ר.ב']);
    usersSheet.appendRow(['12H', '5501', 'חופל', '12', 'חופ"ל גדוד 1, פלוגה 2', true, false, now, 'ד.ל']);
    usersSheet.appendRow(['12T', '6666', 'אחראי_תורנויות', '12', 'משק תורנויות גדוד 1, פלוגה 2', true, false, now, 'ת.ג']);
  }
  getOrCreateSheet(SHEET_NAMES.requests, [
    'מזהה_בקשה', 'מזהה_חייל', 'תאריך_בקשה', 'ערוץ_קלט', 'סוג_בקשה', 'אילוצי_זמינות', 'סטטוס_אישור_מפקד', 'מזהה_סלוט_משובץ'
  ]);
  getOrCreateSheet(SHEET_NAMES.tracking, [
    'מזהה_חייל', 'סטטוס_טיפול', 'מועד_תור_קבוע', 'דרגת_דחיפות', 'יעד_גג_14_יום', 'יעד_החזרת_ממצאים_48_שעות', 'הערה_מנהלתית', 'עודכן_לאחרונה'
  ]);
  getOrCreateSheet(SHEET_NAMES.slots, [
    'id', 'date', 'startTime', 'endTime', 'status', 'assignedReqId', 'assignedSoldierId'
  ]);
  getOrCreateSheet(SHEET_NAMES.audit, ['timestamp', 'eventType', 'detail']);
}

function readObjects(sheetName) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() < 2) return [];
  var values = sheet.getDataRange().getValues();
  var headers = values[0];
  var rows = [];
  for (var i = 1; i < values.length; i++) {
    var obj = {};
    for (var j = 0; j < headers.length; j++) {
      var val = values[i][j];
      obj[String(headers[j])] = (val instanceof Date) ? val.toISOString() : val;
    }
    rows.push(obj);
  }
  return rows;
}

function appendObject(sheetName, headers, obj) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
  var row = headers.map(function(h) { return obj[h] === undefined || obj[h] === null ? '' : obj[h]; });
  sheet.appendRow(row);
}

function normKey(s) {
  return String(s || '').trim().toLowerCase().replace(/[\\s_-]+/g, '');
}

function sanitizeCsvCell(val) {
  var s = String(val == null ? '' : val).replace(/[\\r\\n\\t]+/g, ' ');
  return /^[=+\\-@]/.test(s) ? "'" + s : s;
}

function sanitizeInitials(raw) {
  return String(raw == null ? '' : raw).replace(/[\\u0000-\\u001F\\u007F\\s]+/g, '').trim();
}

function isValidInitials(raw) {
  var cleaned = sanitizeInitials(raw);
  if (!cleaned) return true;
  if (cleaned.length > 5) return false;
  return /^[\\u0590-\\u05FFA-Za-z."'׳״]{0,5}$/.test(cleaned);
}

function extractUnitPrefix(input) {
  var s = String(input || '').trim().toUpperCase();
  var m = s.match(/^([1-3][1-5]?[1-5]?)(?:MP|MM|C|H|T|-[A-Z0-9]+)?$/);
  if (m && m[1]) return m[1];
  var leg = s.match(/^G([1-3])(?:P([1-5]))?(?:M([1-5]))?(?:-[A-Z0-9]+)?$/);
  if (leg) return String(leg[1]) + (leg[2] || '') + (leg[3] || '');
  return '';
}

function matchesUnitScopeCode(candidate, targetUnitCode) {
  var tRaw = String(targetUnitCode || '').trim().toUpperCase();
  var cRaw = String(candidate || '').trim().toUpperCase();
  if (!tRaw || tRaw === 'ALL' || !cRaw || cRaw === 'ALL') return false;
  var tPrefix = extractUnitPrefix(tRaw);
  var cPrefix = extractUnitPrefix(cRaw);
  if (!tPrefix || !cPrefix) return false;
  return cPrefix === tPrefix || cPrefix.indexOf(tPrefix) === 0;
}

function findUser(userId) {
  var target = normKey(userId);
  var users = readObjects(SHEET_NAMES.users);
  for (var i = 0; i < users.length; i++) {
    if (normKey(users[i].userId) === target) return { user: users[i], rowIndex: i + 2 };
  }
  return null;
}

function safeEqual(a, b) {
  var sa = String(a == null ? '' : a);
  var sb = String(b == null ? '' : b);
  var len = Math.max(sa.length, sb.length);
  var diff = sa.length ^ sb.length;
  for (var i = 0; i < len; i++) {
    diff |= (sa.charCodeAt(i) || 0) ^ (sb.charCodeAt(i) || 0);
  }
  return diff === 0;
}

var VALID_ROLES = ['חייל', 'מפקד_ישיר', 'ממ', 'מפ', 'חופל', 'אחראי_תורנויות', 'אדמין'];
var VALID_REQ_TYPES = ['שגרה', 'מעקב', 'דחוף'];
var VALID_CHANNELS = ['WebForm', 'WhatsApp', 'ידני'];
var VALID_STATUSES = ['סגור', 'מעקב_חופל', 'רופא_יחידה', 'הפניה_חיצונית'];
var VALID_URGENCIES = ['רגילה', 'בינונית', 'דחופה'];

function requireUser(body, allowedRoles) {
  var uid = String(body.userId || body.adminId || '').trim();
  var pin = String(body.pin || body.adminPin || '').trim();
  var found = findUser(uid);
  if (!found) throw new Error('מזהה או קוד PIN שגויים.');
  var u = found.user;
  var active = (u.active === true || String(u.active).toLowerCase() === 'true' || u.active === '');
  if (!active) throw new Error('חשבון זה מושבת.');
  if (!safeEqual(String(u.pin).trim(), pin)) throw new Error('מזהה או קוד PIN שגויים.');
  if (allowedRoles && allowedRoles.indexOf(String(u.role)) === -1) {
    throw new Error('אין הרשאה לביצוע פעולה זו.');
  }
  return u;
}

function requireAdmin(body) {
  return requireUser(body, ['אדמין']);
}

function isInScope(viewer, soldierId) {
  var role = String(viewer.role);
  if (role === 'אדמין' || role === 'חופל') {
    var scope = String(viewer.unitCode || 'ALL').toUpperCase();
    if (!scope || scope === 'ALL') return true;
    return String(soldierId || '').toUpperCase().indexOf(scope) === 0;
  }
  if (role === 'חייל') return normKey(viewer.userId) === normKey(soldierId);
  var vScope = String(viewer.unitCode || '').toUpperCase();
  if (!vScope || vScope === 'ALL') return true;
  return String(soldierId || '').toUpperCase().indexOf(vScope) === 0;
}

function buildScopedInitialsMap(viewer) {
  var map = {};
  readObjects(SHEET_NAMES.users).forEach(function(usr) {
    var init = sanitizeInitials(usr.initials);
    if (!init) return;
    if (String(viewer.role) === 'אדמין' || normKey(viewer.userId) === normKey(usr.userId) || isInScope(viewer, usr.userId)) {
      map[String(usr.userId || '').trim().toUpperCase()] = init;
    }
  });
  return map;
}

function loginAndFetch(body) {
  var u = requireUser(body);
  var tracking = readObjects(SHEET_NAMES.tracking).filter(function(t) { return isInScope(u, t['מזהה_חייל']); });
  var blocked = tracking
    .filter(function(t) { return t['מועד_תור_קבוע'] && t['סטטוס_טיפול'] !== 'סגור'; })
    .map(function(t) {
      return { 'מזהה_חייל': t['מזהה_חייל'], 'מועד_תור_קבוע': t['מועד_תור_קבוע'], 'סטטוס_תורנויות': 'חסום לתורנות' };
    });
  var initialsMap = buildScopedInitialsMap(u);
  var ownInitials = sanitizeInitials(u.initials) || undefined;

  if (u.role === 'אחראי_תורנויות') {
    return { role: u.role, requests: [], tracking: [], blockedDuties: blocked, initials: ownInitials, initialsMap: initialsMap };
  }

  var requests = readObjects(SHEET_NAMES.requests).filter(function(r) { return isInScope(u, r['מזהה_חייל']); });
  var showSlots = ['אדמין', 'חופל', 'מפקד_ישיר', 'ממ', 'מפ'].indexOf(String(u.role)) !== -1;
  var safeSlots = showSlots ? readObjects(SHEET_NAMES.slots).map(function(s) {
    if (s.status === 'משובץ' && s.assignedSoldierId && !isInScope(u, s.assignedSoldierId)) {
      return { id: s.id, date: s.date, startTime: s.startTime, endTime: s.endTime, status: s.status };
    }
    return s;
  }) : undefined;
  return {
    role: u.role,
    requests: requests,
    tracking: tracking,
    blockedDuties: blocked,
    slots: safeSlots,
    initials: ownInitials,
    initialsMap: initialsMap
  };
}

function listUsers(body) {
  requireAdmin(body);
  return readObjects(SHEET_NAMES.users).map(function(u) {
    u.active = (u.active === true || String(u.active).toLowerCase() === 'true' || u.active === '');
    u.isProtected = (u.isProtected === true || String(u.isProtected).toLowerCase() === 'true');
    u.initials = sanitizeInitials(u.initials) || '';
    return u;
  });
}

function setUserPin(body) {
  var admin = requireAdmin(body);
  var found = findUser(body.targetUserId);
  if (!found) throw new Error('החשבון לא נמצא.');
  var newPin = String(body.newPin || '').trim();
  if (newPin.length < 4 || newPin.length > 24) throw new Error('קוד PIN חייב להכיל 4-24 תווים.');
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.users);
  sheet.getRange(found.rowIndex, 2).setValue(newPin);
  sheet.getRange(found.rowIndex, 8).setValue(new Date().toISOString());
  appendAuditLog('PIN_CHANGED', admin.userId + ' -> ' + found.user.userId);
  return { updated: true };
}

function upsertUser(body) {
  var admin = requireAdmin(body);
  var targetId = sanitizeCsvCell(String(body.targetUserId || '').trim()).slice(0, 64);
  if (!targetId) throw new Error('חסר מזהה משתמש.');
  var nextRole = String(body.role || 'חייל');
  if (VALID_ROLES.indexOf(nextRole) === -1) throw new Error('תפקיד אינו חוקי.');
  var found = findUser(targetId);
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.users);
  var now = new Date().toISOString();
  var reqActive = body.active !== false && String(body.active).toLowerCase() !== 'false';
  var hasInitials = body.initials !== undefined;
  var safeInitials = hasInitials ? sanitizeInitials(body.initials) : '';
  if (hasInitials && !isValidInitials(body.initials)) {
    throw new Error('ראשי תיבות מוגבלים לעד 5 תווים (אותיות, נקודה או גרשיים בלבד — ללא שם מלא).');
  }
  if (found) {
    var isProt = (found.user.isProtected === true || String(found.user.isProtected).toLowerCase() === 'true');
    if (isProt && !reqActive) throw new Error('לא ניתן להשבית חשבון אדמין ראשי.');
    if (isProt && nextRole !== 'אדמין') throw new Error('לא ניתן להסיר הרשאת אדמין מחשבון מוגן.');
    sheet.getRange(found.rowIndex, 3).setValue(nextRole);
    sheet.getRange(found.rowIndex, 4).setValue(sanitizeCsvCell(String(body.unitCode || 'ALL').toUpperCase()).slice(0, 24));
    sheet.getRange(found.rowIndex, 5).setValue(sanitizeCsvCell(body.label || found.user.label).slice(0, 80));
    sheet.getRange(found.rowIndex, 6).setValue(reqActive);
    if (body.newPin) {
      var updPin = String(body.newPin).trim();
      if (updPin.length < 4 || updPin.length > 24) throw new Error('קוד PIN חייב להכיל 4-24 תווים.');
      sheet.getRange(found.rowIndex, 2).setValue(updPin);
    }
    sheet.getRange(found.rowIndex, 8).setValue(now);
    if (hasInitials) {
      sheet.getRange(found.rowIndex, 9).setValue(sanitizeCsvCell(safeInitials));
    }
    appendAuditLog('USER_MODIFIED', admin.userId + ' -> ' + targetId);
    return { updated: true };
  }
  var createPin = String(body.newPin || '').trim();
  if (createPin.length < 4 || createPin.length > 24) throw new Error('נדרש קוד PIN (4-24 תווים).');
  sheet.appendRow([targetId, createPin, nextRole, sanitizeCsvCell(String(body.unitCode || 'ALL').toUpperCase()).slice(0, 24), sanitizeCsvCell(body.label || targetId).slice(0, 80), true, false, now, sanitizeCsvCell(safeInitials)]);
  appendAuditLog('USER_CREATED', admin.userId + ' -> ' + targetId);
  return { created: true };
}

function deleteUser(body) {
  var admin = requireAdmin(body);
  var found = findUser(body.targetUserId);
  if (!found) throw new Error('החשבון לא נמצא.');
  if (found.user.isProtected === true || String(found.user.isProtected).toLowerCase() === 'true') {
    throw new Error('לא ניתן למחוק חשבון אדמין ראשי.');
  }
  SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.users).deleteRow(found.rowIndex);
  appendAuditLog('USER_DELETED', admin.userId + ' -> ' + found.user.userId);
  return { deleted: true };
}

function submitRequest(body) {
  var caller = requireUser(body);
  var soldierId = sanitizeCsvCell(String(body.soldierId || caller.userId).trim().toUpperCase()).slice(0, 40);
  if (!soldierId) throw new Error('חסר מזהה חייל.');
  if (String(caller.role) === 'חייל' && normKey(caller.userId) !== normKey(soldierId)) {
    throw new Error('חייל רשאי להגיש בקשה עבור המזהה האישי שלו בלבד.');
  }
  var channel = VALID_CHANNELS.indexOf(String(body.channel || '')) !== -1 ? String(body.channel) : 'WebForm';
  var reqType = VALID_REQ_TYPES.indexOf(String(body.requestType || '')) !== -1 ? String(body.requestType) : 'שגרה';
  var constraints = sanitizeCsvCell(String(body.constraints || 'ללא אילוצים').slice(0, 280));
  var reqId = 'REQ-' + Math.floor(100000 + Math.random() * 899999);
  appendObject(SHEET_NAMES.requests, [
    'מזהה_בקשה', 'מזהה_חייל', 'תאריך_בקשה', 'ערוץ_קלט', 'סוג_בקשה', 'אילוצי_זמינות', 'סטטוס_אישור_מפקד', 'מזהה_סלוט_משובץ'
  ], {
    'מזהה_בקשה': reqId,
    'מזהה_חייל': soldierId,
    'תאריך_בקשה': new Date().toISOString(),
    'ערוץ_קלט': channel,
    'סוג_בקשה': reqType,
    'אילוצי_זמינות': constraints,
    'סטטוס_אישור_מפקד': 'ממתין',
    'מזהה_סלוט_משובץ': ''
  });
  return { reqId: reqId };
}

function approveRequest(body) {
  var caller = requireUser(body, ['אדמין', 'חופל', 'מפקד_ישיר', 'ממ', 'מפ']);
  var reqs = readObjects(SHEET_NAMES.requests);
  var idx = -1;
  for (var i = 0; i < reqs.length; i++) {
    if (String(reqs[i]['מזהה_בקשה']) === String(body.reqId)) { idx = i; break; }
  }
  if (idx === -1) throw new Error('הבקשה לא נמצאה.');
  if (String(reqs[idx]['סטטוס_אישור_מפקד']) !== 'ממתין') throw new Error('לא ניתן לאשר בקשה שכבר טופלה.');
  if (!isInScope(caller, reqs[idx]['מזהה_חייל'])) throw new Error('אין הרשאה לבקשה זו.');

  var slots = readObjects(SHEET_NAMES.slots);
  var slotIdx = -1;
  for (var j = 0; j < slots.length; j++) {
    if (slots[j].status === 'פנוי' && (!body.slotId || slots[j].id === body.slotId)) { slotIdx = j; break; }
  }
  if (slotIdx === -1) throw new Error('אין סלוט פנוי לשיבוץ.');

  var reqSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.requests);
  var slotSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.slots);
  reqSheet.getRange(idx + 2, 7).setValue('אושר');
  reqSheet.getRange(idx + 2, 8).setValue(slots[slotIdx].id);
  slotSheet.getRange(slotIdx + 2, 5).setValue('משובץ');
  slotSheet.getRange(slotIdx + 2, 6).setValue(reqs[idx]['מזהה_בקשה']);
  slotSheet.getRange(slotIdx + 2, 7).setValue(reqs[idx]['מזהה_חייל']);
  return { slotDate: slots[slotIdx].date, slotTime: slots[slotIdx].startTime };
}

function rejectRequest(body) {
  var caller = requireUser(body, ['אדמין', 'חופל', 'מפקד_ישיר', 'ממ', 'מפ']);
  var reqs = readObjects(SHEET_NAMES.requests);
  for (var i = 0; i < reqs.length; i++) {
    if (String(reqs[i]['מזהה_בקשה']) === String(body.reqId)) {
      if (String(reqs[i]['סטטוס_אישור_מפקד']) !== 'ממתין') throw new Error('לא ניתן לדחות בקשה שכבר טופלה.');
      if (!isInScope(caller, reqs[i]['מזהה_חייל'])) throw new Error('אין הרשאה לבקשה זו.');
      SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.requests).getRange(i + 2, 7).setValue('נדחה');
      return { rejected: true };
    }
  }
  throw new Error('הבקשה לא נמצאה.');
}

function addAvailabilitySlot(body) {
  requireUser(body, ['אדמין', 'חופל']);
  var slots = readObjects(SHEET_NAMES.slots);
  var id = 'SLT-' + ('00' + (slots.length + 1)).slice(-2);
  appendObject(SHEET_NAMES.slots, ['id', 'date', 'startTime', 'endTime', 'status', 'assignedReqId', 'assignedSoldierId'], {
    id: id, date: body.date, startTime: body.startTime, endTime: body.endTime, status: 'פנוי'
  });
  return { id: id };
}

function deleteSlot(body) {
  requireUser(body, ['אדמין', 'חופל']);
  var slots = readObjects(SHEET_NAMES.slots);
  for (var i = 0; i < slots.length; i++) {
    if (slots[i].id === body.slotId && slots[i].status === 'פנוי') {
      SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.slots).deleteRow(i + 2);
      return { deleted: true };
    }
  }
  throw new Error('לא ניתן למחוק סלוט משובץ או חסר.');
}

function updateFollowUp(body) {
  var caller = requireUser(body, ['אדמין', 'חופל']);
  var soldierId = sanitizeCsvCell(String(body.soldierId || '').trim().toUpperCase()).slice(0, 40);
  if (!soldierId) throw new Error('חסר מזהה חייל.');
  if (!isInScope(caller, soldierId)) throw new Error('אין הרשאה לעדכן חייל מחוץ למסגרת שלך.');
  var status = VALID_STATUSES.indexOf(String(body.status || '')) !== -1 ? String(body.status) : 'מעקב_חופל';
  var urgency = VALID_URGENCIES.indexOf(String(body.urgency || '')) !== -1 ? String(body.urgency) : 'רגילה';
  var appt = body.fixedAppointment ? new Date(body.fixedAppointment).toISOString() : '';
  var d14 = (status !== 'סגור' && !appt) ? new Date(Date.now() + 14 * 86400000).toISOString() : '';
  var d48 = (status !== 'סגור' && appt) ? new Date(new Date(appt).getTime() + 48 * 3600000).toISOString() : '';
  var safeNote = sanitizeCsvCell(String(body.adminNote || '').slice(0, 280));
  var now = new Date().toISOString();
  var rows = readObjects(SHEET_NAMES.tracking);
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.tracking);
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i]['מזהה_חייל']).toUpperCase() === soldierId) {
      sheet.getRange(i + 2, 2, 1, 7).setValues([[status, appt, urgency, d14, d48, safeNote, now]]);
      return { updated: true };
    }
  }
  sheet.appendRow([soldierId, status, appt, urgency, d14, d48, safeNote, now]);
  return { created: true };
}

function exportMilitary(body) {
  var caller = requireUser(body, ['אדמין', 'חופל']);
  var format = String(body.format || 'CSV').toUpperCase();
  var initialsMap = buildScopedInitialsMap(caller);
  var rows = readObjects(SHEET_NAMES.tracking).filter(function(r) { return isInScope(caller, r['מזהה_חייל']); });
  var headers = ['מזהה_חייל', 'ראשי_תיבות', 'סטטוס_טיפול', 'מועד_תור_קבוע', 'דרגת_דחיפות', 'יעד_גג_14_יום', 'יעד_החזרת_ממצאים_48_שעות', 'הערה_מנהלתית'];
  var sep = format === 'TSV' ? '\\t' : ',';
  var lines = [headers.join(sep)];
  rows.forEach(function(r) {
    var enriched = {
      'מזהה_חייל': r['מזהה_חייל'],
      'ראשי_תיבות': initialsMap[String(r['מזהה_חייל'] || '').trim().toUpperCase()] || '',
      'סטטוס_טיפול': r['סטטוס_טיפול'],
      'מועד_תור_קבוע': r['מועד_תור_קבוע'],
      'דרגת_דחיפות': r['דרגת_דחיפות'],
      'יעד_גג_14_יום': r['יעד_גג_14_יום'],
      'יעד_החזרת_ממצאים_48_שעות': r['יעד_החזרת_ממצאים_48_שעות'],
      'הערה_מנהלתית': r['הערה_מנהלתית']
    };
    lines.push(headers.map(function(h) { return '"' + sanitizeCsvCell(enriched[h]).replace(/"/g, '""') + '"'; }).join(sep));
  });
  return (format === 'CSV' ? '\\uFEFF' : '') + lines.join('\\n');
}

function generatePin6() {
  var s = '';
  for (var i = 0; i < 6; i++) s += String(Math.floor(Math.random() * 10));
  return s;
}

function resetUnitData(body) {
  var admin = requireAdmin(body);
  var rawUnit = String(body.unitCode || '').trim().toUpperCase();
  var confirmUnit = String(body.confirmUnitCode || '').trim().toUpperCase();
  if (!rawUnit || rawUnit === 'ALL' || !extractUnitPrefix(rawUnit)) {
    throw new Error('יש לבחור מסגרת ספציפית תקינה (לא ALL).');
  }
  if (confirmUnit !== rawUnit) {
    throw new Error('לאימות האיפוס יש להקליד בדיוק את קוד המסגרת (' + rawUnit + ').');
  }
  var soldierAction = (body.soldierAction === 'delete' || body.soldierAction === 'disable')
    ? body.soldierAction
    : 'reset_pins';

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var deletedRequests = 0;
  var deletedTracking = 0;
  var releasedSlots = 0;
  var affectedUsers = 0;
  var protectedSkipped = 0;
  var now = new Date().toISOString();

  // Delete matching requests bottom-to-top
  var reqSheet = ss.getSheetByName(SHEET_NAMES.requests);
  var reqRows = readObjects(SHEET_NAMES.requests);
  for (var ri = reqRows.length - 1; ri >= 0; ri--) {
    if (matchesUnitScopeCode(reqRows[ri]['מזהה_חייל'], rawUnit)) {
      reqSheet.deleteRow(ri + 2);
      deletedRequests++;
    }
  }

  // Delete matching tracking rows bottom-to-top
  var trackSheet = ss.getSheetByName(SHEET_NAMES.tracking);
  var trackRows = readObjects(SHEET_NAMES.tracking);
  for (var ti = trackRows.length - 1; ti >= 0; ti--) {
    if (matchesUnitScopeCode(trackRows[ti]['מזהה_חייל'], rawUnit)) {
      trackSheet.deleteRow(ti + 2);
      deletedTracking++;
    }
  }

  // Release assigned slots belonging to this unit
  var slotSheet = ss.getSheetByName(SHEET_NAMES.slots);
  var slotRows = readObjects(SHEET_NAMES.slots);
  for (var si = 0; si < slotRows.length; si++) {
    if (slotRows[si].status === 'משובץ' && matchesUnitScopeCode(slotRows[si].assignedSoldierId, rawUnit)) {
      slotSheet.getRange(si + 2, 5, 1, 3).setValues([['פנוי', '', '']]);
      releasedSlots++;
    }
  }

  // Handle soldier accounts bottom-to-top (never touch protected or admin)
  var userSheet = ss.getSheetByName(SHEET_NAMES.users);
  var userRows = readObjects(SHEET_NAMES.users);
  for (var ui = userRows.length - 1; ui >= 0; ui--) {
    var usr = userRows[ui];
    var inUnit = matchesUnitScopeCode(usr.unitCode, rawUnit) || matchesUnitScopeCode(usr.userId, rawUnit);
    if (!inUnit) continue;
    var isProt = (usr.isProtected === true || String(usr.isProtected).toLowerCase() === 'true');
    if (isProt || String(usr.role) === 'אדמין') {
      protectedSkipped++;
      continue;
    }
    if (String(usr.role) !== 'חייל') continue;

    if (soldierAction === 'delete') {
      userSheet.deleteRow(ui + 2);
      affectedUsers++;
    } else if (soldierAction === 'disable') {
      userSheet.getRange(ui + 2, 6).setValue(false);
      userSheet.getRange(ui + 2, 8).setValue(now);
      affectedUsers++;
    } else {
      userSheet.getRange(ui + 2, 2).setValue(generatePin6());
      userSheet.getRange(ui + 2, 6).setValue(true);
      userSheet.getRange(ui + 2, 8).setValue(now);
      userSheet.getRange(ui + 2, 9).setValue('');
      affectedUsers++;
    }
  }

  appendAuditLog(
    'UNIT_RESET',
    admin.userId + ' unit=' + rawUnit + ' req=' + deletedRequests + ' trk=' + deletedTracking + ' slots=' + releasedSlots + ' soldiers=' + affectedUsers + ' (' + soldierAction + ')'
  );

  return {
    unitCode: rawUnit,
    deletedRequests: deletedRequests,
    deletedTracking: deletedTracking,
    releasedSlots: releasedSlots,
    affectedUsers: affectedUsers,
    protectedSkipped: protectedSkipped,
    soldierAction: soldierAction
  };
}

function appendAuditLog(eventType, detail) {
  var sheet = getOrCreateSheet(SHEET_NAMES.audit, ['timestamp', 'eventType', 'detail']);
  sheet.appendRow([new Date().toISOString(), eventType, sanitizeCsvCell(detail)]);
}

function sendBackupEmail(body) {
  requireAdmin(body);
  var configured = PropertiesService.getScriptProperties().getProperty('ADMIN_BACKUP_EMAIL') || '';
  var email = String(configured || body.targetEmail || '').trim();
  if (!/^[^\\s@<>]+@[^\\s@<>]+\\.[^\\s@<>]+$/.test(email)) throw new Error('כתובת דוא"ל לגיבוי אינה תקינה');
  var dateTag = Utilities.formatDate(new Date(), 'Asia/Jerusalem', 'yyyy-MM-dd_HHmm');
  var jsonBlob = Utilities.newBlob(body.backupJson || '{}', 'application/json', 'hofel_backup_' + dateTag + '.json');
  var csvBlob = Utilities.newBlob('\\uFEFF' + (body.backupCsv || ''), 'text/csv', 'hofel_backup_' + dateTag + '_duplicate.csv');
  MailApp.sendEmail({
    to: email,
    subject: String(body.subject || ('גיבוי יומי מערכת חופ"ל — ' + dateTag)).replace(/[\\r\\n]+/g, ' '),
    body: 'מצורפים שני עותקי גיבוי (JSON + CSV).',
    attachments: [jsonBlob, csvBlob]
  });
  appendAuditLog('BACKUP_EMAIL_SENT', email);
  return { sentTo: email, at: new Date().toISOString() };
}

function setupDailyBackupTrigger() {
  ScriptApp.getProjectTriggers()
    .filter(function(t) { return t.getHandlerFunction() === 'runScheduledDailyBackup'; })
    .forEach(function(t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('runScheduledDailyBackup').timeBased().everyDays(1).atHour(22).create();
}

function runScheduledDailyBackup() {
  var email = PropertiesService.getScriptProperties().getProperty('ADMIN_BACKUP_EMAIL');
  if (!email) return;
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var payload = {};
  ss.getSheets().forEach(function(s) {
    var name = s.getName();
    var vals = s.getDataRange().getValues();
    if (name === SHEET_NAMES.users && vals.length > 1) {
      var headers = vals[0];
      var pinIdx = headers.indexOf('pin');
      if (pinIdx !== -1) {
        vals = vals.map(function(row, idx) {
          if (idx === 0) return row;
          var copy = row.slice();
          copy[pinIdx] = '[REDACTED]';
          return copy;
        });
      }
    }
    payload[name] = vals;
  });
  var dateTag = Utilities.formatDate(new Date(), 'Asia/Jerusalem', 'yyyy-MM-dd_HHmm');
  MailApp.sendEmail({
    to: email,
    subject: 'גיבוי יומי אוטומטי מערכת חופ"ל — ' + dateTag,
    body: 'גיבוי מלא של גיליונות המערכת (קודי PIN הוסתרו מטעמי אבטחה).',
    attachments: [Utilities.newBlob(JSON.stringify(payload), 'application/json', 'hofel_backup_' + dateTag + '.json')]
  });
}

/**
 * ===== סנכרון אוטומטי ל-Google Calendar (CalendarApp) =====
 * להפעלה חד-פעמית: הרץ setupAutoCalendarSyncTrigger() מתוך Apps Script ואשר הרשאת Calendar.
 */
function getOrCreateHopeletCalendar() {
  var props = PropertiesService.getScriptProperties();
  var calId = props.getProperty('HOFEL_CALENDAR_ID');
  if (calId) {
    var existing = CalendarApp.getCalendarById(calId);
    if (existing) return existing;
  }
  var calName = 'יומן חופ״לת (בלמ״ס)';
  var created = CalendarApp.createCalendar(calName, { timeZone: 'Asia/Jerusalem' });
  props.setProperty('HOFEL_CALENDAR_ID', created.getId());
  return created;
}

function parseEventDateRange(ev) {
  if (!ev || !/^\\d{4}-\\d{2}-\\d{2}$/.test(String(ev.date || ''))) return null;
  var dParts = String(ev.date).split('-').map(Number);
  if (ev.allDay) {
    return { allDay: true, start: new Date(dParts[0], dParts[1] - 1, dParts[2]) };
  }
  var sParts = String(ev.startTime || '09:00').split(':').map(Number);
  var eParts = String(ev.endTime || '').split(':').map(Number);
  var start = new Date(dParts[0], dParts[1] - 1, dParts[2], sParts[0] || 9, sParts[1] || 0, 0);
  var end = (eParts.length === 2 && !isNaN(eParts[0]))
    ? new Date(dParts[0], dParts[1] - 1, dParts[2], eParts[0], eParts[1] || 0, 0)
    : new Date(start.getTime() + 30 * 60000);
  if (end.getTime() <= start.getTime()) end = new Date(start.getTime() + 30 * 60000);
  return { allDay: false, start: start, end: end };
}

function syncEventsArrayToCalendar(events) {
  var cal = getOrCreateHopeletCalendar();
  var windowStart = new Date(Date.now() - 30 * 86400000);
  var windowEnd = new Date(Date.now() + 180 * 86400000);
  var existingEvents = cal.getEvents(windowStart, windowEnd);
  var byTag = {};
  existingEvents.forEach(function(e) {
    var desc = e.getDescription() || '';
    var m = desc.match(/\\[HOFEL:([^\\]]+)\\]/);
    if (m && m[1]) byTag[m[1]] = e;
  });

  var created = 0;
  var updated = 0;
  var seen = {};

  (events || []).forEach(function(ev) {
    if (!ev || !ev.uid || !ev.title) return;
    var uid = String(ev.uid).replace(/[^A-Za-z0-9_.-]/g, '');
    if (!uid) return;
    var range = parseEventDateRange(ev);
    if (!range) return;
    seen[uid] = true;
    var tag = '[HOFEL:' + uid + ']';
    var desc = [String(ev.description || ''), tag].filter(Boolean).join('\\n');
    var loc = String(ev.location || '');
    var prev = byTag[uid];

    if (prev) {
      prev.setTitle(String(ev.title));
      prev.setDescription(desc);
      if (loc) prev.setLocation(loc);
      if (range.allDay) prev.setAllDayDate(range.start);
      else prev.setTime(range.start, range.end);
      updated++;
    } else {
      var opts = { description: desc, location: loc };
      if (range.allDay) cal.createAllDayEvent(String(ev.title), range.start, opts);
      else cal.createEvent(String(ev.title), range.start, range.end, opts);
      created++;
    }
  });

  return {
    calendarId: cal.getId(),
    calendarName: cal.getName(),
    synced: created + updated,
    created: created,
    updated: updated,
    at: new Date().toISOString()
  };
}

function syncCalendar(body) {
  var caller = requireUser(body, ['אדמין', 'חופל', 'מפקד_ישיר', 'ממ', 'מפ']);
  var events = Array.isArray(body.events) ? body.events.slice(0, 250) : [];
  var result = syncEventsArrayToCalendar(events);
  appendAuditLog('CALENDAR_SYNC', caller.userId + ' -> ' + result.synced + ' events');
  return result;
}

function setupAutoCalendarSyncTrigger() {
  ScriptApp.getProjectTriggers()
    .filter(function(t) { return t.getHandlerFunction() === 'runScheduledCalendarSync'; })
    .forEach(function(t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('runScheduledCalendarSync').timeBased().everyHours(1).create();
  runScheduledCalendarSync();
}

function runScheduledCalendarSync() {
  ensureSheets();
  var events = [];
  readObjects(SHEET_NAMES.slots).forEach(function(s) {
    if (!s.date) return;
    events.push({
      uid: 'slot-' + s.id,
      title: s.status === 'פנוי' ? ('סלוט יחידה פנוי (' + s.id + ')') : ('תור חופ״ל משובץ · ' + (s.assignedSoldierId || 'חייל')),
      date: String(s.date).slice(0, 10),
      startTime: String(s.startTime || '09:00'),
      endTime: String(s.endTime || '09:30'),
      location: 'חופ״ל',
      description: 'מזהה סלוט: ' + s.id
    });
  });
  readObjects(SHEET_NAMES.tracking).forEach(function(t) {
    if (String(t['סטטוס_טיפול']) === 'סגור') return;
    if (t['מועד_תור_קבוע']) {
      var d = new Date(t['מועד_תור_קבוע']);
      if (!isNaN(d.getTime())) {
        var ymd = Utilities.formatDate(d, 'Asia/Jerusalem', 'yyyy-MM-dd');
        var hm = Utilities.formatDate(d, 'Asia/Jerusalem', 'HH:mm');
        events.push({
          uid: 'appt-' + t['מזהה_חייל'] + '-' + ymd,
          title: 'תור קבוע · ' + t['מזהה_חייל'],
          date: ymd,
          startTime: hm,
          location: 'חופ״ל',
          description: 'הערה מנהלתית: ' + String(t['הערה_מנהלתית'] || '')
        });
      }
    }
  });
  syncEventsArrayToCalendar(events);
}`;
