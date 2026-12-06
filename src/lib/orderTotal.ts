export interface OrderTotalCharges {
  basePrice?: number | null;
  approvedRenewals?: number | null;
  billableRepairs?: number | null;
  discount?: number | null;
}

/** مبلغ نهایی سفارش؛ مبلغ پایه هرگز جای تمدیدها و تعمیرها را نمی‌گیرد. */
export function calculateOrderTotal({
  basePrice,
  approvedRenewals,
  billableRepairs,
  discount,
}: OrderTotalCharges): number {
  const base = Number(basePrice) || 0;
  const renewals = Number(approvedRenewals) || 0;
  const repairs = Number(billableRepairs) || 0;
  const discountAmount = Math.max(0, Number(discount) || 0);
  return Math.max(0, base + renewals + repairs - discountAmount);
}
