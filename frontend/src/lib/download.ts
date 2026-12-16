/**
 * Desktop app downloads. CI publishes each tagged build as the latest GitHub Release with
 * fixed file names (.github/workflows/desktop.yml), so these links always start the newest
 * installer download directly.
 */
const RELEASES: string = import.meta.env.VITE_RELEASES_URL || 'https://github.com/kamranp03/Lexis/releases';

export type Platform = 'windows' | 'mac';

export const DOWNLOADS: Record<Platform, { label: string; url: string; note: string }> = {
  windows: { label: 'Windows', url: `${RELEASES}/latest/download/Lexis-Setup-x64.exe`, note: 'Windows 10 and 11 · installer (.exe)' },
  mac: { label: 'macOS', url: `${RELEASES}/latest/download/Lexis-macOS-arm64.dmg`, note: 'Apple silicon (M1 and newer) · disk image (.dmg)' },
};

/** All versions and release notes. */
export const RELEASES_URL = RELEASES;

/** In the web app: the website's download section (explains the platforms and how to open). */
export const DOWNLOAD_PAGE = '/#download';

/** Best guess of the visitor's OS, for the primary download button. */
export function detectPlatform(): Platform {
  return /Mac|iPhone|iPad/.test(navigator.userAgent) ? 'mac' : 'windows';
}
