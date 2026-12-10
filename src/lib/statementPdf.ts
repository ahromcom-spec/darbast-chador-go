import { paginateInvoiceHtml } from './invoicePagination';
// Shared PDF rendering + share/download for statement (صورتحساب) dialogs.

const waitForAssets = async (root: HTMLElement) => {
  const imgs = Array.from(root.querySelectorAll('img'));
  await Promise.all(
    imgs.map((img) =>
      img.complete && img.naturalWidth > 0
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            const done = () => resolve();
            img.addEventListener('load', done, { once: true });
            img.addEventListener('error', done, { once: true });
            setTimeout(done, 8000);
          })
    )
  );
  try {
    await (document as any).fonts?.ready;
  } catch {
    /* ignore */
  }
  await new Promise((r) => setTimeout(r, 250));
};

/** Render invoice/statement HTML into a PDF: one A4 page per paginated page (header, signatures and page counter repeated, financial summary on the last page). */
export async function renderStatementPdfBlob(styles: string, html: string, _multiPage = true): Promise<Blob> {
  const html2canvas = (await import('html2canvas')).default;
  const { jsPDF } = await import('jspdf');
  const paged = html.includes('class="invoice-page"') ? html : await paginateInvoiceHtml(styles, html);
  const container = document.createElement('div');
  container.innerHTML = `<style>${styles.replace(/<\/?style>/g, '')}</style>${paged}`;
  Object.assign(container.style, {
    position: 'fixed', left: '-10000px', top: '0', width: '210mm', background: 'white',
    direction: 'rtl', fontFamily: 'Vazirmatn, Tahoma, Arial, sans-serif',
  });
  document.body.appendChild(container);
  try {
    await waitForAssets(container);
    const targets = Array.from(container.querySelectorAll('.invoice-container')) as HTMLElement[];
    const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();
    const margin = 6;
    const availW = pageW - margin * 2;
    const availH = pageH - margin * 2;
    for (let i = 0; i < (targets.length || 1); i++) {
      const canvas = await html2canvas(targets[i] || container, { scale: 2, useCORS: true, backgroundColor: '#ffffff' });
      let drawW = availW;
      let drawH = (canvas.height * drawW) / canvas.width;
      if (drawH > availH) { drawH = availH; drawW = (canvas.width * drawH) / canvas.height; }
      if (i > 0) pdf.addPage();
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.95), 'JPEG', (pageW - drawW) / 2, margin, drawW, drawH);
    }
    return pdf.output('blob');
  } finally {
    container.remove();
  }
}

export function downloadPdfBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** Returns 'shared' | 'downloaded' | 'cancelled' | 'retry' (browser dropped the tap while the PDF was being built). */
export async function sharePdfBlob(blob: Blob, filename: string, title: string): Promise<'shared' | 'downloaded' | 'cancelled' | 'retry'> {
  const file = new File([blob], filename, { type: 'application/pdf' });
  if (navigator.share && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title, text: title });
      return 'shared';
    } catch (e) {
      if ((e as DOMException)?.name === 'AbortError') return 'cancelled';
      if ((e as DOMException)?.name === 'NotAllowedError') return 'retry';
    }
  }
  downloadPdfBlob(blob, filename);
  return 'downloaded';
}
