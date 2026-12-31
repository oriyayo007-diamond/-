// api.js — חיבור אפליקציית GitHub Pages ל-Google Apps Script
// שימוש ב-text/plain מונע בעיות CORS מול Apps Script בדפדפן
export async function callBackend(scriptUrl, action, payload = {}) {
  const response = await fetch(scriptUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action, ...payload }),
  });
  const json = await response.json();
  if (!json.ok) throw new Error(json.error || 'שגיאת תקשורת');
  return json.data;
}
