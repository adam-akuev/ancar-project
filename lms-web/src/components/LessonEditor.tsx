import { useRef, useState, type ReactNode } from 'react';
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Image } from '@tiptap/extension-image';
import { TableKit } from '@tiptap/extension-table';
import { Placeholder } from '@tiptap/extensions';
import {
  Bold, Code2, FileUp, Heading2, Heading3, ImagePlus, Italic, Link2, List, ListOrdered, Minus, Pilcrow,
  Quote, Redo2, Strikethrough, Table2, Trash2, Undo2, Unlink,
} from 'lucide-react';
import { byteSize, compressImage, docxToHtml, htmlToMd, isImageFile, mdToHtml } from '../lib/richtext';
import { Button, confirmDialog, cx, toast } from './ui';

interface Props {
  /** Markdown — в таком виде урок хранится на бэкенде */
  value: string;
  onChange: (markdown: string) => void;
  /** Вызывается после импорта .docx, если в документе найден заголовок */
  onImportTitle?: (title: string) => void;
  placeholder?: string;
  /** Короткая панель без импорта и таблиц — для описания курса */
  compact?: boolean;
  minHeight?: number;
}

const HEAVY_BYTES = 3_500_000;

export function LessonEditor({ value, onChange, onImportTitle, placeholder, compact, minHeight = 420 }: Props) {
  const [importing, setImporting] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [heavy, setHeavy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const docxInput = useRef<HTMLInputElement>(null);
  const onChangeRef = useRef(onChange);
  const editorRef = useRef<Editor | null>(null);
  onChangeRef.current = onChange;

  const insertImages = async (ed: Editor, files: File[], pos?: number) => {
    const images = files.filter(isImageFile);
    if (!images.length) return false;
    for (const f of images) {
      try {
        const src = await compressImage(f);
        const chain = ed.chain().focus();
        (pos != null ? chain.insertContentAt(pos, { type: 'image', attrs: { src, alt: f.name.replace(/\.[^.]+$/, '') } }) : chain.setImage({ src, alt: f.name.replace(/\.[^.]+$/, '') })).run();
      } catch {
        toast.error(`Не удалось вставить картинку «${f.name}»`);
      }
    }
    return true;
  };

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        underline: false, // подчёркивание не сохраняется в Markdown — не обещаем того, что потеряется
        link: { openOnClick: false, autolink: true, defaultProtocol: 'https' },
      }),
      Image.configure({ allowBase64: true }),
      TableKit.configure({ table: { resizable: false } }),
      Placeholder.configure({ placeholder: placeholder ?? 'Начните писать урок здесь. Можно просто вставить текст из Word.' }),
    ],
    content: mdToHtml(value),
    editorProps: {
      attributes: {
        class: 'prose prose-kursor max-w-none lesson-editor-content focus:outline-none',
        'aria-label': 'Текст урока',
      },
      // Вставка из Word: картинки там ссылаются на локальные файлы (file:///) — их всё равно не загрузить
      transformPastedHTML: (html) => html.replace(/<img[^>]+src=["']file:[^"']*["'][^>]*>/gi, '').replace(/<!--[\s\S]*?-->/g, ''),
      handlePaste: (_view, event) => {
        const files = Array.from(event.clipboardData?.files ?? []);
        if (files.some(isImageFile) && editorRef.current) {
          void insertImages(editorRef.current, files);
          return true;
        }
        return false;
      },
      handleDrop: (view, event) => {
        const files = Array.from(event.dataTransfer?.files ?? []);
        if (!files.some(isImageFile) || !editorRef.current) return false;
        const pos = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos;
        void insertImages(editorRef.current, files, pos);
        return true;
      },
    },
    onUpdate: ({ editor }) => {
      const md = htmlToMd(editor.getHTML());
      setHeavy(byteSize(md) > HEAVY_BYTES);
      onChangeRef.current(md);
    },
  });
  editorRef.current = editor;

  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      h2: e.isActive('heading', { level: 2 }),
      h3: e.isActive('heading', { level: 3 }),
      p: e.isActive('paragraph'),
      bold: e.isActive('bold'),
      italic: e.isActive('italic'),
      strike: e.isActive('strike'),
      bullet: e.isActive('bulletList'),
      ordered: e.isActive('orderedList'),
      quote: e.isActive('blockquote'),
      code: e.isActive('codeBlock'),
      link: e.isActive('link'),
      table: e.isActive('table'),
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });

  if (!editor || !state) return null;
  const run = (fn: (c: ReturnType<Editor['chain']>) => ReturnType<Editor['chain']>) => fn(editor.chain().focus()).run();

  const importDocx = async (file: File) => {
    if (!/\.docx$/i.test(file.name)) {
      toast.error('Нужен файл Word в формате .docx. Старый формат .doc откройте в Word и сохраните как .docx.');
      return;
    }
    setImporting(true);
    try {
      const res = await docxToHtml(file);
      const replace = editor.isEmpty || (await confirmDialog({ title: 'Как вставить документ?', text: 'Можно заменить текущий текст урока содержимым файла или добавить его в конец.', confirmLabel: 'Заменить текст', cancelLabel: 'Добавить в конец' }));
      if (replace) editor.commands.setContent(res.html, { emitUpdate: true });
      else editor.chain().focus('end').insertContent(res.html).run();
      if (res.title) onImportTitle?.(res.title);
      toast.success(`Файл «${file.name}» загружен. Проверьте текст и нажмите «Сохранить».`);
    } catch {
      toast.error('Не удалось прочитать файл. Убедитесь, что это документ Word (.docx) и он не защищён паролем.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="rounded-2xl border border-line bg-surface overflow-hidden focus-within:border-accent focus-within:ring-4 focus-within:ring-accent/15 transition">
      {/* Панель инструментов */}
      <div className="sticky top-0 z-10 bg-surface-2/95 backdrop-blur border-b border-line px-2 py-2 flex flex-wrap items-center gap-1" role="toolbar" aria-label="Оформление текста">
        <Group>
          <Tool label="Заголовок" icon={<Heading2 />} active={state.h2} onClick={() => run((c) => c.toggleHeading({ level: 2 }))} />
          <Tool label="Подзаголовок" icon={<Heading3 />} active={state.h3} onClick={() => run((c) => c.toggleHeading({ level: 3 }))} />
          <Tool label="Обычный текст" icon={<Pilcrow />} active={state.p && !state.bullet && !state.ordered && !state.quote} onClick={() => run((c) => c.setParagraph())} />
        </Group>
        <Group>
          <Tool label="Жирный" icon={<Bold />} active={state.bold} onClick={() => run((c) => c.toggleBold())} hotkey="Ctrl+B" />
          <Tool label="Курсив" icon={<Italic />} active={state.italic} onClick={() => run((c) => c.toggleItalic())} hotkey="Ctrl+I" />
          {!compact && <Tool label="Зачёркнутый" icon={<Strikethrough />} active={state.strike} onClick={() => run((c) => c.toggleStrike())} iconOnly />}
        </Group>
        <Group>
          <Tool label="Список" icon={<List />} active={state.bullet} onClick={() => run((c) => c.toggleBulletList())} />
          <Tool label="Нумерация" icon={<ListOrdered />} active={state.ordered} onClick={() => run((c) => c.toggleOrderedList())} />
          <Tool label="Цитата" icon={<Quote />} active={state.quote} onClick={() => run((c) => c.toggleBlockquote())} />
          {!compact && <Tool label="Код" icon={<Code2 />} active={state.code} onClick={() => run((c) => c.toggleCodeBlock())} />}
        </Group>
        <Group>
          <Tool label="Ссылка" icon={<Link2 />} active={state.link || linkOpen} onClick={() => setLinkOpen((o) => !o)} />
          <Tool label="Картинка" icon={<ImagePlus />} onClick={() => fileInput.current?.click()} />
          {!compact && <Tool label="Таблица" icon={<Table2 />} active={state.table} onClick={() => run((c) => c.insertTable({ rows: 3, cols: 3, withHeaderRow: true }))} />}
          {!compact && <Tool label="Линия" icon={<Minus />} onClick={() => run((c) => c.setHorizontalRule())} iconOnly />}
        </Group>
        <Group>
          <Tool label="Отменить" icon={<Undo2 />} disabled={!state.canUndo} onClick={() => run((c) => c.undo())} iconOnly hotkey="Ctrl+Z" />
          <Tool label="Вернуть" icon={<Redo2 />} disabled={!state.canRedo} onClick={() => run((c) => c.redo())} iconOnly hotkey="Ctrl+Y" />
        </Group>
        {!compact && (
          <div className="ml-auto">
            <Button size="sm" variant="secondary" icon={<FileUp className="size-4" />} loading={importing} onClick={() => docxInput.current?.click()}>
              Загрузить из Word
            </Button>
          </div>
        )}
        <input ref={fileInput} type="file" accept="image/*" multiple hidden onChange={(e) => { void insertImages(editor, Array.from(e.target.files ?? [])); e.target.value = ''; }} />
        <input ref={docxInput} type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void importDocx(f); e.target.value = ''; }} />
      </div>

      {linkOpen && <LinkBar editor={editor} onClose={() => setLinkOpen(false)} />}

      {state.table && (
        <div className="flex flex-wrap items-center gap-1 px-3 py-2 border-b border-line bg-accent-soft/50 text-sm">
          <span className="font-semibold text-muted mr-1">Таблица:</span>
          <Button size="sm" variant="ghost" onClick={() => run((c) => c.addRowAfter())}>+ строка</Button>
          <Button size="sm" variant="ghost" onClick={() => run((c) => c.addColumnAfter())}>+ столбец</Button>
          <Button size="sm" variant="ghost" onClick={() => run((c) => c.deleteRow())}>− строка</Button>
          <Button size="sm" variant="ghost" onClick={() => run((c) => c.deleteColumn())}>− столбец</Button>
          <Button size="sm" variant="danger" icon={<Trash2 className="size-3.5" />} onClick={() => run((c) => c.deleteTable())}>Удалить таблицу</Button>
        </div>
      )}

      <div className="px-5 sm:px-8 py-6 cursor-text" style={{ minHeight }} onClick={() => !editor.isFocused && editor.commands.focus()}>
        <EditorContent editor={editor} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-t border-line text-xs text-muted">
        <span>Пишите как в Word: выделите текст и нажмите кнопку сверху. Картинку можно перетащить или вставить через Ctrl+V.</span>
        {heavy && <span className="text-danger font-semibold">Урок получается тяжёлым из-за картинок — лучше разбить его на несколько.</span>}
      </div>
    </div>
  );
}

