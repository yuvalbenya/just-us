import {
  UtensilsCrossed, Wine, Clapperboard, Sparkles, BedDouble, Music, KeyRound, Dice5, Home, TreePine, Ticket, Heart,
  Soup, Fish, Pizza, Beef, ChefHat, Coffee, Croissant, Martini, Flower2, Hotel, FerrisWheel, MapPin,
  type LucideIcon,
} from 'lucide-react'
import type { ActivityType, DateStatus, NotificationType, PlaceCategory, RevealMode, HiddenField, WishCategory, GameKey } from './types'

export const ACTIVITIES: { key: ActivityType; label: string; icon: LucideIcon }[] = [
  { key: 'restaurant', label: 'מסעדה', icon: UtensilsCrossed },
  { key: 'bar', label: 'בר', icon: Wine },
  { key: 'movie', label: 'סרט', icon: Clapperboard },
  { key: 'spa', label: 'ספא', icon: Sparkles },
  { key: 'hotel', label: 'מלון או צימר', icon: BedDouble },
  { key: 'show', label: 'הופעה', icon: Music },
  { key: 'escape_room', label: 'חדר בריחה', icon: KeyRound },
  { key: 'game', label: 'משחק זוגי', icon: Dice5 },
  { key: 'home', label: 'ערב בבית', icon: Home },
  { key: 'picnic', label: 'פיקניק', icon: TreePine },
  { key: 'attraction', label: 'אטרקציה', icon: Ticket },
  { key: 'other', label: 'אחר', icon: Heart },
]
export const activityOf = (k: ActivityType | null | undefined) => ACTIVITIES.find((a) => a.key === k)

export const PLACE_CATEGORIES: { key: PlaceCategory; label: string; icon: LucideIcon; activity: ActivityType }[] = [
  { key: 'asian', label: 'אסיאתי', icon: Soup, activity: 'restaurant' },
  { key: 'sushi', label: 'סושי', icon: Fish, activity: 'restaurant' },
  { key: 'italian', label: 'איטלקי', icon: Pizza, activity: 'restaurant' },
  { key: 'meat', label: 'בשרים', icon: Beef, activity: 'restaurant' },
  { key: 'chef', label: 'מסעדות שף', icon: ChefHat, activity: 'restaurant' },
  { key: 'cafe', label: 'בתי קפה', icon: Coffee, activity: 'restaurant' },
  { key: 'breakfast', label: 'ארוחות בוקר', icon: Croissant, activity: 'restaurant' },
  { key: 'bar', label: 'ברים', icon: Martini, activity: 'bar' },
  { key: 'spa', label: 'ספא', icon: Flower2, activity: 'spa' },
  { key: 'hotel', label: 'מלונות וצימרים', icon: Hotel, activity: 'hotel' },
  { key: 'attraction', label: 'אטרקציות', icon: FerrisWheel, activity: 'attraction' },
  { key: 'other', label: 'אחר', icon: MapPin, activity: 'other' },
]
export const categoryOf = (k: PlaceCategory | null | undefined) => PLACE_CATEGORIES.find((c) => c.key === k)
export const RESTAURANT_CATEGORIES: PlaceCategory[] = ['asian', 'sushi', 'italian', 'meat', 'chef', 'cafe', 'breakfast']

export const PRICE_LABELS = ['', '₪', '₪₪', '₪₪₪', '₪₪₪₪']

export const STATUS: Record<DateStatus, { label: string; cls: string; dot: string }> = {
  pending: { label: 'ממתין לאישור', cls: 'bg-peach/15 text-peach', dot: '#E8B6A9' },
  approved: { label: 'אושר', cls: 'bg-mint/15 text-mint', dot: '#A7D9B0' },
  alternative_proposed: { label: 'הוצע מועד חלופי', cls: 'bg-amber-300/15 text-amber-300', dot: '#FCD34D' },
  declined: { label: 'נדחה', cls: 'bg-red-400/15 text-red-300', dot: '#F87171' },
  cancelled: { label: 'בוטל', cls: 'bg-zinc-400/15 text-zinc-400', dot: '#A1A1AA' },
  completed: { label: 'התקיים', cls: 'bg-rose/20 text-rose-soft', dot: '#B66C78' },
}

