const rub = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 });
const date = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
const dateTime = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export const fmtPrice = (p: number | null | undefined) => (p == null || Number(p) === 0 ? 'Бесплатно' : rub.format(Number(p)));
export const fmtDate = (s: string | null | undefined) => (s ? date.format(new Date(s)) : '—');
export const fmtDateTime = (s: string | null | undefined) => (s ? dateTime.format(new Date(s)) : '—');

export function plural(n: number, one: string, few: string, many: string) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return few;
  return many;
}
export const lessonsWord = (n: number) => `${n} ${plural(n, 'урок', 'урока', 'уроков')}`;

/** Короткий текст описания без markdown-разметки — для карточек */
export const plainText = (md: string | null | undefined, max = 160) => {
  const t = (md ?? '').replace(/[#>*_`~\-[\]()!]/g, '').replace(/\s+/g, ' ').trim();
  return t.length > max ? t.slice(0, max).trimEnd() + '…' : t;
};

/** Стабильный «обложечный» оттенок по id курса — у курсов нет картинок */
export const coverHue = (id: number) => [32, 158, 210, 268, 340, 12, 190, 90][id % 8];
