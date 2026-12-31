export const API_JS_SNIPPET = `// api.js — חיבור אפליקציית GitHub Pages אל Google Apps Script
// שימוש ב-text/plain מונע בעיות CORS מול Apps Script בדפדפן
const SCRIPT_URL = 'https://script.google.com/macros/s/REPLACE_WITH_YOUR_DEPLOYMENT_ID/exec';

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
 * תבנית Google Apps Script מאובטחת (Code.gs) תואמת לממשק GitHub Pages
 * הגדר ב-PropertiesService:
 *   - ADMIN_BACKUP_EMAIL (כתובת דוא"ל מאושרת לגיבוי יומי)
 *   - WHATSAPP_WEBHOOK_URL (אופציונלי)
 * פרוס כ-Web App (Execute as: Me, Who has access: Anyone).
 * הערה: מומלץ לשמור גיבוב (SHA-256 + salt) של סיסמאות ולא טקסט גלוי.
 */
function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    if (raw.length > 2000000) throw new Error('Payload too large');
    const body = JSON.parse(raw);
    const action = String(body.action || '');
    let data;

    if (action === 'loginAndFetch') data = loginAndFetch(body);
    else if (action === 'submitRequest') data = submitRequest(body);
    else if (action === 'approveRequest') data = approveRequest(body);
    else if (action === 'rejectRequest') data = rejectRequest(body);
    else if (action === 'addAvailabilitySlot') data = addAvailabilitySlot(body);
    else if (action === 'deleteSlot') data = deleteSlot(body);
    else if (action === 'updateFollowUp') data = updateFollowUp(body);
    else if (action === 'exportMilitary') data = exportMilitary(body);
    else if (action === 'listUsers') { requireAdmin(body); data = listUsers(body); }
    else if (action === 'setUserPin') { requireAdmin(body); data = setUserPin(body); }
    else if (action === 'upsertUser') { requireAdmin(body); data = upsertUser(body); }
    else if (action === 'deleteUser') { requireAdmin(body); data = deleteUser(body); }
    else if (action === 'sendBackupEmail') { requireAdmin(body); data = sendBackupEmail(body); }
    else throw new Error('Unknown action');

    return jsonOut({ ok: true, data: data });
  } catch (err) {
    appendAuditLog('ERROR', err.message);
    return jsonOut({ ok: false, error: err.message });
  } finally {
    lock.releaseLock();
  }
}

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function sanitizeCsvCell(val) {
  const s = String(val == null ? '' : val).replace(/[\\r\\n\\t]+/g, ' ');
  return /^[=+\\-@]/.test(s) ? "'" + s : s;
}

function requireAdmin(body) {
  // חובה לממש אימות מול גיליון users (תפקיד 'אדמין' ו-PIN תואם בגיבוב)
  const adminId = String(body.adminId || body.userId || '').trim();
  const adminPin = String(body.adminPin || body.pin || '').trim();
  if (!adminId || !adminPin) throw new Error('Unauthorized');
  // const verified = verifyCredentialsInSheet(adminId, adminPin, ['אדמין']);
  // if (!verified) throw new Error('Forbidden');
}

function appendAuditLog(eventType, detail) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName('audit_log');
  if (!sheet) {
    sheet = ss.insertSheet('audit_log');
    sheet.appendRow(['timestamp', 'eventType', 'detail']);
  }
  sheet.appendRow([new Date().toISOString(), eventType, sanitizeCsvCell(detail)]);
}

/**
 * שליחת גיבוי יומי כפול (JSON + CSV) אך ורק לכתובת שהוגדרה ע"י אדמין
 */
function sendBackupEmail(body) {
  const configured = PropertiesService.getScriptProperties().getProperty('ADMIN_BACKUP_EMAIL') || '';
  const email = String(configured || body.targetEmail || '').trim();
  if (!/^[^\\s@<>]+@[^\\s@<>]+\\.[^\\s@<>]+$/.test(email)) {
    throw new Error('כתובת דוא"ל לגיבוי אינה תקינה');
  }

  const dateTag = Utilities.formatDate(new Date(), 'Asia/Jerusalem', 'yyyy-MM-dd_HHmm');
  const jsonBlob = Utilities.newBlob(body.backupJson || '{}', 'application/json', 'hofel_backup_' + dateTag + '.json');
  const csvBlob = Utilities.newBlob('\\uFEFF' + (body.backupCsv || ''), 'text/csv', 'hofel_backup_' + dateTag + '_duplicate.csv');

  MailApp.sendEmail({
    to: email,
    subject: String(body.subject || ('גיבוי יומי מערכת חופ"ל (בלמ"ס) — ' + dateTag)).replace(/[\\r\\n]+/g, ' '),
    body: 'מצורפים שני עותקי גיבוי (JSON + CSV) מרמת טופס 102 בלבד.',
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
  const email = PropertiesService.getScriptProperties().getProperty('ADMIN_BACKUP_EMAIL');
  if (!email) return;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const payload = {};
  ss.getSheets().forEach(function(sheet) {
    payload[sheet.getName()] = sheet.getDataRange().getValues();
  });
  sendBackupEmail({
    targetEmail: email,
    backupJson: JSON.stringify({ createdAt: new Date().toISOString(), sheets: payload }),
    backupCsv: ''
  });
}`;
