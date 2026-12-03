import { badgeFile, LOCKED_BADGE, type AchievementId } from './rules';

// The badge PNGs ship with the app in public/achievements/, under the Vite
// public base rather than the exported ASSET_BASE art.
const underPublic = (file: string) =>
  `${import.meta.env.BASE_URL}achievements/${file}`;

export const badgeUrl = (id: AchievementId) => underPublic(badgeFile(id));
export const lockedBadgeUrl = underPublic(LOCKED_BADGE);
