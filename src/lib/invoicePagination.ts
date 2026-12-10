// Splits invoice/statement HTML into A4 pages that each repeat the header and the
// signatures with a page counter, while the financial summary (.repeat-summary)
// is kept for the last page only.

export type PlanBlock = { height: number; rows?: number[]; headHeight?: number };
export type PlanPiece = { block: number; rows?: [number, number] };

/** Pure page planner: packs blocks (tables split by row) into pages of `avail` height. */
export function planInvoicePages(blocks: PlanBlock[], avail: number): PlanPiece[][] {
  const pages: PlanPiece[][] = [];
  let current: PlanPiece[] = [];
  let used = 0;
  const newPage = () => { if (current.length) pages.push(current); current = []; used = 0; };
  blocks.forEach((b, i) => {
    if (used + b.height <= avail) { current.push({ block: i }); used += b.height; return; }
    if (b.rows && b.rows.length > 1) {
      const shell = b.height - b.rows.reduce((s, r) => s + r, 0);
      const head = b.headHeight ?? 0;
      let start = 0;
      let h = shell;
      if (avail - used < shell + b.rows[0]) newPage();
      for (let r = 0; r < b.rows.length; r++) {
        if (r > start && used + h + b.rows[r] > avail) {
          current.push({ block: i, rows: [start, r] });
          newPage();
          start = r;
          h = Math.max(shell, head);
        }
        h += b.rows[r];
      }
      current.push({ block: i, rows: [start, b.rows.length] });
      used += h;
      return;
    }
    newPage();
    current.push({ block: i });
    used = b.height;
  });
  newPage();
  return pages.length ? pages : [[]];
}

/** Height one piece of a page occupies (a row slice costs its shell + those rows). */
export function planPieceHeight(block: PlanBlock, rows?: [number, number]): number {
  if (!rows || !block.rows) return block.height;
  const shell = block.height - block.rows.reduce((s, r) => s + r, 0);
  return shell + block.rows.slice(rows[0], rows[1]).reduce((s, r) => s + r, 0);
}

/** Height the pieces of one planned page occupy. */
export function planPageHeight(pieces: PlanPiece[], blocks: PlanBlock[]): number {
  return pieces.reduce((s, p) => s + planPieceHeight(blocks[p.block], p.rows), 0);
}

export const INVOICE_PAGE_CSS = `<style>
  .invoice-page { break-after: page; page-break-after: always; }
  .invoice-page:last-child { break-after: auto; page-break-after: auto; }
  .invoice-page-number { text-align: center; font-size: 11px; color: #475569; margin-top: 6px; font-weight: bold; }
  @media screen { .invoice-page + .invoice-page { margin-top: 18px; } }
</style>`;

const MM = 96 / 25.4;
const PAGE_CONTENT_HEIGHT = (297 - 16) * MM; // A4 minus 8mm print margins

const waitForAssets = async (root: HTMLElement) => {
  await Promise.all(Array.from(root.querySelectorAll('img')).map((img) =>
    img.complete ? Promise.resolve() : new Promise<void>((resolve) => {
      img.addEventListener('load', () => resolve(), { once: true });
      img.addEventListener('error', () => resolve(), { once: true });
      setTimeout(resolve, 8000);
    })));
  try { await (document as any).fonts?.ready; } catch { /* ignore */ }
};

const outerHeight = (el: Element | null) => {
  if (!el) return 0;
  const cs = getComputedStyle(el);
  return el.getBoundingClientRect().height + parseFloat(cs.marginTop || '0') + parseFloat(cs.marginBottom || '0');
};

