/**
 * Open printable HTML in a process-isolated tab (`noopener,noreferrer` + Blob URL)
 * so native `window.print()` never shares or freezes the app's renderer event loop.
 */
export function openPrintWindow(html: string, onStarted?: () => void): boolean {
  const resolvedHtml = html.replace(/\bsrc="([^"]+)"/g, (attribute, source: string) => {
    try { return `src="${new URL(source, window.location.href).href.replace(/"/g, '&quot;')}"`; }
    catch { return attribute; }
  });

  const autoPrintScript = `<script>
(async function () {
  await Promise.all(Array.from(document.images).map(function (image) {
    if (image.complete) return Promise.resolve();
    return new Promise(function (resolve) {
      image.addEventListener('load', resolve, { once: true });
      image.addEventListener('error', resolve, { once: true });
    });
  }));
  if (document.fonts) {
    try { await document.fonts.ready; } catch (e) {}
  }
  window.addEventListener('afterprint', function () {
    setTimeout(function () { window.close(); }, 150);
  }, { once: true });
  setTimeout(function () {
    try { window.print(); }
    catch (e) { window.close(); }
  }, 250);
})();
</script>`;

  const printableHtml = /<\/body>/i.test(resolvedHtml)
    ? resolvedHtml.replace(/<\/body>/i, `${autoPrintScript}</body>`)
    : `${resolvedHtml}${autoPrintScript}`;

  const blob = new Blob([printableHtml], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  try {
    window.open(url, '_blank', 'noopener,noreferrer');
    onStarted?.();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return true;
  } catch {
    URL.revokeObjectURL(url);
    return false;
  }
}