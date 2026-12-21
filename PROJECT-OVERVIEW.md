# Just Us – אפיון וארכיטקטורה

אפליקציית Web זוגית פרטית (PWA) ליובל ושני: תכנון דייטים, הזמנות, הפתעות, התראות, צ'אט, מקומות, התאמות, יומן, זיכרונות ומשחקים.

## 1. ארכיטקטורה

```
┌────────────────────────────┐        ┌──────────────────────────────────────┐
│  React + Vite PWA (Netlify)│◄──────►│ Supabase                             │
│  - Supabase JS (anon key)  │  RLS   │  Postgres + RLS + RPC (SECURITY DEF.)│
│  - Realtime subscriptions  │◄──────►│  Realtime (notifications/messages/…) │
│  - Service Worker (push)   │        │  Storage (private buckets)           │
└─────────────┬──────────────┘        │  pg_cron ─ every minute ─┐           │
              │ POST /api/push-dispatch (JWT)                    │ pg_net    │
              ▼                                                  ▼           │
┌────────────────────────────┐   service role   ┌─────────────────────────┐  │
│ Netlify Function           │◄────────────────►│ notification_queue      │  │
│ push-dispatch (web-push)   │                  └─────────────────────────┘  │
└────────────────────────────┘                                               │
```

עקרונות:

- **כל ההרשאות נאכפות במסד הנתונים.** הלקוח מחזיק רק anon key. כל טבלה עם RLS; כל פעולה רגישה (תגובה להזמנה, חשיפת הפתעה, הצבעה) עוברת ב-RPC עם `SECURITY DEFINER` ובדיקות.
- **התראות נוצרות בשרת** (טריגרים ב-Postgres), לא בלקוח. לכן אי אפשר לזייף התראה או לדלג עליה.
- **הפתעות:** הפרטים הסודיים יושבים ב-`date_private_details`. לנמען אין SELECT ישיר על הטבלה. הנתונים מגיעים רק דרך `visible_dates()`, שמחזירה `NULL` בשדות מוסתרים עד מועד החשיפה. גם תמונת ההפתעה ב-Storage מוגנת בפונקציה `can_read_date_image()`.
- **הצבעות Match:** RLS מאפשר לקרוא רק הצבעות שלך. התאמה נוצרת בטריגר `SECURITY DEFINER` עם `UNIQUE(couple_id, place_id)`, וכך לא נוצרות התאמות כפולות.
- **Push:** כל התראה פנימית נכנסת ל-`notification_queue`. פונקציית Netlify `push-dispatch` שולפת רשומות עם `FOR UPDATE SKIP LOCKED`, בודקת העדפות ושעות שקטות ושולחת ב-VAPID. כשהלקוח מבצע פעולה הוא קורא לפונקציה מיד לשליחה מהירה, ו-pg_cron קורא לה בכל דקה כגיבוי ובשביל התזכורות.
- **תזכורות:** טבלת `reminders` עם `remind_at` מחושב ב-UTC. הרשומות נוצרות מחדש בכל אישור או שינוי מועד ונמחקות בביטול. `sent_at` ונעילת שורות מונעים שליחה כפולה.
- **זמנים:** כל הזמנים נשמרים כ-`timestamptz` (UTC) ומוצגים ב-`Asia/Jerusalem` עם `Intl`, כולל שעון קיץ וחורף.

## 2. מבנה הפרויקט

```
just-us/
├─ PROJECT-OVERVIEW.md, README.md, netlify.toml, .env.example
├─ supabase/
│  ├─ config.toml                       # enable_signup = false
│  └─ migrations/
│     ├─ 0001_schema.sql                # טבלאות, אינדקסים, constraints
│     ├─ 0002_security.sql              # helpers + RLS
│     ├─ 0003_logic.sql                 # RPC, טריגרים, התראות, הפתעות, התאמות
│     ├─ 0004_cron_storage_realtime.sql # pg_cron, pg_net, buckets, publication
├─ netlify/functions/push-dispatch.mts  # שליחת Web Push
├─ scripts/create-users.mjs             # יצירת יובל ושני (service role, סיסמאות מה-env/קלט)
├─ scripts/generate-vapid.mjs
├─ public/ (manifest, sw.js, icons, offline.html)
└─ src/
   ├─ lib/ (supabase, time, ics, push, storage, types, constants)
   ├─ hooks/ (useAuth, useNotifications, useSignedUrl, useCountdown, …)
   ├─ components/ (Layout, BottomNav, UI kit, DateCard, Hearts, Confetti, …)
   └─ pages/ (Login, Home, NewDate, DateDetails, Invitations, Notifications,
              Chat, Places, Match, Wheel, Calendar, Memories, MemoryDetail,
              Wishlist, Games, Us, Settings)
```

