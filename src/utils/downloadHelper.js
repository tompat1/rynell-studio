/**
 * Cross-browser (Safari, Chrome, Firefox) safe download utilities.
 * - Attaches temporary <a> elements to document.body before .click() (required for Safari reliability)
 * - Delays URL.revokeObjectURL() so Safari/Firefox finish reading the Blob before revocation
 * - Handles cross-origin http(s) URLs by fetching as Blob so the download attribute is honored
 */

export function triggerBlobDownload(blob, filename) {
  if (!blob) return false;
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename || 'download';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => {
    try {
      URL.revokeObjectURL(objectUrl);
    } catch {
      // Ignore revoke errors
    }
  }, 4000);
  return true;
}

export async function triggerUrlDownload(url, filename) {
  if (!url) return false;

  // Local blob: or data: URLs can be downloaded directly
  if (url.startsWith('blob:') || url.startsWith('data:')) {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename || 'download';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return true;
  }

  // Cross-origin http(s) URLs: fetch into a local Blob so browsers download instead of navigating
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const blob = await response.blob();
    return triggerBlobDownload(blob, filename);
  } catch {
    // Fallback if remote host blocks CORS fetch
    const link = document.createElement('a');
    link.href = url;
    link.download = filename || 'download';
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return true;
  }
}

export function stripFileExtension(filename = '') {
  const idx = filename.lastIndexOf('.');
  return idx > 0 ? filename.substring(0, idx) : filename;
}