/** Returns paginated HTML (pages joined, page CSS included). Falls back to the original HTML. */
export async function paginateInvoiceHtml(styles: string, html: string): Promise<string> {
  const host = document.createElement('div');
  host.innerHTML = `<style>${styles.replace(/<\/?style>/g, '')}</style>${html}`;
  Object.assign(host.style, { position: 'fixed', left: '-10000px', top: '0', width: '210mm', visibility: 'hidden', direction: 'rtl', background: 'white', fontFamily: 'Vazirmatn, Tahoma, sans-serif' });
  document.body.appendChild(host);
  try {
    await waitForAssets(host);
    const container = host.querySelector('.invoice-container') as HTMLElement | null;
    if (!container) return html;
    const kids = Array.from(container.children).filter((el) => el.tagName !== 'STYLE' && el.tagName !== 'SCRIPT');
    const header = kids.find((el) => el.classList.contains('header-section')) || null;
    const summary = kids.find((el) => el.classList.contains('repeat-summary')) || null;
    const sigs = kids.find((el) => el.classList.contains('signatures-section')) || null;
    const body = kids.filter((el) => el !== header && el !== summary && el !== sigs);
    const cs = getComputedStyle(container);
    const chrome = ['paddingTop', 'paddingBottom', 'borderTopWidth', 'borderBottomWidth'].reduce((s, k) => s + parseFloat((cs as any)[k] || '0'), 0);
    // The financial summary is printed on the last page only, so its height is
    // held back there instead of being reserved on every page.
    const summaryHeight = outerHeight(summary);
    const fixed = outerHeight(header) + outerHeight(sigs) + chrome + 26;
    const avail = (PAGE_CONTENT_HEIGHT - fixed) * 0.96;
    if (avail < 150) return html;

    const blocks: PlanBlock[] = body.map((el) => {
      const height = outerHeight(el);
      if (el instanceof HTMLTableElement && el.tBodies.length) {
        const rows = Array.from(el.tBodies).flatMap((b) => Array.from(b.rows)).map((r) => r.getBoundingClientRect().height);
        return { height, rows, headHeight: el.tHead ? outerHeight(el.tHead) : 0 };
      }
      return { height };
    });
    let plan = planInvoicePages(blocks, avail);
    if (summaryHeight > 0 && planPageHeight(plan[plan.length - 1], blocks) + summaryHeight > avail) {
      plan = planInvoicePages(blocks, Math.max(150, avail - summaryHeight));
    }

    const pieceHtml = (p: PlanPiece) => {
      const el = body[p.block];
      if (!p.rows || !(el instanceof HTMLTableElement)) return el.outerHTML;
      const shell = el.cloneNode(false) as HTMLTableElement;
      Array.from(el.children).forEach((c) => { if (c.tagName === 'COLGROUP' || c.tagName === 'CAPTION' || c.tagName === 'THEAD') shell.appendChild(c.cloneNode(true)); });
      const rows = Array.from(el.tBodies).flatMap((b) => Array.from(b.rows)).slice(p.rows[0], p.rows[1]);
      const tbody = document.createElement('tbody');
      rows.forEach((r) => tbody.appendChild(r.cloneNode(true)));
      shell.appendChild(tbody);
      if (el.tFoot && p.rows[1] === blocks[p.block].rows!.length) shell.appendChild(el.tFoot.cloneNode(true));
      return shell.outerHTML;
    };
    const total = plan.length;
    const fa = (n: number) => n.toLocaleString('fa-IR');
    const pages = plan.map((pieces, i) => {
      const shell = container.cloneNode(false) as HTMLElement;
      const tail = i === total - 1 ? (summary?.outerHTML ?? '') : '';
      shell.innerHTML = `${header?.outerHTML ?? ''}${pieces.map(pieceHtml).join('')}${tail}${sigs?.outerHTML ?? ''}<div class="invoice-page-number">صفحه ${fa(i + 1)} از ${fa(total)}</div>`;
      return `<div class="invoice-page">${shell.outerHTML}</div>`;
    });
    return `${INVOICE_PAGE_CSS}${pages.join('')}`;
  } catch (e) {
    console.error('invoice pagination failed', e);
    return html;
  } finally {
    host.remove();
  }
}
