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
 * תבנית Google Apps Script (Code.gs) תואמת לממשק GitHub Pages
 * יש להגדיר PropertiesService: WHATSAPP_WEBHOOK_URL (אופציונלי)
 * ולפרוס כ-Web App (Execute as: Me, Who has access: Anyone).
 */
function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents || '{}');
    const action = body.action;
    let data;

    if (action === 'loginAndFetch') data = loginAndFetch(body);
    else if (action === 'submitRequest') data = submitRequest(body);
    else if (action === 'approveRequest') data = approveRequest(body);
    else if (action === 'addAvailabilitySlot') data = addAvailabilitySlot(body);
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
    return jsonOut({ ok: false, error: err.message });
  }
}

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function sendWhatsAppNotification(targetId, targetRole, type, message) {
  const url = PropertiesService.getScriptProperties().getProperty('WHATSAPP_WEBHOOK_URL');
  if (!url) return;
  UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify({ targetId, targetRole, type, message }),
    muteHttpExceptions: true
  });
}

/**
 * שליחת גיבוי יומי כפול (JSON + CSV) לדוא"ל שמוגדר ע"י האדמין (Chief Hopelet)
 */
function sendBackupEmail(body) {
  const email = String(body.targetEmail || PropertiesService.getScriptProperties().getProperty('ADMIN_BACKUP_EMAIL') || '').trim();
  if (!email) throw new Error('לא הוגדרה כתובת דוא"ל לגיבוי');

  const dateTag = Utilities.formatDate(new Date(), 'Asia/Jerusalem', 'yyyy-MM-dd_HHmm');
  const jsonBlob = Utilities.newBlob(body.backupJson || '{}', 'application/json', 'hofel_backup_' + dateTag + '.json');
  const csvBlob = Utilities.newBlob('\\uFEFF' + (body.backupCsv || ''), 'text/csv', 'hofel_backup_' + dateTag + '_duplicate.csv');

  MailApp.sendEmail({
    to: email,
    subject: body.subject || ('גיבוי יומי מערכת חופ"ל (בלמ"ס) — ' + dateTag),
    body: 'מצורפים שני עותקי גיבוי (JSON + CSV) מרמת טופס 102 בלבד.',
    attachments: [jsonBlob, csvBlob]
  });
  return { sentTo: email, at: new Date().toISOString() };
}

/**
 * הרץ פעם אחת מתוך עורך Apps Script להפעלת גיבוי יומי אוטומטי
 */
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
}

// הוסף כאן את הפונקציות התואמות ללשוניות הגיליון:
// users, requests, tracking, slots`;
