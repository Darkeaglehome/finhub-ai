// Sembol ve para biriminden görüntülenecek simgeyi seçer.
// .IS uzantılı BIST hisseleri TL, diğerleri $ gösterilir.
export function getCurrencySymbol(symbol?: string | null, currency?: string | null): string {
  const cur = (currency || '').toUpperCase();
  if (cur === 'TRY') return '₺';
  if (cur) return '$';
  return (symbol || '').toUpperCase().endsWith('.IS') ? '₺' : '$';
}
