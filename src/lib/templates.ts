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

// דוגמה לכניסת מפקד או חייל (בפורמט G#P#M#):
// const dashboard = await callBackend('loginAndFetch', { userId: 'G1P1M1-CMD', pin: '2222' });`;

export const WEBHOOK_INBOUND_SUBMIT = `{
  "action": "submitRequest",
  "soldierId": "G1P1M1-04",
  "channel": "WhatsApp",
  "requestType": "שגרה",
  "constraints": "פנוי אחה\\"צ"
}`;

export const WEBHOOK_INBOUND_APPROVE = `{
  "action": "approveRequest",
  "reqId": "REQ-104201"
}`;

export const WEBHOOK_OUTBOUND_SAMPLE = `{
  "targetId": "G1P1M1-CMD",
  "targetRole": "חופל",
  "type": "APPROVAL_NEEDED",
  "message": "בקשת מפגש חופ\\"ל (שגרה) מחייל G1P1M1-04. אילוצים: פנוי אחה\\"צ. לאישור אוטומטי השב: אשר REQ-104201"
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
    'userId', 'pin', 'role', 'unitCode', 'label', 'active', 'isProtected', 'updatedAt'
  ]);
  if (usersSheet.getLastRow() < 2) {
    var now = new Date().toISOString();
    usersSheet.appendRow(['oriyayo007', '140868', 'אדמין', 'ALL', 'בעלת החשבון (Admin מלא)', true, true, now]);
    for (var i = 1; i <= 10; i++) {
      var pad = (i < 10 ? '0' : '') + i;
      usersSheet.appendRow(['MEDIC-' + pad, '55' + pad, 'חופל', 'ALL', 'חופ"ל ' + i, true, false, now]);
    }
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

function findUser(userId) {
  var target = normKey(userId);
  var users = readObjects(SHEET_NAMES.users);
  for (var i = 0; i < users.length; i++) {
    if (normKey(users[i].userId) === target) return { user: users[i], rowIndex: i + 2 };
  }
  return null;
}

function requireUser(body, allowedRoles) {
  var uid = String(body.userId || body.adminId || '').trim();
  var pin = String(body.pin || body.adminPin || '').trim();
  var found = findUser(uid);
  if (!found) throw new Error('מזהה או קוד PIN שגויים.');
  var u = found.user;
  var active = (u.active === true || String(u.active).toLowerCase() === 'true' || u.active === '');
  if (!active) throw new Error('חשבון זה מושבת.');
  if (String(u.pin).trim() !== pin) throw new Error('מזהה או קוד PIN שגויים.');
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

function loginAndFetch(body) {
  var u = requireUser(body);
  var tracking = readObjects(SHEET_NAMES.tracking).filter(function(t) { return isInScope(u, t['מזהה_חייל']); });
  var blocked = tracking
    .filter(function(t) { return t['מועד_תור_קבוע'] && t['סטטוס_טיפול'] !== 'סגור'; })
    .map(function(t) {
      return { 'מזהה_חייל': t['מזהה_חייל'], 'מועד_תור_קבוע': t['מועד_תור_קבוע'], 'סטטוס_תורנויות': 'חסום לתורנות' };
    });

  if (u.role === 'אחראי_תורנויות') {
    return { role: u.role, requests: [], tracking: [], blockedDuties: blocked };
  }

  var requests = readObjects(SHEET_NAMES.requests).filter(function(r) { return isInScope(u, r['מזהה_חייל']); });
  var showSlots = ['אדמין', 'חופל', 'מפקד_ישיר', 'ממ', 'מפ'].indexOf(String(u.role)) !== -1;
  return {
    role: u.role,
    requests: requests,
    tracking: tracking,
    blockedDuties: blocked,
    slots: showSlots ? readObjects(SHEET_NAMES.slots) : undefined
  };
}

function listUsers(body) {
  requireAdmin(body);
  return readObjects(SHEET_NAMES.users).map(function(u) {
    u.active = (u.active === true || String(u.active).toLowerCase() === 'true' || u.active === '');
    u.isProtected = (u.isProtected === true || String(u.isProtected).toLowerCase() === 'true');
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
  var targetId = String(body.targetUserId || '').trim();
  var found = findUser(targetId);
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.users);
  var now = new Date().toISOString();
  if (found) {
    var isProt = (found.user.isProtected === true || String(found.user.isProtected).toLowerCase() === 'true');
    if (isProt && body.active === false) throw new Error('לא ניתן להשבית חשבון אדמין ראשי.');
    sheet.getRange(found.rowIndex, 3).setValue(body.role || found.user.role);
    sheet.getRange(found.rowIndex, 4).setValue(String(body.unitCode || 'ALL').toUpperCase());
    sheet.getRange(found.rowIndex, 5).setValue(body.label || found.user.label);
    sheet.getRange(found.rowIndex, 6).setValue(body.active !== false);
    if (body.newPin) sheet.getRange(found.rowIndex, 2).setValue(String(body.newPin).trim());
    sheet.getRange(found.rowIndex, 8).setValue(now);
    appendAuditLog('USER_MODIFIED', admin.userId + ' -> ' + targetId);
    return { updated: true };
  }
  if (!body.newPin || String(body.newPin).trim().length < 4) throw new Error('נדרש קוד PIN (4+ תווים).');
  sheet.appendRow([targetId, String(body.newPin).trim(), body.role || 'חייל', String(body.unitCode || 'ALL').toUpperCase(), body.label || targetId, true, false, now]);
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
  var soldierId = String(body.soldierId || caller.userId).trim().toUpperCase();
  var reqId = 'REQ-' + Math.floor(100000 + Math.random() * 899999);
  appendObject(SHEET_NAMES.requests, [
    'מזהה_בקשה', 'מזהה_חייל', 'תאריך_בקשה', 'ערוץ_קלט', 'סוג_בקשה', 'אילוצי_זמינות', 'סטטוס_אישור_מפקד', 'מזהה_סלוט_משובץ'
  ], {
    'מזהה_בקשה': reqId,
    'מזהה_חייל': soldierId,
    'תאריך_בקשה': new Date().toISOString(),
    'ערוץ_קלט': body.channel || 'WebForm',
    'סוג_בקשה': body.requestType || 'שגרה',
    'אילוצי_זמינות': String(body.constraints || 'ללא אילוצים').slice(0, 280),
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
  requireUser(body, ['אדמין', 'חופל']);
  var soldierId = String(body.soldierId || '').trim().toUpperCase();
  var status = body.status || 'מעקב_חופל';
  var appt = body.fixedAppointment ? new Date(body.fixedAppointment).toISOString() : '';
  var d14 = (status !== 'סגור' && !appt) ? new Date(Date.now() + 14 * 86400000).toISOString() : '';
  var d48 = (status !== 'סגור' && appt) ? new Date(new Date(appt).getTime() + 48 * 3600000).toISOString() : '';
  var now = new Date().toISOString();
  var rows = readObjects(SHEET_NAMES.tracking);
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.tracking);
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i]['מזהה_חייל']).toUpperCase() === soldierId) {
      sheet.getRange(i + 2, 2, 1, 7).setValues([[status, appt, body.urgency || 'רגילה', d14, d48, body.adminNote || '', now]]);
      return { updated: true };
    }
  }
  sheet.appendRow([soldierId, status, appt, body.urgency || 'רגילה', d14, d48, body.adminNote || '', now]);
  return { created: true };
}

function exportMilitary(body) {
  requireUser(body, ['אדמין', 'חופל']);
  var format = String(body.format || 'CSV').toUpperCase();
  var rows = readObjects(SHEET_NAMES.tracking);
  var headers = ['מזהה_חייל', 'סטטוס_טיפול', 'מועד_תור_קבוע', 'דרגת_דחיפות', 'יעד_גג_14_יום', 'יעד_החזרת_ממצאים_48_שעות', 'הערה_מנהלתית'];
  var sep = format === 'TSV' ? '\\t' : ',';
  var lines = [headers.join(sep)];
  rows.forEach(function(r) {
    lines.push(headers.map(function(h) { return '"' + sanitizeCsvCell(r[h]).replace(/"/g, '""') + '"'; }).join(sep));
  });
  return lines.join('\\n');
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
  ss.getSheets().forEach(function(s) { payload[s.getName()] = s.getDataRange().getValues(); });
  var dateTag = Utilities.formatDate(new Date(), 'Asia/Jerusalem', 'yyyy-MM-dd_HHmm');
  MailApp.sendEmail({
    to: email,
    subject: 'גיבוי יומי אוטומטי מערכת חופ"ל — ' + dateTag,
    body: 'גיבוי מלא של גיליונות המערכת.',
    attachments: [Utilities.newBlob(JSON.stringify(payload), 'application/json', 'hofel_backup_' + dateTag + '.json')]
  });
}`;