function Group({ children }: { children: ReactNode }) {
  return <div className="flex items-center gap-0.5 pr-1 mr-1 border-r border-line last:border-0">{children}</div>;
}

function Tool({ label, icon, onClick, active, disabled, iconOnly, hotkey }: { label: string; icon: ReactNode; onClick: () => void; active?: boolean; disabled?: boolean; iconOnly?: boolean; hotkey?: string }) {
  return (
    <button
      type="button"
      // mousedown вместо click — не сбрасываем выделение текста в редакторе
      onMouseDown={(e) => { e.preventDefault(); if (!disabled) onClick(); }}
      onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && !disabled) { e.preventDefault(); onClick(); } }}
      disabled={disabled}
      aria-pressed={active}
      aria-label={label}
      title={hotkey ? `${label} (${hotkey})` : label}
      className={cx(
        'inline-flex items-center gap-1.5 h-10 rounded-lg text-[13px] font-semibold whitespace-nowrap transition [&_svg]:size-[18px] [&_svg]:shrink-0',
        iconOnly ? 'w-10 justify-center' : 'px-2.5',
        active ? 'bg-ink text-bg' : 'text-ink hover:bg-surface',
        disabled && 'opacity-35 pointer-events-none',
      )}
    >
      {icon}
      {!iconOnly && <span className="hidden sm:inline">{label}</span>}
    </button>
  );
}

