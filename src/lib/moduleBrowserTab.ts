/** Open an auxiliary blank tab before navigating so installed-PWA link capture
 * cannot reuse the app window. Detach the opener before loading any content. */
export function openModuleBrowserTab(path: string): boolean {
  let url: URL;
  try {
    url = new URL(path, window.location.origin);
  } catch {
    return false;
  }
  if (!path || url.origin !== window.location.origin || !/^https?:$/.test(url.protocol)) {
    return false;
  }

  // Keep this synchronous within the user's click; awaiting would risk blocking.
  const tab = window.open('about:blank', '_blank');
  if (!tab) return false;
  try {
    tab.opener = null;
    tab.location.replace(url.href);
    return true;
  } catch {
    tab.close();
    return false;
  }
}