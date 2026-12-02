/**
 * Мост между визуальным редактором (HTML) и тем, что хранит бэкенд (Markdown).
 * Преподаватель видит обычный «вордовский» редактор, а в БД, как и раньше, лежит Markdown —
 * старые уроки открываются без миграции, а отображение уроков студентам не меняется.
 */
import { marked } from 'marked';
import TurndownService from 'turndown';
import { gfm } from '@joplin/turndown-plugin-gfm';

marked.setOptions({ gfm: true, breaks: false });

export function mdToHtml(md: string): string {
  if (!md.trim()) return '';
  return marked.parse(md, { async: false }) as string;
}

const turndown = new TurndownService({
  headingStyle: 'atx',
  bulletListMarker: '-',
  codeBlockStyle: 'fenced',
  emDelimiter: '*',
  strongDelimiter: '**',
  hr: '---',
});
turndown.use(gfm);
// Пустые абзацы, которые оставляет редактор, не превращаем в лишние пустые строки
turndown.addRule('emptyParagraph', {
  filter: (node) => node.nodeName === 'P' && !node.textContent?.trim() && !node.querySelector('img'),
  replacement: () => '\n',
});

// Пункт списка без лишних отступов: «- текст», а не «-   текст»
turndown.addRule('tightListItem', {
  filter: 'li',
  replacement: (content, node) => {
    const parent = node.parentNode as HTMLElement | null;
    let prefix = '- ';
    if (parent?.nodeName === 'OL') {
      const start = Number(parent.getAttribute('start') || 1);
      prefix = `${start + Array.prototype.indexOf.call(parent.children, node)}. `;
    }
    const body = content.replace(/^\n+/, '').replace(/\n+$/, '\n').replace(/\n/gm, '\n' + ' '.repeat(prefix.length));
    return prefix + body + (node.nextSibling && !/\n$/.test(body) ? '\n' : '');
  },
});

export function htmlToMd(html: string): string {
  // Редактор оборачивает каждый пункт списка и ячейку таблицы в <p> — для Markdown это лишние пустые строки
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('li, td, th').forEach((cell) => {
    const ps = Array.from(cell.children).filter((c) => c.nodeName === 'P');
    if (ps.length === 1) ps[0].replaceWith(...Array.from(ps[0].childNodes));
  });
  // В Markdown у таблицы обязательна строка-шапка. GFM-плагин узнаёт её только в <thead>,
  // а TipTap и Word кладут первую строку в <tbody> — тогда появляется пустая шапка.
  // Делаем шапкой первую строку (в таблицах из Word это почти всегда заголовки столбцов).
  doc.querySelectorAll('table').forEach((table) => {
    table.querySelectorAll('colgroup').forEach((c) => c.remove());
    if (table.tHead) return;
    const first = table.tBodies[0]?.rows[0];
    if (!first) return;
    Array.from(first.cells).forEach((c) => {
      if (c.nodeName === 'TH') return;
      const th = doc.createElement('th');
      th.innerHTML = c.innerHTML.replace(/^<strong>([\s\S]*)<\/strong>$/, '$1'); // шапка и так жирная
      c.replaceWith(th);
    });
    table.createTHead().appendChild(first);
  });
  return turndown.turndown(doc.body.innerHTML).replace(/\n{3,}/g, '\n\n').trim();
}

/* ---------------- Картинки ---------------- */

const MAX_SIDE = 1280;

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

/**
 * Уменьшает картинку до 1280 px по большей стороне и пережимает в JPEG.
 * Пока у бэкенда нет файлового хранилища, картинки живут прямо в тексте урока,
 * поэтому размер важен: фото с телефона 5 МБ превращается примерно в 150–250 КБ.
 */
export async function compressImage(file: Blob): Promise<string> {
  if (file.type === 'image/svg+xml' || file.type === 'image/gif' || file.size < 120_000) return readAsDataUrl(file);
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff'; // прозрачный PNG → белый фон, а не чёрный в JPEG
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.82);
}

export const isImageFile = (f: File) => f.type.startsWith('image/');

/* ---------------- Импорт из Word ---------------- */

export interface DocxImport {
  html: string;
  title: string | null;
  warnings: string[];
}

/** Превращает .docx в HTML: заголовки, списки, таблицы, жирный/курсив и картинки (сжатыми). */
export async function docxToHtml(file: File): Promise<DocxImport> {
  const mammoth = (await import('mammoth')).default;
  const arrayBuffer = await file.arrayBuffer();
  const result = await mammoth.convertToHtml(
    { arrayBuffer },
    {
      // Стандартные стили Word → наши заголовки
      styleMap: [
        "p[style-name='Title'] => h1:fresh",
        "p[style-name='Заголовок'] => h1:fresh",
        "p[style-name='Subtitle'] => h2:fresh",
        "p[style-name='Подзаголовок'] => h2:fresh",
      ],
      convertImage: mammoth.images.imgElement(async (image) => {
        const base64 = await image.read('base64');
        const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
        const src = await compressImage(new Blob([bytes], { type: image.contentType }));
        return { src };
      }),
    },
  );

  // Первый заголовок документа становится названием урока
  const doc = new DOMParser().parseFromString(result.value, 'text/html');
  const first = doc.body.querySelector('h1, h2');
  let title: string | null = null;
  if (first?.textContent?.trim()) {
    title = first.textContent.trim().slice(0, 150);
    if (first === doc.body.firstElementChild) first.remove();
  }
  // h1 внутри урока не нужен — название уже показано над уроком
  doc.body.querySelectorAll('h1').forEach((h) => {
    const h2 = doc.createElement('h2');
    h2.innerHTML = h.innerHTML;
    h.replaceWith(h2);
  });

  const warnings = result.messages.filter((m) => m.type === 'warning').map((m) => m.message);
  return { html: doc.body.innerHTML, title, warnings };
}

/** Примерный размер урока в байтах — чтобы предупредить о слишком тяжёлых картинках. */
export const byteSize = (s: string) => new Blob([s]).size;
