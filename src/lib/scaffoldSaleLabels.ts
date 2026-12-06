// Persian-first names for the goods sold through «فروش اجناس داربست».
// Digits are Persian so a left-to-right dropdown can never pull the number away
// from its unit word: «۶ متری» stays one readable unit.
import { parseLocalizedNumber } from '@/lib/numberParsing';

export const SCAFFOLD_SALE_ITEMS: { k: string; l: string }[] = [
  { k: 'pipe6', l: '۶ متری' },
  { k: 'pipe5', l: '۵ متری' },
  { k: 'pipe4', l: '۴ متری' },
  { k: 'pipe3', l: '۳ متری' },
  { k: 'pipe2', l: '۲ متری' },
  { k: 'pipe1', l: '۱ متری' },
  { k: 'mold1', l: 'قالب یک متری' },
  { k: 'mold70', l: 'قالب ۷۰ سانتی' },
  { k: 'mold50', l: 'قالب ۵۰ سانتی' },
  { k: 'mold30', l: 'قالب ۳۰ سانتی' },
  { k: 'clamp', l: 'بست چهارپیچ داربست' },
  { k: 'coupler', l: 'رابط داربست' },
];

// Pricing rows are keyed by these keys, so they must never change with the text.
export const SCAFFOLD_SALE_KEYS = [
  'pipe6', 'pipe5', 'pipe4', 'pipe3', 'pipe2', 'pipe1',
  'mold1', 'mold70', 'mold50', 'mold30', 'clamp', 'coupler',
] as const;

// A freshly added goods row always starts at zero: the customer decides how many
// of each item they actually want, and an untouched row bills nothing.
export const DEFAULT_SALE_QTY = '0';

// Quantity text may arrive in Persian or English digits, so it is parsed the same
// way everywhere and anything unreadable counts as zero.
export const saleQty = (raw?: string) => Number(parseLocalizedNumber(raw || '0')) || 0;