function LinkBar({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const current = (editor.getAttributes('link').href as string | undefined) ?? '';
  const [url, setUrl] = useState(current);
  const apply = () => {
    const v = url.trim();
    if (!v) return;
    const href = /^(https?:|mailto:)/i.test(v) ? v : `https://${v}`;
    if (editor.state.selection.empty && !editor.isActive('link')) {
      // Ничего не выделено — вставляем сам адрес как ссылку
      editor.chain().focus().insertContent({ type: 'text', text: v, marks: [{ type: 'link', attrs: { href } }] }).run();
    } else {
      editor.chain().focus().extendMarkRange('link').setLink({ href }).run();
    }
    onClose();
  };
  return (
    <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-b border-line bg-surface">
      <label htmlFor="lesson-link-url" className="text-sm font-semibold">Адрес ссылки</label>
      <input
        id="lesson-link-url"
        autoFocus
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); apply(); } if (e.key === 'Escape') onClose(); }}
        placeholder="например, ru.wikipedia.org/wiki/Java"
        className="flex-1 min-w-48 h-10 bg-surface border border-line rounded-lg px-3 text-sm focus:outline-none focus:border-accent"
      />
      <Button size="sm" onClick={apply} disabled={!url.trim()}>Добавить</Button>
      {editor.isActive('link') && (
        <Button size="sm" variant="ghost" icon={<Unlink className="size-4" />} onClick={() => { editor.chain().focus().extendMarkRange('link').unsetLink().run(); onClose(); }}>
          Убрать
        </Button>
      )}
      <Button size="sm" variant="ghost" onClick={onClose}>Отмена</Button>
    </div>
  );
}
