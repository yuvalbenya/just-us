export type Gender = 'm' | 'f'
export interface Profile {
  id: string
  username: string
  display_name: string
  gender: Gender
  avatar_path: string | null
}

export type DateStatus = 'pending' | 'approved' | 'alternative_proposed' | 'declined' | 'cancelled' | 'completed'
export type ActivityType =
  | 'restaurant' | 'bar' | 'movie' | 'spa' | 'hotel' | 'show' | 'escape_room' | 'game' | 'home' | 'picnic' | 'attraction' | 'other'
export type RevealMode = 'on_accept' | 'day_before' | '3h_before' | '1h_before' | 'at_start' | 'manual'
export type HiddenField = 'place_name' | 'address' | 'activity_type' | 'image' | 'budget'

/** Row returned by the visible_dates() RPC – secret fields are null until revealed. */
export interface DateItem {
  id: string
  couple_id: string
  created_by: string
  recipient_id: string
  title: string
  starts_at: string
  ends_at: string | null
  dress_code: string | null
  is_booked: boolean
  personal_message: string | null
  reminder_offsets: number[]
  is_surprise: boolean
  reveal_mode: RevealMode | null
  surprise_hints: string[]
  status: DateStatus
  proposed_starts_at: string | null
  proposed_ends_at: string | null
  proposed_by: string | null
  proposal_message: string | null
  approved_at: string | null
  cancelled_by: string | null
  version: number
  created_at: string
  updated_at: string
  is_revealed: boolean
  reveal_at: string | null
  hidden_fields: HiddenField[]
  activity_type: ActivityType | null
  place_id: string | null
  place_name: string | null
  address: string | null
  image_path: string | null
  maps_url: string | null
  menu_url: string | null
  website_url: string | null
  budget: number | null
}

export type PlaceCategory =
  | 'asian' | 'sushi' | 'italian' | 'meat' | 'chef' | 'cafe' | 'breakfast' | 'bar' | 'spa' | 'hotel' | 'attraction' | 'other'
export interface Place {
  id: string
  couple_id: string
  name: string
  image_path: string | null
  category: PlaceCategory
  city: string | null
  address: string | null
  price_range: number | null
  maps_url: string | null
  instagram_url: string | null
  menu_url: string | null
  website_url: string | null
  notes: string | null
  added_by: string
  visited: boolean
  created_at: string
}

export type NotificationType =
  | 'date_invite' | 'date_accepted' | 'date_declined' | 'date_alternative' | 'date_updated' | 'date_cancelled'
  | 'message' | 'date_comment' | 'place_added' | 'match' | 'surprise_revealed' | 'date_start' | 'review_request' | 'reminder'
export interface AppNotification {
  id: string
  user_id: string
  actor_id: string | null
  type: NotificationType
  title: string
  body: string | null
  link: string | null
  date_id: string | null
  read_at: string | null
  created_at: string
}

export interface Message {
  id: string
  couple_id: string
  sender_id: string
  body: string | null
  image_path: string | null
  shared_date_id: string | null
  shared_place_id: string | null
  read_at: string | null
  edited_at: string | null
  created_at: string
}
export interface Reaction {
  message_id: string
  user_id: string
  emoji: string
}

export interface DateComment {
  id: string
  date_id: string
  user_id: string
  body: string
  created_at: string
}
export interface DateResponse {
  id: string
  date_id: string
  user_id: string
  response: 'accept' | 'alternative' | 'decline' | 'cancel' | 'edit'
  proposed_starts_at: string | null
  message: string | null
  created_at: string
}

export interface Review {
  id: string
  date_id: string
  user_id: string
  rating: number
  food: number | null
  atmosphere: number | null
  service: number | null
  experience: number | null
  notes: string | null
  would_return: boolean | null
}
export interface Memory {
  id: string
  date_id: string
  created_at: string
}
export interface MemoryPhoto {
  id: string
  memory_id: string
  uploaded_by: string
  path: string
  caption: string | null
  created_at: string
}

export type WishCategory = 'restaurant' | 'vacation' | 'experience' | 'activity' | 'together'
export interface WishItem {
  id: string
  title: string
  category: WishCategory
  notes: string | null
  url: string | null
  image_path: string | null
  created_by: string
  completed_at: string | null
  completed_by: string | null
  date_id: string | null
  created_at: string
}

export interface UserSettings {
  user_id: string
  theme: 'dark' | 'light'
  push_enabled: boolean
  notification_types: Partial<Record<NotificationType, boolean>>
  quiet_start: string | null
  quiet_end: string | null
  default_reminders: number[]
}
export interface CoupleSettings {
  couple_id: string
  together_since: string | null
  couple_photo_path: string | null
}
export interface SpecialEvent {
  id: string
  title: string
  kind: 'birthday' | 'anniversary' | 'special'
  event_date: string
  recurring_yearly: boolean
  notes: string | null
}
export type GameKey = 'deep' | 'who_knows' | 'funny' | 'challenge' | 'truth' | 'dare' | 'task'
export interface CustomQuestion {
  id: string
  game: GameKey
  text: string
  created_by: string
}
export interface CoupleStats {
  total_dates: number
  distinct_restaurants: number
  favorite_activity: ActivityType | null
  top_restaurant: { name: string; avg: number } | null
  initiated: Record<string, number>
  matches: number
  this_month: number
  this_year: number
}
