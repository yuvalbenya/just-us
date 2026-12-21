# Just Us ❤️

אפליקציית Web זוגית פרטית (PWA) ליובל ושני, לתכנון דייטים, הזמנות, הפתעות, צ'אט, מקומות, התאמות, יומן, זיכרונות ומשחקים.

**סטאק:** React 18 + Vite + TypeScript, Tailwind CSS, Framer Motion, Lucide, Supabase (DB, Auth, Realtime, Storage, Cron), Netlify ו-Netlify Functions, ו-Web Push עם VAPID.
הארכיטקטורה המלאה מתוארת ב-[PROJECT-OVERVIEW.md](PROJECT-OVERVIEW.md).

---

## 1. הרצה מקומית

```bash
npm install
cp .env.example .env      # ממלאים לפחות VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY
npm run dev               # http://localhost:5173
```

ה-Service Worker נרשם רק ב-build של production (`npm run build && npm run preview`).

---

## 2. הקמת Supabase

1. פותחים פרויקט חדש ב-[supabase.com](https://supabase.com) (מסלול Free). ב-Region מומלץ לבחור Frankfurt או אזור קרוב אחר.
2. **מריצים את המיגרציות לפי הסדר** ב-SQL Editor, כל קובץ בנפרד:
   `0001_schema.sql` ← `0002_security.sql` ← `0003_logic.sql` ← `0004_cron_storage_realtime.sql` ← `0005_hardening.sql`
   לחלופין, עם ה-CLI: `supabase link --project-ref <ref>` ואז `supabase db push`.
3. **מכבים הרשמה ציבורית:** ב-Dashboard נכנסים ל-Authentication ← Sign In / Providers ומכבים את **Allow new users to sign up**. בנוסף, ב-Email מכבים את Confirm email (המשתמשים נוצרים מאומתים).
   גם אם מישהו יירשם איכשהו, ה-RLS לא יאפשר לו לקרוא שום דבר, כי כל הגישה מותנית בחברות במרחב הזוגי.
4. מעתיקים מ-Project Settings ← API את: `Project URL`, `anon public key`, `service_role key` (סודי!).

### יצירת שני המשתמשים

הסיסמאות לא נשמרות בקוד, ב-Git או במסד הנתונים. Supabase שומר רק hash. הסקריפט רץ **מהמחשב שלכם בלבד**:

**macOS / Linux:**
```bash
SUPABASE_URL=https://xxx.supabase.co SUPABASE_SERVICE_ROLE_KEY=... npm run create-users
```

**Windows PowerShell:**
```powershell
$env:SUPABASE_URL="https://xxx.supabase.co"; $env:SUPABASE_SERVICE_ROLE_KEY="..."; npm run create-users
```

הסקריפט מבקש להקליד את הסיסמה הראשונית של כל משתמש (הקלט מוסתר). אם הקלדה בעברית בטרמינל לא עובדת, אפשר להעביר את הסיסמאות דרך משתני הסביבה `YUVAL_PASSWORD` ו-`SHANI_PASSWORD` באותה שורה. אחרי זה מומלץ לסגור את הטרמינל.
הסקריפט יוצר את המשתמשים ב-Auth עם כתובות אימייל פנימיות (`yuval@justus.local`, `shani@justus.local`), את הפרופילים ואת המרחב הזוגי. אפשר להריץ אותו שוב בלי נזק.

> אם Supabase דוחה את הדומיין `.local`, מגדירים `YUVAL_EMAIL` ו-`SHANI_EMAIL` לכתובות אחרות, ואת **אותן** כתובות ב-`VITE_YUVAL_EMAIL` ו-`VITE_SHANI_EMAIL` ב-Netlify. לא נשלחים מיילים לכתובות האלה.

אחרי ההתחברות הראשונה כל אחד יכול לשנות סיסמה במסך **הגדרות ← אבטחה**.

**חלופה דרך ה-Dashboard:** ב-Authentication ← Users ← Add user יוצרים את שני המשתמשים עם Auto Confirm. אחר כך מריצים ב-SQL Editor (עם ה-UUID-ים מהטבלה):
```sql
insert into profiles(id, username, display_name, gender) values
  ('<yuval-uuid>', 'yuval', 'יובל', 'm'), ('<shani-uuid>', 'shani', 'שני', 'f');
with c as (insert into couples default values returning id)
insert into couple_members(couple_id, user_id)
select c.id, u from c, unnest(array['<yuval-uuid>'::uuid, '<shani-uuid>'::uuid]) u;
```

---

## 3. מפתחות VAPID ל-Push

```bash
npm run vapid
```
המפתח הציבורי נכנס ל-`VITE_VAPID_PUBLIC_KEY` ול-`VAPID_PUBLIC_KEY`. המפתח הפרטי נכנס **רק** ל-`VAPID_PRIVATE_KEY` ב-Netlify.

---

## 4. פריסה ל-Netlify

1. מחברים את ה-repository ב-Netlify (Add new site ← Import from Git). ה-build מוגדר ב-`netlify.toml`.
2. ב-Site configuration ← Environment variables מגדירים:

| משתנה | ערך | סודי? |
|---|---|---|
| `VITE_SUPABASE_URL` | Project URL | לא |
| `VITE_SUPABASE_ANON_KEY` | anon key | לא (מוגן ב-RLS) |
| `VITE_VAPID_PUBLIC_KEY` | VAPID public | לא |
| `VITE_YUVAL_EMAIL` / `VITE_SHANI_EMAIL` | רק אם שיניתם | לא |
| `SUPABASE_URL` | Project URL | – |
| `SUPABASE_SERVICE_ROLE_KEY` | service_role | **כן** |
| `VAPID_PUBLIC_KEY` | VAPID public | – |
| `VAPID_PRIVATE_KEY` | VAPID private | **כן** |
| `VAPID_SUBJECT` | `mailto:your@email` | – |
| `CRON_SECRET` | מחרוזת אקראית ארוכה | **כן** |

3. Deploy.

### הגדרת ה-Cron (תזכורות + Push)

מיגרציה 0004 כבר מתזמנת את `private.cron_tick()` לרוץ בכל דקה דרך pg_cron. הפונקציה מייצרת תזכורות, מסמנת דייטים שהסתיימו, חושפת הפתעות בזמן ושולחת ל-Netlify את מה שממתין בתור. נשאר רק להגיד לה לאן לפנות (מריצים ב-SQL Editor):

```sql
insert into private.app_config(key, value) values
  ('push_dispatch_url', 'https://<your-site>.netlify.app/.netlify/functions/push-dispatch'),
  ('cron_secret', '<אותו ערך כמו CRON_SECRET ב-Netlify>')
on conflict (key) do update set value = excluded.value;
```

בדיקה: `select * from cron.job;` וגם `select * from cron.job_run_details order by start_time desc limit 5;`
הפונקציה ב-Netlify נקראת רק כשבאמת יש משהו בתור, כדי לחסוך הפעלות.

---

## 5. בדיקת התראות

**אנדרואיד (Chrome):** נכנסים לאתר ומאשרים "התקנת אפליקציה", או בוחרים ⋮ ← הוספה למסך הבית. אחר כך נכנסים להגדרות ← התראות ← **הפעלה**, ולוחצים על "התראת בדיקה".

**אייפון (iOS 16.4 ומעלה):**
1. פותחים את האתר ב-**Safari** ולוחצים על שיתוף ← **הוספה למסך הבית**.
2. פותחים את Just Us **מהאייקון** (לא מ-Safari).
3. הגדרות ← התראות ← **הפעלה**, ומאשרים בחלון של iOS.
   באייפון אי אפשר לקבל Push מתוך Safari רגיל. האפליקציה מציגה הסבר כשצריך, ומסמנת את ההתראות כפעילות רק אחרי שניתנה הרשאה אמיתית ונוצר מנוי.

**בדיקה מקצה לקצה:** שני מתחברת במכשיר אחד ומפעילה התראות. יובל שולח הזמנה ממכשיר אחר. ההתראה אמורה להגיע תוך שניות, גם כשהאפליקציה של שני סגורה.
אם משהו לא עובד: ב-Netlify ← Functions ← push-dispatch ← Logs, ובטבלה `notification_queue` בעמודות `status` ו-`last_error`.

---

## 6. אבטחה

- **RLS על כל הטבלאות.** משתמש קורא רק את המרחב הזוגי שלו, את ההתראות האישיות שלו ואת ההצבעות שלו.
- **הפתעות:** הפרטים הסודיים נמצאים ב-`date_private_details`, ולנמען אין SELECT עליה. הנתונים מגיעים רק דרך `visible_dates()`, שמחזירה `NULL` בשדות מוסתרים עד מועד החשיפה. גם התמונה ב-Storage מוגנת ב-`can_read_date_image()`.
- **פעולות על דייטים** (יצירה, תגובה, ביטול, חשיפה) מתבצעות רק ב-RPC עם בדיקות תור והרשאה. לקוח שמנסה לקרוא ישירות ל-API לא יכול לעקוף אותן.
- **התראות נוצרות בטריגרים בשרת.** הלקוח לא יכול ליצור התראה.
- **הגנה משליחה חוזרת:** `client_request_id` (idempotency) ביצירת דייט, rate-limit בטריגרים, וכפתורים נחסמים בזמן שליחה.
- **Storage:** כל ה-buckets פרטיים, הקבצים זמינים רק דרך Signed URLs, ונתיבי הקבצים כוללים את `couple_id` ו-`user_id`.
- **Service Role** נמצא רק ב-Netlify Function. במצב "להישאר מחובר" נשמר רק טוקן ההתחברות, לא הסיסמה. בהתנתקות המנוי ל-Push במכשיר נמחק וה-Cache מתנקה.
- ה-Service Worker לא שומר ב-Cache תשובות מ-Supabase.

---

## 7. מגבלות המסלולים החינמיים

| שירות | מגבלה | איך מתמודדים |
|---|---|---|
| Supabase Free | פרויקט שלא היה בו שימוש במשך שבוע מושהה | ה-cron שרץ בכל דקה והשימוש היומיומי שומרים אותו פעיל. אם הוא מושהה, משחזרים בלחיצה ב-Dashboard |
| Supabase Storage | 1GB | תמונות נדחסות בדפדפן (1600px, JPEG) לפני ההעלאה |
| Supabase DB | 500MB | הרבה יותר ממה שזוג צריך. התור מתנקה אחרי 14 יום |
| Netlify Functions | 125 אלף הפעלות בחודש | הפונקציה נקראת רק כשיש משהו בתור |
| Web Push באייפון | רק iOS 16.4 ומעלה, ורק אחרי התקנה במסך הבית | מוסבר בתוך האפליקציה |

---

## 8. בדיקות שבוצעו

- `npm run build` (כולל `tsc`): עובר בלי שגיאות.
- הפונקציה `push-dispatch` עוברת בדיקת טיפוסים ו-bundle עם esbuild.
- **המיגרציות רצו על Postgres 16**, עם stubs ל-auth, storage, cron ו-net, ועבר תרחיש מלא:
  יובל שולח הזמנה ← לשני נוצרת התראה ← שני מאשרת ← ליובל נוצרת התראה ← נוצרות תזכורות לשניהם ← ה-cron שולח תזכורת ← דייט בהפתעה מוסתר משני עד "יום לפני" ונחשף אוטומטית ← הדייט מסומן כהתקיים ← דירוג, זיכרון וסטטיסטיקות.
  נבדק גם שמשתמש שלישי לא רואה כלום ולא יכול ליצור דייט, ששני לא רואה את ההצבעות של יובל, שנוצרת התאמה אחת בלבד גם אחרי שינוי הצבעה, שיובל לא יכול לערוך הודעה של שני, ושה-cron קורא לפונקציית ה-Push כשיש משהו בתור.

התרחיש לבדיקה ידנית אחרי הפריסה: יובל מתחבר ← שולח הזמנה ← שני מקבלת Push ורואה אותה בבית ← מאשרת (עם אנימציית לבבות) ← יובל מקבל Push ← הדייט מופיע בבית וביומן של שניהם ← מגיעות תזכורות ← אחרי הדייט מגיעה בקשה לדירוג ← מוסיפים דירוג ותמונות בזיכרונות.

---

## 9. מבנה הפרויקט

```
src/
  lib/         supabase, types, constants, time (Asia/Jerusalem), ics, push, storage, errors, gameBank
  context/     Auth, Dates (visible_dates + realtime), Notifications (realtime), Toast
  components/  ui kit, Layout + BottomNav, DateCard + Countdown, Effects (hearts/confetti), ImagePicker…
  pages/       Login, Home, NewDate, DateDetails, Invitations, Notifications, Chat, Places, Match,
               Wheel, Calendar, Memories, MemoryDetail, Wishlist, Games, Us, Settings
public/        manifest, sw.js, offline.html, icons
netlify/functions/push-dispatch.mts
supabase/migrations/0001–0004
scripts/       create-users.mjs, generate-vapid.mjs
```
