# מערכת תיאום ומעקב חופ״ל ופיקוד (בלמ״ס)

ממשק אינטרנט רספונסיבי (RTL בעברית) המיועד לפריסה ב-**GitHub Pages**, לחיבור ישיר מול **Google Apps Script (`Code.gs`)** ולתמיכה בתצורת **WhatsApp Webhook** דו-כיוונית ברמת סיווג בלמ״ס (טופס 102 בלבד).

## תצוגות לפי תפקיד
- **חייל**: הגשת בקשה למפגש חופ״ל (כולל בדיקת פרטיות בלמ״ס אוטומטית), מעקב אחר בקשות אישיות והפניות פעילות.
- **מפקד ישיר / מ״מ / מ״פ**: צפייה מסוננת היררכית בפקודים בלבד, אישור/דחייה של בקשות עם שיבוץ אוטומטי או בחירת סלוט, וריכוז תורים קבועים ויעד 14 יום.
- **חופ״ל**: ניהול יומן סלוטי זמינות, עדכון המשך טיפול/הפניות עם חישוב אוטומטי של יעדי **14 יום** ו-**48 שעות החזרת ממצאים**, שיבוץ ידני וייצוא סוף יום (`Copy-Ready` / `TSV` / `CSV` בקידוד UTF-8 עם BOM).
- **אחראי תורנויות**: תצוגה מצומצמת של תאריכים ושעות חסומים בלבד, ללא פרטי בקשה או הערות.

## פריסה ל-GitHub Pages
הפרויקט כולל `base: './'` ב-`vite.config.ts` ו-workflow מוכן ב-`.github/workflows/deploy.yml`:
1. העלה את הקוד למאגר ב-GitHub (ענף `main`).
2. היכנס ל-**Settings → Pages** ובחר מקור פריסה: **GitHub Actions**.
3. בכל דחיפה ל-`main`, האפליקציה תיבנה ותתפרסם אוטומטית.

## חיבור ל-Google Apps Script (`SCRIPT_URL`)
- **גרסה פעילה:** Version 2 (Dec 31, 2026, 8:15 PM)
- **Deployment ID:** `AKfycbyGwblWgDG0IYEfJ2IOVrusS9MOhexKuALE6DI1eLEDciS5ulnvWqiGWsrf5Wc7HrCH1g`
- **Web App URL:** `https://script.google.com/macros/s/AKfycbyGwblWgDG0IYEfJ2IOVrusS9MOhexKuALE6DI1eLEDciS5ulnvWqiGWsrf5Wc7HrCH1g/exec`

כל קריאת שרת מתבצעת ב-`POST` עם `Content-Type: text/plain;charset=utf-8` (למניעת שגיאות CORS מול Apps Script).
ניתן להגדיר או להחליף את הכתובת דרך כפתור **״חיבור שרת״** בחשבון אדמין, דרך `VITE_SCRIPT_URL` או דרך `window.HOFEL_CONFIG.scriptUrl`.
