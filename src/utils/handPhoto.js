// Hands a photo from one page of the site to the photo editor in another tab. It waits in this
// browser's own storage (IndexedDB), is taken out when the editor opens, and is never sent anywhere.
function store(mode, ask) {
  return new Promise((resolve, reject) => {
    const opening = indexedDB.open('rynell-hand', 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore('photo');
    opening.onerror = () => reject(opening.error);
    opening.onsuccess = () => {
      const db = opening.result;
      const change = db.transaction('photo', mode);
      let result;
      ask(change.objectStore('photo'), (r) => { result = r; });
      change.oncomplete = () => { db.close(); resolve(result); };
      change.onerror = change.onabort = () => { db.close(); reject(change.error); };
    };
  });
}

/** Opens the photo in the editor, in a new tab, enhanced this much. Call it right on a click, or the tab is blocked. */
export async function sendToEditor(file, strength) {
  const tab = window.open('about:blank');
  if (!tab) throw new Error('blocked');
  try {
    const data = await file.arrayBuffer(); // not every browser keeps a File
    await store('readwrite', (s) => s.put({ data, name: file.name, type: file.type, strength }, 'next'));
    tab.location.replace('/photo-editor?from=enhance');
  } catch (err) {
    tab.close();
    throw err;
  }
}

/** The photo that waits for this page, once: { file, strength }, or null. */
export async function takePhoto() {
  if (new URLSearchParams(window.location.search).get('from') !== 'enhance') return null;
  try {
    const kept = await store('readwrite', (s, give) => {
      const asked = s.get('next');
      asked.onsuccess = () => give(asked.result);
      s.delete('next');
    });
    return kept ? { file: new File([kept.data], kept.name, { type: kept.type }), strength: kept.strength } : null;
  } catch (err) {
    console.warn(err);
    return null;
  }
}
