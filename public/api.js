// api.js — חיבור אפליקציית GitHub Pages ל-Google Apps Script
// שימוש ב-text/plain מונע בעיות CORS מול Apps Script בדפדפן
export const DEFAULT_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbyGwblWgDG0IYEfJ2IOVrusS9MOhexKuALE6DI1eLEDciS5ulnvWqiGWsrf5Wc7HrCH1g/exec';

export async function callBackend(scriptUrl, action, payload = {}) {
  const targetUrl = scriptUrl || DEFAULT_SCRIPT_URL;
  const response = await fetch(targetUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action, ...payload }),
  });
  const json = await response.json();
  if (!json.ok) throw new Error(json.error || 'שגיאת תקשורת');
  return json.data;
}
