import 'server-only';
import type { PDFFont } from 'pdf-lib';

const REPLACEMENTS: Record<string, string> = {
  '\u2018': "'",
  '\u2019': "'",
  '\u201C': '"',
  '\u201D': '"',
  '\u2013': '-',
  '\u2014': '-',
  '\u2026': '...',
  '\u2022': '*',
  '\u2192': '->',
  '\u00A0': ' ',
};

export function toPdfSafeText(font: PDFFont, text: string): string {
  const normalized = Array.from(text)
    .map((ch) => REPLACEMENTS[ch] ?? ch)
    .join('');

  let out = '';
  for (const ch of normalized) {
    if (ch === '\n' || ch === '\r' || ch === '\t') {
      out += ' ';
      continue;
    }
    try {
      font.widthOfTextAtSize(ch, 10);
      out += ch;
    } catch {
      out += '?';
    }
  }
  return out;
}