export const REMINDER_OPTIONS = [
  { min: 10080, label: 'שבוע לפני' },
  { min: 1440, label: 'יום לפני' },
  { min: 180, label: '3 שעות לפני' },
  { min: 60, label: 'שעה לפני' },
  { min: 30, label: '30 דקות לפני' },
]
export function reminderLabel(min: number) {
  const o = REMINDER_OPTIONS.find((r) => r.min === min)
  if (o) return o.label
  if (min % 1440 === 0) return `${min / 1440} ימים לפני`
  if (min % 60 === 0) return `${min / 60} שעות לפני`
  return `${min} דקות לפני`
}

export const REVEAL_MODES: { key: RevealMode; label: string }[] = [
  { key: 'on_accept', label: 'כשההזמנה מאושרת' },
  { key: 'day_before', label: 'יום לפני' },
  { key: '3h_before', label: '3 שעות לפני' },
  { key: '1h_before', label: 'שעה לפני' },
  { key: 'at_start', label: 'בזמן הדייט' },
  { key: 'manual', label: 'אני אחשוף ידנית' },
]

export const HIDEABLE: { key: HiddenField; label: string }[] = [
  { key: 'place_name', label: 'שם המקום' },
  { key: 'address', label: 'כתובת' },
  { key: 'activity_type', label: 'סוג הבילוי' },
  { key: 'image', label: 'תמונה' },
  { key: 'budget', label: 'תקציב' },
]

export const NOTIFICATION_TYPES: { key: NotificationType; label: string }[] = [
  { key: 'date_invite', label: 'הזמנה חדשה לדייט' },
  { key: 'date_accepted', label: 'הזמנה אושרה' },
  { key: 'date_declined', label: 'הזמנה נדחתה' },
  { key: 'date_alternative', label: 'הוצע מועד חלופי' },
  { key: 'date_updated', label: 'דייט עודכן' },
  { key: 'date_cancelled', label: 'דייט בוטל' },
  { key: 'message', label: 'הודעה חדשה' },
  { key: 'date_comment', label: 'תגובה על דייט' },
  { key: 'place_added', label: 'מקום חדש נוסף' },
  { key: 'match', label: 'התאמה זוגית' },
  { key: 'surprise_revealed', label: 'חשיפת הפתעה' },
  { key: 'date_start', label: 'הגיע הזמן לצאת' },
  { key: 'reminder', label: 'תזכורות לפני דייט' },
  { key: 'review_request', label: 'בקשה לדירוג' },
]

export const WISH_CATEGORIES: { key: WishCategory; label: string }[] = [
  { key: 'restaurant', label: 'מסעדות מיוחדות' },
  { key: 'vacation', label: 'יעדים לחופשות' },
  { key: 'experience', label: 'חוויות זוגיות' },
  { key: 'activity', label: 'פעילויות חדשות' },
  { key: 'together', label: 'לעשות יחד' },
]

export const GAMES: { key: GameKey; label: string; desc: string }[] = [
  { key: 'deep', label: 'היכרות עמוקה', desc: 'שאלות שפותחות שיחה אמיתית' },
  { key: 'who_knows', label: 'מי מכיר את מי', desc: 'כל אחד עונה בשקט, ואז משווים' },
  { key: 'funny', label: 'שאלות מצחיקות', desc: 'לצחוק ביחד' },
  { key: 'challenge', label: 'אתגרים זוגיים', desc: 'משימות קטנות ומשעשעות' },
  { key: 'truth', label: 'אמת', desc: 'אמת או חובה – צד האמת' },
  { key: 'dare', label: 'חובה', desc: 'אמת או חובה – צד החובה' },
  { key: 'task', label: 'הגרלת משימות', desc: 'משימה מפתיעה לערב' },
]
