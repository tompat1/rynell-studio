// Right after a new version of the site goes out, a file can be missing for about a minute, and a page that
// was open from before can ask for one that is gone. These two try again, so nobody is left waiting.
const pause = (ms) => new Promise((done) => { setTimeout(done, ms); });

const RELOADED = 'rs-reloaded';
/** Reloads the page, but not twice within a minute: then something else is wrong. */
function reloadOnce() {
  try {
    if (Date.now() - Number(sessionStorage.getItem(RELOADED) || 0) < 60000) return false;
    sessionStorage.setItem(RELOADED, String(Date.now()));
  } catch {
    return false; // without storage it could go on for ever
  }
  location.reload();
  return true;
}

/**
 * Wraps `() => import(…)` of a tool. If that fails it tries again, and then loads the page anew when
 * nothing can be lost by it: a page with one tool, which isn't there yet. The home page has several,
 * and one may be in use; there the tool shows its own message with a button.
 */
export const steadyImport = (load) => async () => {
  for (const wait of [1000, 3000, 8000, 0]) {
    try {
      return await load();
    } catch (err) {
      const styles = /preload CSS/i.test(err?.message); // a second try would come back without them
      if (wait && !styles) { await pause(wait); continue; }
      if (location.pathname !== '/' && reloadOnce()) return new Promise(() => {});
      throw err;
    }
  }
  return null;
};

/**
 * A worker that is started again when its file could not be loaded. `make` creates it. What is sent
 * before it has answered for the first time waits, so nothing gets lost. The worker has to post
 * something when it starts. `onerror` is called when it keeps failing, and for errors later on.
 */
export function steadyWorker(make, waits = [1000, 2000, 4000, 8000, 15000, 30000]) {
  let worker = null;
  let alive = false;
  let over = false;
  let tries = 0;
  let timer = 0;
  let waiting = [];
  const steady = {
    onmessage: null,
    onerror: null,
    postMessage(message, transfer = []) {
      if (alive) worker.postMessage(message, transfer);
      else waiting.push([message, transfer]);
    },
    terminate() {
      over = true;
      clearTimeout(timer);
      worker.terminate();
    }
  };
  const start = () => {
    worker = make();
    worker.onmessage = (e) => {
      if (!alive) {
        alive = true;
        for (const [message, transfer] of waiting) worker.postMessage(message, transfer);
        waiting = [];
      }
      steady.onmessage?.(e);
    };
    worker.onerror = (e) => {
      if (over) return;
      if (alive || tries >= waits.length) { steady.onerror?.(e); return; }
      worker.terminate();
      timer = setTimeout(start, waits[tries++]);
    };
  };
  start();
  return steady;
}
