import { useEffect, useState } from 'react';
import { paginateInvoiceHtml } from '@/lib/invoicePagination';

/** Paginated invoice HTML for preview/print; falls back to the raw HTML until ready. */
export function usePaginatedInvoice(styles: string, html: string, enabled: boolean): string {
  const [paged, setPaged] = useState<{ src: string; out: string } | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    paginateInvoiceHtml(styles, html).then((out) => { if (!cancelled) setPaged({ src: html, out }); });
    return () => { cancelled = true; };
  }, [styles, html, enabled]);
  return paged && paged.src === html ? paged.out : html;
}
