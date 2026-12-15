/** Desktop app downloads: the latest GitHub release (installers are attached by CI). */
export const DOWNLOAD_URL: string = import.meta.env.VITE_DOWNLOAD_URL || 'https://github.com/kamranp03/Lexis/releases/latest';

export type Platform = 'windows' | 'mac';
/** Best guess of the visitor's OS, for the primary download button. */
export function detectPlatform(): Platform {
  return /Mac|iPhone|iPad/.test(navigator.userAgent) ? 'mac' : 'windows';
}
export const PLATFORM_LABEL: Record<Platform, string> = { windows: 'Windows', mac: 'macOS' };
