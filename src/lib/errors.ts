const MAP: Record<string, string> = {
  rate_limited: 'יותר מדי פעולות ברצף, נסו שוב בעוד רגע',
  invalid_start: 'מועד הדייט חייב להיות בעתיד',
  invalid_end: 'שעת הסיום חייבת להיות אחרי שעת ההתחלה',
  invalid_title: 'צריך לתת שם לדייט',
  not_your_turn: 'אין כרגע הזמנה שממתינה לתגובה שלך',
  not_editable: 'אי אפשר לבצע את הפעולה במצב הנוכחי של הדייט',
  not_authorized: 'אין הרשאה לפעולה הזו',
  not_found: 'לא מצאנו את מה שחיפשת',
  not_completed: 'אפשר להוסיף זיכרון רק אחרי שהדייט התקיים',
  date_passed: 'המועד כבר עבר, הציעו מועד חדש',
  invalid_place: 'המקום שנבחר לא קיים',
  'Invalid login credentials': 'הסיסמה שגויה, נסו שוב',
  'Failed to fetch': 'אין חיבור לאינטרנט',
}

export function heError(e: unknown): string {
  const err = e as { message?: string; hint?: string } | null
  if (err?.hint && /[\u0590-\u05FF]/.test(err.hint)) return err.hint
  const msg = err?.message ?? String(e)
  for (const [k, v] of Object.entries(MAP)) if (msg.includes(k)) return v
  if (msg.includes('violates check constraint')) return 'אחד הערכים שהוזנו לא תקין'
  if (msg.includes('Password should')) return 'הסיסמה חייבת להכיל לפחות 6 תווים'
  return 'משהו השתבש, נסו שוב'
}
