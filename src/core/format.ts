const SUFFIXES = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc', 'Ud', 'Dd', 'Td'];

/** 1234 donne « 1,23 K ». Trois chiffres significatifs, virgule française, jamais arrondi au-dessus. */
export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return '∞';
  if (value < 0) return `-${formatNumber(-value)}`;
  if (value < 1000) return String(Math.floor(value + 1e-9));
  let tier = Math.floor(Math.log10(value) / 3);
  let scaled = value / 1000 ** tier;
  if (scaled >= 1000) { tier++; scaled /= 1000; }
  if (scaled < 1) { tier--; scaled *= 1000; }
  if (tier >= SUFFIXES.length) return value.toExponential(2).replace('.', ',').replace('e+', 'e');
  const digits = scaled < 10 ? 2 : scaled < 100 ? 1 : 0;
  const factor = 10 ** digits;
  const cut = Math.floor(scaled * factor + 1e-6) / factor;
  return `${cut.toFixed(digits).replace('.', ',')}\u00a0${SUFFIXES[tier]}`;
}

/** Pour les prix et les seuils, qui ne bougent pas : « 1,5 K » plutôt que « 1,50 K ». */
export function formatTidy(value: number): string {
  return formatNumber(value).replace(/,(\d*?)0+(?=\u00a0)/, (_, kept: string) => (kept ? `,${kept}` : ''));
}

/** Débit : garde une décimale sous 100. */
export function formatRate(value: number): string {
  if (value > 0 && value < 100) {
    const v = Math.floor(value * 10 + 1e-6) / 10;
    return (Number.isInteger(v) ? String(v) : v.toFixed(1)).replace('.', ',');
  }
  return formatNumber(value);
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  if (h > 0) return m > 0 ? `${h} h ${String(m).padStart(2, '0')} min` : `${h} h`;
  if (m > 0) return s % 60 > 0 && m < 10 ? `${m} min ${String(s % 60).padStart(2, '0')} s` : `${m} min`;
  return `${s} s`;
}

export function formatPercent(ratio: number): string {
  const v = Math.round(ratio * 1000) / 10;
  return `${String(v).replace('.', ',')}\u00a0%`;
}

/** Taux de conversion : « 1,75 », « 19,8 », sans zéros inutiles. */
export function formatRatio(value: number): string {
  if (value >= 100) return formatNumber(value);
  const cut = (Math.floor(value * (value < 10 ? 100 : 10) + 1e-6) / (value < 10 ? 100 : 10));
  return String(cut).replace('.', ',');
}

/** Part d'un total, sans décimale : « 49 % », « < 1 % ». */
export function formatShare(ratio: number): string {
  return ratio > 0 && ratio < 0.01 ? '<\u00a01\u00a0%' : `${Math.round(ratio * 100)}\u00a0%`;
}
