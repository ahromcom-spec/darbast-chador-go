import stampAsset from '@/assets/ahrom_stamp_signature.png.asset.json';

/** Absolute URL of the company stamp + signature image (works in print tabs and PDF rendering). */
export const stampSignatureUrl = (): string =>
  (typeof window !== 'undefined' ? window.location.origin : '') + stampAsset.url;

/** Contents of the contractor signature box: stamp image when signed, otherwise the blank line. */
export const contractorSignatureHtml = (signed: boolean): string =>
  signed
    ? `<img src="${stampSignatureUrl()}" alt="مهر و امضای داربست فلزی اهرم" crossorigin="anonymous" style="display:block;margin:-14px auto 0;width:150px;height:auto;" />`
    : '<div class="signature-line"></div>';
