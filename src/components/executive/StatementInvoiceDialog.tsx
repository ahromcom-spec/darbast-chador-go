import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';

interface StatementPaymentRow { id: string; order_id: string; amount: number; receipt_number: string | null; notes: string | null; payment_date: string | null; created_at: string; }
import { contractorSignatureHtml } from '@/lib/invoiceSignature';
import { fetchBillingCharges } from '@/lib/orderChargeBilling';
import { describeRowPeriod, type RowPeriod } from '@/lib/statementRowPeriod';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Printer, Download, Share2, FileText, ZoomIn, ZoomOut } from 'lucide-react';
import { renderStatementPdfBlob, downloadPdfBlob, sharePdfBlob } from '@/lib/statementPdf';
import { formatPersianDate } from '@/lib/dateUtils';
import { useToast } from '@/hooks/use-toast';
import { calculateStatementTotals } from '@/lib/statementTotals';
import { compactStatementDate, statementPrintLayout } from '@/lib/statementPrintLayout';
import { openPrintWindow } from '@/lib/printWindow';
import { usePaginatedInvoice } from '@/hooks/usePaginatedInvoice';
import { orderStatementEmployer, statementEmployers } from '@/lib/statementEmployer';

function escapeHtml(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const fmt = (n: number) => new Intl.NumberFormat('fa-IR').format(Math.round(n || 0));

const statusLabels: Record<string, string> = {
  pending: 'در انتظار',
  pending_execution: 'در انتظار اجرا',
  approved: 'تایید شده',
  scheduled: 'زمان‌بندی',
  in_progress: 'در حال اجرا',
  pending_collection: 'در انتظار جمع‌آوری',
  in_collection: 'در حال جمع‌آوری',
  collected: 'جمع‌آوری شد',
  completed: 'تکمیل شده',
  paid: 'پرداخت شده',
  closed: 'بسته شده',
};

export interface StatementInvoiceOrder {
  id: string;
  code: string;
  status: string;
  total: number;
  paid: number;
  remaining: number;
  created_at: string;
  subcategory_name: string | null;
  description?: string | null;
  raw?: any;
}

interface Props {
  /** مهر و امضای اهرم روی صورتحساب */
  signed?: boolean;
  statementNumber: number;
  statementStatus: 'open' | 'closed';
  closedAt?: string | null;
  customerName: string | null;
  customerPhone: string | null;
  customerCode?: string | null;
  serviceType: string | null;
  serviceTypes?: string[];
  address: string | null;
  detailedAddress: string | null;
  addresses?: string[];
  orders: StatementInvoiceOrder[];
  totalPaid?: number;
  /** تخفیف ثبت‌شده روی این صورتحساب */
  discountAmount?: number;
  discountNote?: string | null;
}

export const StatementInvoiceDialog = (props: Props) => {
  const [open, setOpen] = useState(false);
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);

  const [periods, setPeriods] = useState<Record<string, RowPeriod>>({});
  const orderKey = props.orders.map(o => `${o.id}:${o.total}`).join(',');

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    Promise.all(props.orders.map(async o => {
      try {
        const charges = await fetchBillingCharges(o.id);
        const extras = charges.reduce((s, c) => s + c.amount, 0);
        const raw = o.raw || {};
        const period = describeRowPeriod(charges, {
          hasBaseMonth: Number(o.total) - extras > 0,
          rentalStart: raw.rental_start_date ?? null,
          rentalEnd: raw.rental_end_date ?? null,
        });
        return [o.id, period] as const;
      } catch {
        return [o.id, { label: '', start: null, end: null }] as const;
      }
    })).then(entries => { if (!cancelled) setPeriods(Object.fromEntries(entries)); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, orderKey]);

  const [payments, setPayments] = useState<StatementPaymentRow[]>([]);
  useEffect(() => {
    if (!open || props.orders.length === 0) return;
    let cancelled = false;
    supabase.from('order_payments')
      .select('id, order_id, amount, receipt_number, notes, payment_date, created_at')
      .in('order_id', props.orders.map(o => o.id))
      .order('payment_date', { ascending: true })
      .then(({ data }) => { if (!cancelled) setPayments((data || []) as StatementPaymentRow[]); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, orderKey]);
  // A statement-level payment is split per order (tagged [STMT-GRP:…]); show it as one row.
  const groupedPayments = (() => {
    const out: { date: string; amount: number; note: string }[] = [];
    const byGroup = new Map<string, { date: string; amount: number; note: string }>();
    for (const p of payments) {
      const raw = p.notes || '';
      const tag = raw.match(/\[STMT-GRP:([^\]]+)\]/)?.[1];
      const note = (tag ? raw.split(' — ')[0] : raw).trim() || (p.receipt_number ? 'رسید ' + p.receipt_number : '-');
      const date = p.payment_date || p.created_at;
      if (tag && byGroup.has(tag)) { byGroup.get(tag)!.amount += Number(p.amount) || 0; continue; }
      const row = { date, amount: Number(p.amount) || 0, note };
      if (tag) byGroup.set(tag, row);
      out.push(row);
    }
    return out;
  })();
  const paymentsHistoryHtml = groupedPayments.length === 0 ? '' : `
      <table class="orders-table">
        <thead>
          <tr><th colspan="4" style="text-align:center; font-size:14px;">🧾 تاریخچه پرداخت‌ها (${fmt(groupedPayments.length)})</th></tr>
          <tr><th>ردیف</th><th>تاریخ پرداخت</th><th>مبلغ (تومان)</th><th>توضیحات</th></tr>
        </thead>
        <tbody>
          ${groupedPayments.map((p, i) => `<tr>
            <td>${fmt(i + 1)}</td>
            <td class="nowrap">${formatPersianDate(p.date)}</td>
            <td class="nowrap" style="color:#16a34a; font-weight:bold;">${fmt(p.amount)}</td>
            <td class="description-cell">${escapeHtml(p.note)}</td>
          </tr>`).join('')}
        </tbody>
      </table>`;

  const totals = calculateStatementTotals(props.orders);
  const employer = statementEmployers(props.orders, props.customerName, props.customerPhone);
  const totalAmount = totals.total;
  const totalPaid = props.totalPaid ?? totals.paid;
  const discount = Math.max(0, Number(props.discountAmount) || 0);
  const totalRemaining = Math.max(totalAmount - totalPaid - discount, 0);

  const styles = `
    <style>
      @page { size: A4; margin: 8mm; }
      * { box-sizing: border-box; font-family: 'Vazirmatn','Tahoma',sans-serif; }
      html, body { direction: rtl; padding: 0; margin: 0; font-size: 13px; line-height: 1.6; color: #1a1a1a; background: white; }
      .invoice-container { width: 194mm; max-width: 194mm; margin: 0 auto; padding: 10px 12px; border: 1.5px solid #1e3a5f; border-radius: 4px; }
      .header-section { margin-bottom: 10px; border-bottom: 1.5px solid #1e3a5f; padding-bottom: 8px; }
      .header-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
      .header-center { flex: 1; text-align: center; }
      .header-logo { flex: 0 0 auto; width: 90px; display: flex; align-items: center; justify-content: center; }
      .header-logo img { max-width: 90px; max-height: 90px; object-fit: contain; }
      .company-title { font-size: 17px; font-weight: bold; color: #1e3a5f; margin: 4px 0 3px; }
      .company-website { font-size: 14px; color: #2563eb; font-weight: bold; margin-bottom: 3px; }
      .company-contacts { font-size: 12px; color: #374151; }
      .company-address { font-size: 12px; color: #4b5563; margin-top: 3px; }
      .doc-title { display: inline-block; background: #1e3a5f; color: white; padding: 5px 22px; border-radius: 14px; font-size: 15px; font-weight: bold; margin: 8px 0 4px; }
      table { width: 100%; border-collapse: collapse; }
      .info-table { margin-bottom: 8px; font-size: 13px; border: 1px solid #1e3a5f; }
      .info-table td { border: 1px solid #1e3a5f; padding: 6px 8px; word-break: break-word; line-height: 1.6; }
      .info-table .label-cell { background: #1e3a5f; color: white; font-weight: bold; width: 130px; text-align: right; font-size: 13px; }
      .info-table .value-cell { background: #f8fafc; text-align: right; }
      .orders-table { margin: 8px 0; font-size: 13px; border: 1px solid #1e3a5f; }
      .orders-table thead tr { background: #1e3a5f; }
      .orders-table th { color: white; padding: 6px 5px; border: 1px solid #0f2744; text-align: center; font-weight: bold; font-size: 12.5px; }
      .orders-table td { border: 1px solid #1e3a5f; padding: 6px 5px; text-align: center; background: white; font-size: 13px; word-break: break-word; }
      .orders-table td.nowrap, .orders-table th.nowrap { white-space: nowrap; }
      .info-table td.nowrap { white-space: nowrap; }
      .orders-table tbody tr:nth-child(even) td { background: #f1f5f9; }
      .total-row td { background: #fef3c7 !important; font-weight: bold; font-size: 14px; }
      .discount-row td { background: #dcfce7 !important; color: #15803d; font-weight: bold; }
      .sub-row td { background: #f8fafc !important; font-weight: bold; }
      .summary-section { margin-top: 8px; }
      .signatures-section { display: grid; grid-template-columns: 1fr 1fr; gap: 22px; margin-top: 18px; padding: 8px 0; }
      .signature-box { text-align: center; }
      .signature-label { font-size: 13px; font-weight: bold; margin-bottom: 28px; color: #1e3a5f; }
      .signature-line { border-top: 1px solid #1e3a5f; width: 130px; margin: 0 auto; }
      .print-date { text-align: center; font-size: 11px; color: #64748b; margin-top: 8px; padding-top: 6px; border-top: 1px dashed #d1d5db; }
      ${statementPrintLayout}
      @media print {
        html, body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        .no-print { display: none !important; }
      }
    </style>
  `;

  const html = `
    <div class="invoice-container">
      <div class="header-section">
        <div class="header-row">
          <div class="header-logo"><img src="/ahrom-logo.png" alt="اهرم" /></div>
          <div class="header-center">
            <div class="company-title">صورتحساب مشتری - خدمات داربست فلزی اهرُم</div>
            <div class="company-website">www.ahrom.ir</div>
            <div class="company-contacts">دفتر: <span dir="ltr">025 3886 5040</span> &nbsp;|&nbsp; همراه: <span dir="ltr">0912 551 1494</span> &nbsp;|&nbsp; تلفن گویا: <span dir="ltr">900000319</span></div>
            <div class="company-address">آدرس دفتر: استان قم، شهر قم، خیابان سواران، خیابان معصومیه شمالی، بین کوچه دو چهار دفتر اهرم</div>
            <div class="doc-title">صورتحساب شماره ${fmt(props.statementNumber)}</div>
          </div>
          <div class="header-logo"><img src="/ahrom-logo.png" alt="اهرم" /></div>
        </div>
      </div>

      <table class="info-table">
        <tr>
          <td class="label-cell" colspan="4" style="text-align:center; font-size:14px;">🧑‍💼 اطلاعات مشتری و خدمات</td>
        </tr>
        <tr>
          <td class="label-cell">نام کارفرما:</td>
          <td class="value-cell">${escapeHtml(employer.name) || '-'}</td>
          <td class="label-cell">شماره تماس:</td>
          <td class="value-cell">${escapeHtml(employer.phone) || '-'}</td>
        </tr>
        ${employer.overridden ? `<tr><td class="label-cell">هماهنگ‌کننده:</td><td class="value-cell">${escapeHtml(props.customerName) || '-'}</td><td class="label-cell">شماره هماهنگ‌کننده:</td><td class="value-cell">${escapeHtml(props.customerPhone) || '-'}</td></tr>` : ''}
        <tr>
          <td class="label-cell">کد مشتری:</td>
          <td class="value-cell" colspan="3" style="font-family: monospace; font-weight: bold; color: #1e3a5f;">${escapeHtml(props.customerCode) || '-'}</td>
        </tr>
        <tr>
          <td class="label-cell">نوع خدمات:</td>
          <td class="value-cell" colspan="3">${
            (props.serviceTypes && props.serviceTypes.length > 0
              ? props.serviceTypes.map(s => escapeHtml(s)).join('<br/>• ').replace(/^/, '• ')
              : (escapeHtml(props.serviceType) || '-'))
          }</td>
        </tr>
        <tr>
          <td class="label-cell">آدرس:</td>
          <td class="value-cell" colspan="3">${
            (props.addresses && props.addresses.length > 0
              ? props.addresses.map(a => '📍 ' + escapeHtml(a)).join('<br/>')
              : ((escapeHtml(props.address) || '-') + (props.detailedAddress ? ' - ' + escapeHtml(props.detailedAddress) : '')))
          }</td>
        </tr>
      </table>

      <table class="info-table">
        <tr>
          <td class="label-cell">شماره صورتحساب:</td>
          <td class="value-cell nowrap">${fmt(props.statementNumber)}</td>
          <td class="label-cell">وضعیت:</td>
          <td class="value-cell nowrap">${props.statementStatus === 'open' ? '🟢 باز' : '🔒 بسته شده'}</td>
          <td class="label-cell">تاریخ صدور:</td>
          <td class="value-cell nowrap">${formatPersianDate(new Date().toISOString())}</td>
        </tr>
        ${props.closedAt ? `
        <tr>
          <td class="label-cell">تاریخ بستن:</td>
          <td class="value-cell nowrap" colspan="5">${formatPersianDate(props.closedAt)}</td>
        </tr>` : ''}
      </table>

      <table class="orders-table">
        <colgroup>
          <col style="width:3%"/><col style="width:8%"/><col style="width:6%"/>
          <col style="width:30%"/><col style="width:6%"/><col style="width:6%"/>
          <col style="width:10%"/><col style="width:13%"/>
        </colgroup>
        <thead>
          <tr>
            <th>ردیف</th>
            <th>کد فاکتور</th>
            <th class="nowrap">تاریخ</th>
            <th>شرح فعالیت</th>
            <th class="date-heading">تاریخ<br/>شروع</th>
            <th class="date-heading">تاریخ<br/>پایان</th>
            <th>وضعیت</th>
            <th class="amount-heading">مبلغ کل<small>(تومان)</small></th>
          </tr>
        </thead>
        <tbody>
          ${props.orders.map((o, i) => `
            <tr>
              <td>${fmt(i + 1)}</td>
              <td class="nowrap code-cell">${escapeHtml(o.code)}</td>
              <td>${compactStatementDate(o.created_at)}</td>
              <td class="description-cell">${employer.multiple ? `<div><strong>کارفرما: ${escapeHtml(orderStatementEmployer(o, props.customerName, props.customerPhone).name)}</strong></div>` : ''}${periods[o.id]?.label ? `<div style="font-weight:bold;color:#1e3a5f;">${escapeHtml(periods[o.id].label)}</div>` : ''}${escapeHtml(o.description || o.subcategory_name || '-')}</td>
              <td>${compactStatementDate(periods[o.id]?.start)}</td>
              <td>${compactStatementDate(periods[o.id]?.end)}</td>
              <td>${escapeHtml(statusLabels[o.status] || o.status)}</td>
              <td class="nowrap">${fmt(o.total)}</td>
            </tr>
          `).join('')}
          <tr class="${discount > 0 ? 'sub-row' : 'total-row'}">
            <td colspan="7" style="text-align:left; padding-left:15px;">جمع کل صورتحساب:</td>
            <td class="nowrap">${fmt(totalAmount)}</td>
          </tr>
          ${discount > 0 ? `
          <tr class="discount-row">
            <td colspan="7" style="text-align:left; padding-left:15px;">تخفیف صورتحساب${props.discountNote ? ` (${escapeHtml(props.discountNote)})` : ''}:</td>
            <td class="nowrap">− ${fmt(discount)}</td>
          </tr>
          <tr class="total-row">
            <td colspan="7" style="text-align:left; padding-left:15px;">مانده قابل پرداخت پس از تخفیف:</td>
            <td class="nowrap">${fmt(totalRemaining)}</td>
          </tr>` : ''}
          ${totalPaid + discount > totalAmount ? `<tr class="discount-row"><td colspan="7">بستانکاری مشتری:</td><td class="nowrap">${fmt(totalPaid + discount - totalAmount)}</td></tr>` : ''}
        </tbody>
      </table>

      ${paymentsHistoryHtml}

      <table class="info-table summary-section repeat-summary">
        <tr>
          <td class="label-cell" colspan="6" style="text-align:center; font-size:14px;">💰 خلاصه مالی</td>
        </tr>
        <tr>
          <td class="label-cell">تعداد فاکتورها:</td>
          <td class="value-cell nowrap">${fmt(props.orders.length)}</td>
          <td class="label-cell">جمع کل:</td>
          <td class="value-cell nowrap" style="font-weight:bold;">${fmt(totalAmount)} تومان</td>
          <td class="label-cell">پرداخت شده:</td>
          <td class="value-cell nowrap" style="color:#16a34a; font-weight:bold;">${fmt(totalPaid)} تومان</td>
        </tr>
        ${discount > 0 ? `
        <tr>
          <td class="label-cell">تخفیف:</td>
          <td class="value-cell nowrap" colspan="5" style="color:#15803d; font-weight:bold;">− ${fmt(discount)} تومان${props.discountNote ? ` (${escapeHtml(props.discountNote)})` : ''}</td>
        </tr>` : ''}
        <tr>
          <td class="label-cell">مانده قابل پرداخت:</td>
          <td class="value-cell nowrap" colspan="5" style="color:#dc2626; font-weight:bold; font-size:14px;">${fmt(totalRemaining)} تومان</td>
        </tr>
      </table>

      <table class="info-table">
        <tr>
          <td class="label-cell" colspan="4" style="text-align:center; font-size:14px;">💳 اطلاعات حساب برای واریز</td>
        </tr>
        <tr>
          <td class="label-cell">بانک:</td>
          <td class="value-cell">ملت</td>
          <td class="label-cell">به نام:</td>
          <td class="value-cell">رضا محمدی</td>
        </tr>
        <tr>
          <td class="label-cell">شماره کارت:</td>
          <td class="value-cell" dir="ltr" style="font-family: monospace; font-weight: bold; letter-spacing: 1px;">6104 3386 2152 1349</td>
          <td class="label-cell">شماره شبا:</td>
          <td class="value-cell" dir="ltr" style="font-family: monospace; font-weight: bold;">IR280120000000009812328696</td>
        </tr>
      </table>

      <div class="signatures-section">

        <div class="signature-box">
          <div class="signature-label">امضای مشتری:</div>
          <div class="signature-line"></div>
        </div>
        <div class="signature-box">
          <div class="signature-label">امضای پیمانکار:</div>
          ${contractorSignatureHtml(!!props.signed)}
        </div>
      </div>

      <div class="print-date">
        تاریخ صدور صورتحساب: ${formatPersianDate(new Date().toISOString())}
      </div>
    </div>
  `;

  const pagedHtml = usePaginatedInvoice(styles, html, open);

  const handlePrint = () => {
    const w = openPrintWindow(`<!DOCTYPE html><html dir="rtl" lang="fa"><head><meta charset="UTF-8"><title>صورتحساب شماره ${props.statementNumber}</title>
      <link href="https://fonts.googleapis.com/css2?family=Vazirmatn:wght@400;500;700;800&display=swap" rel="stylesheet">
      ${styles}</head><body>${pagedHtml}</body></html>`, () => setOpen(false));
    if (!w) toast({ title: 'پنجره چاپ باز نشد', description: 'اجازه باز شدن پنجره چاپ را در مرورگر فعال کنید.', variant: 'destructive' });
  };

  const pdfFileName = `صورتحساب-${props.statementNumber}.pdf`;
  const pdfTitle = `صورتحساب شماره ${props.statementNumber}`;
  const [pdfBlob, setPdfBlob] = useState<Blob | null>(null);
  const [sharing, setSharing] = useState(false);

  useEffect(() => { setPdfBlob(null); }, [html]);

  const buildPdf = async () => {
    if (pdfBlob) return pdfBlob;
    const blob = await renderStatementPdfBlob(styles, pagedHtml, false);
    setPdfBlob(blob);
    return blob;
  };

  const handleDownloadPDF = async () => {
    setBusy(true);
    try {
      const blob = await buildPdf();
      downloadPdfBlob(blob, pdfFileName);
      toast({ title: 'موفق', description: 'PDF صورتحساب دانلود شد' });
    } catch (e) {
      console.error(e);
      toast({ title: 'خطا', description: 'دریافت PDF با خطا مواجه شد', variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  const handleShare = async () => {
    setSharing(true);
    try {
      const blob = await buildPdf();
      const result = await sharePdfBlob(blob, pdfFileName, pdfTitle);
      if (result === 'shared') toast({ title: 'موفق', description: 'صورتحساب به اشتراک گذاشته شد' });
      else if (result === 'retry') toast({ title: 'فایل آماده شد', description: 'برای ارسال، یک بار دیگر روی «اشتراک‌گذاری» بزنید' });
      else if (result === 'downloaded') toast({ title: 'دانلود شد', description: 'اشتراک‌گذاری در این مرورگر پشتیبانی نمی‌شود؛ فایل PDF دانلود شد' });
    } catch (e) {
      console.error(e);
      toast({ title: 'خطا', description: 'خطا در اشتراک‌گذاری صورتحساب', variant: 'destructive' });
    } finally {
      setSharing(false);
    }
  };

  const [zoom, setZoom] = useState(1);
  const changeZoom = (delta: number) =>
    setZoom(z => Math.min(1.5, Math.max(0.4, Math.round((z + delta) * 10) / 10)));

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <FileText className="h-4 w-4 ml-1" />
          مشاهده/پرینت صورتحساب
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center justify-between flex-wrap gap-2">
            <span>پیش‌نمایش صورتحساب شماره {fmt(props.statementNumber)}</span>
            <div className="flex gap-2 flex-wrap items-center">
              <div className="flex items-center gap-1 border rounded-md px-1">
                <Button onClick={() => changeZoom(-0.1)} variant="ghost" size="sm" disabled={zoom <= 0.4} title="کوچک‌نمایی">
                  <ZoomOut className="h-4 w-4" />
                </Button>
                <button
                  type="button"
                  onClick={() => setZoom(1)}
                  className="text-xs min-w-[3rem] text-center"
                  title="بازگشت به اندازه واقعی"
                >
                  {Math.round(zoom * 100)}٪
                </button>
                <Button onClick={() => changeZoom(0.1)} variant="ghost" size="sm" disabled={zoom >= 1.5} title="بزرگ‌نمایی">
                  <ZoomIn className="h-4 w-4" />
                </Button>
              </div>
              <Button onClick={handleShare} variant="outline" size="sm" disabled={busy || sharing}>
                <Share2 className="h-4 w-4 ml-1" />
                {sharing ? 'در حال آماده‌سازی...' : 'اشتراک‌گذاری'}
              </Button>
              <Button onClick={handleDownloadPDF} variant="outline" size="sm" disabled={busy || sharing}>
                <Download className="h-4 w-4 ml-1" />
                {busy ? 'در حال دانلود...' : 'دانلود PDF'}
              </Button>
              <Button onClick={handlePrint} size="sm">
                <Printer className="h-4 w-4 ml-1" />
                پرینت
              </Button>
            </div>
          </DialogTitle>
        </DialogHeader>
        <div className="bg-white rounded-lg border" dir="rtl"
          dangerouslySetInnerHTML={{ __html: `${styles}${pagedHtml}` }}
          style={{ fontFamily: 'Vazirmatn, Tahoma, sans-serif', zoom }} />
      </DialogContent>
    </Dialog>
  );
};

export default StatementInvoiceDialog;
