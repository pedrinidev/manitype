import { getLocale } from './i18n';

const localeTag = (): string => (getLocale() === 'es' ? 'es-ES' : 'en-US');

export function num(value: number | null | undefined, decimals = 0): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return new Intl.NumberFormat(localeTag(), { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(value);
}

export function compact(value: number): string {
  return new Intl.NumberFormat(localeTag(), { notation: 'compact', maximumFractionDigits: 1 }).format(value);
}

export function percent(value: number | null | undefined, decimals = 1): string {
  if (value === null || value === undefined) return '—';
  return `${num(value, decimals)}${getLocale() === 'es' ? ' %' : '%'}`;
}

export function date(value: string | Date | null | undefined, style: 'short' | 'long' = 'short'): string {
  if (!value) return '—';
  const d = typeof value === 'string' ? new Date(value) : value;
  return new Intl.DateTimeFormat(localeTag(), style === 'long' ? { dateStyle: 'long' } : { dateStyle: 'medium', timeStyle: 'short' }).format(d);
}

/** Duración legible: 45 s, 3 min 20 s, 2 h 5 min. */
export function duration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const hours = Math.floor(s / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  const seconds = s % 60;
  if (hours > 0) return `${hours} h ${minutes} min`;
  if (minutes > 0) return seconds ? `${minutes} min ${seconds} s` : `${minutes} min`;
  return `${seconds} s`;
}

/** Tiempo relativo: "hace 3 min", "in 2 h". */
export function relative(value: string | Date, now = Date.now()): string {
  const target = typeof value === 'string' ? new Date(value).getTime() : value.getTime();
  const diff = Math.round((target - now) / 1000);
  const rtf = new Intl.RelativeTimeFormat(localeTag(), { numeric: 'auto' });
  const abs = Math.abs(diff);
  if (abs < 60) return rtf.format(diff, 'second');
  if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour');
  return rtf.format(Math.round(diff / 86400), 'day');
}

/** Nombre del país a partir del código ISO (Intl.DisplayNames). */
export function countryName(code: string | null | undefined): string {
  if (!code) return '';
  try {
    return new Intl.DisplayNames([localeTag()], { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** Bandera emoji a partir del código ISO de país. */
export function flag(code: string | null | undefined): string {
  if (!code || !/^[A-Z]{2}$/.test(code)) return '';
  return String.fromCodePoint(...[...code].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}

/** Lista de códigos de país ISO‑3166 conocidos por el navegador, ordenada por nombre. */
export function countryList(): { code: string; name: string }[] {
  const codes: string[] = [];
  for (let a = 65; a <= 90; a++) for (let b = 65; b <= 90; b++) codes.push(String.fromCharCode(a, b));
  const names = new Intl.DisplayNames([localeTag()], { type: 'region', fallback: 'none' });
  return codes
    .map((code) => {
      try {
        return { code, name: names.of(code) ?? '' };
      } catch {
        return { code, name: '' };
      }
    })
    .filter((c) => c.name && c.name !== c.code && !/^\d/.test(c.name))
    .sort((x, y) => x.name.localeCompare(y.name, localeTag()));
}
