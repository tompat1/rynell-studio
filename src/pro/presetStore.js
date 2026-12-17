// Saved Profile Pic presets (Pro). Device-only, like everything else in the editor.
const KEY = 'rynell_profile_presets_v1';
export const MAX_SAVED_PRESETS = 12;

export function readSavedPresets() {
  try {
    const list = JSON.parse(window.localStorage.getItem(KEY) || '[]');
    return Array.isArray(list) ? list.filter((p) => p && p.id && p.name && p.settings) : [];
  } catch {
    return [];
  }
}

export function writeSavedPresets(list) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX_SAVED_PRESETS)));
    return true;
  } catch {
    return false;
  }
}
