import type { Gender } from './types'
/** Hebrew gendered wording helper */
export const g = (gender: Gender | undefined, m: string, f: string) => (gender === 'f' ? f : m)
