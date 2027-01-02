/**
 * A Save that is waiting for a sign-in.
 *
 * Kept in sessionStorage because Google and Apple sign-in leave the page on
 * the web. It names one setlist, is read once, and is dropped when the fan
 * closes the sign-in sheet, so a later sign-in cannot save something they had
 * walked away from. It is not in the url, where a shared link could carry it.
 */
const KEY = "deadset.pendingSave";

export const setPendingSave = (setlistId: string): void => {
  try { sessionStorage.setItem(KEY, setlistId); } catch { /* blocked storage: they tap Save again */ }
};

export const clearPendingSave = (): void => {
  try { sessionStorage.removeItem(KEY); } catch { /* ditto */ }
};

/** True once, when a save of this setlist was waiting. */
export const takePendingSave = (setlistId: string): boolean => {
  try {
    if (sessionStorage.getItem(KEY) !== setlistId) return false;
    sessionStorage.removeItem(KEY);
    return true;
  } catch {
    return false;
  }
};