## 3. מסד נתונים

| טבלה | תיאור |
|---|---|
| profiles | פרופיל לכל משתמש (שם, מגדר לניסוח, תמונה) |
| couples / couple_members | המרחב הזוגי; כל ה-RLS מבוסס על `my_couple_id()` |
| places | מאגר מקומות משותף |
| place_votes | הצבעה אישית (yes/maybe/no). RLS: קריאה של ההצבעות שלך בלבד |
| matches | התאמות זוגיות, ייחודי לכל מקום |
| dates | נתוני דייט לא סודיים: כותרת, זמנים, סטטוס, יוצר, נמען, קוד לבוש, הפתעה, מצב חשיפה, רמזים |
| date_private_details | מקום, כתובת, סוג, תמונה, תקציב, קישורים, שדות מוסתרים |
| date_responses | היסטוריית תגובות (אישור/מועד חלופי/דחייה) |
| date_comments | שיחה לכל דייט |
| reminders | תזכורות מתוזמנות לכל משתמש |
| notifications | התראות אישיות |
| notification_queue | תור שליחת Push |
| messages / message_reactions | צ'אט זוגי ולבבות |
| reviews | דירוג אישי לכל דייט שהתקיים |
| memories / memory_photos | זיכרון משותף לכל דייט ותמונות |
| wishlist | רשימת חלומות |
| push_subscriptions | מנויי Push לכל מכשיר |
| user_settings | ערכת צבעים, סוגי התראות, שעות שקטות, תזכורות ברירת מחדל |
| couple_settings | תאריך תחילת הזוגיות, תמונה זוגית |
| special_events | ימי הולדת, ימי שנה, אירועים |
| custom_questions | שאלות ומשימות משלנו למשחקים |

## 4. מסכים

| נתיב | מסך |
|---|---|
| `/login` | בחירת יובל/שני, סיסמה, להישאר מחובר |
| `/` | בית: ברכה לפי שעה, הדייט הבא עם ספירה לאחור, גישה מהירה, הזמנות ממתינות, פעילות אחרונה |
| `/dates/new`, `/dates/:id/edit` | יצירה ועריכה, כולל תצוגה מקדימה ומצב הפתעה |
| `/dates/:id` | פרטי הדייט, תגובה, שיחה, ICS, ביטול, חשיפה, דירוג |
| `/invitations` | הזמנות שהתקבלו ושנשלחו |
| `/notifications` | מרכז התראות |
| `/chat` | צ'אט זוגי |
| `/places` | המקומות שלנו, סינון והוספה |
| `/match` | החלקה בסגנון Tinder |
| `/wheel` | גלגל ההחלטות |
| `/calendar` | יומן חודשי או רשימה |
| `/memories`, `/memories/:dateId` | Timeline, סטטיסטיקות, דירוג ותמונות |
| `/wishlist` | רשימת חלומות |
| `/games` | משחקים זוגיים |
| `/us` | "אנחנו": ספירת הזמן ביחד וגישה לכל השאר |
| `/settings` | פרופיל, סיסמה, ערכת צבעים, התראות, שעות שקטות |

## 5. תוכנית עבודה וסטטוס

| שלב | תוכן | סטטוס |
|---|---|---|
| 1 | תשתית, עיצוב, DB, התחברות, משתמשים, בית | ✅ |
| 2 | דייטים, הזמנות, תגובות, הפתעות, התראות פנימיות | ✅ |
| 3 | צ'אט, Realtime, PWA, Push, תזכורות | ✅ |
| 4 | מקומות, התאמות, גלגל, יומן | ✅ |
| 5 | זיכרונות, דירוגים, חלומות, משחקים, סטטיסטיקות | ✅ |
| 6 | בדיקות (tsc, build, הרצת המיגרציות על Postgres 16 מקומי), אבטחה, פריסה | ✅ (ראו "בדיקות" ב-README) |

## 6. מגבלות המסלולים החינמיים

- **Supabase Free:** פרויקט שלא היה בו שימוש במשך 7 ימים מושהה. שימוש יומיומי, או ה-cron שרץ בכל דקה, שומר אותו פעיל. בנפח של זוג אחד, 500MB של DB ו-1GB של Storage מספיקים. תמונות נדחסות בלקוח לפני ההעלאה (רוחב מקסימלי 1600px, JPEG).
- **Netlify Free:** 125 אלף הפעלות של Functions בחודש. cron של כל דקה הוא כ-43 אלף הפעלות בחודש, כך שנשאר מרווח גדול.
- **iOS:** Web Push עובד רק מ-iOS 16.4 ואילך, ורק אחרי "הוספה למסך הבית".
