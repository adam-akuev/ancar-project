import { useState } from 'react';
import { Bot, Check, ChevronDown, EyeOff, FlaskConical, Plus, Trash2, Wand2, X } from 'lucide-react';
import type { CodeLanguage, LessonRequest, TaskTest } from '../api/types';
import { LANGUAGE_LABEL, fmtValue, runTests, type TestResult } from '../lib/runner';
import { CodeEditor } from './LazyCodeEditor';
import { Button, Card, Input, Select, Textarea, cx, toast } from './ui';

/** Строка таблицы тестов в редакторе: аргументы и ответ — текстом в формате JSON */
export interface TestRow {
  args: string;
  expected: string;
  hidden: boolean;
}

export interface TaskDraft {
  language: CodeLanguage;
  functionName: string;
  starterCode: string;
  rows: TestRow[];
  hints: [string, string, string];
  /** «Найди ошибку у ИИ»: пустой buggyCode — режим выключен */
  buggyCode: string;
  /** Номера строк с ошибкой через запятую, например «4» или «4, 5» */
  bugLines: string;
  bugExplanation: string;
}

const HINT_LABELS = ['Подсказка 1 — направление', 'Подсказка 2 — идея', 'Подсказка 3 — псевдокод'] as const;

export function starterTemplate(lang: CodeLanguage, fn: string) {
  const name = fn || 'solve';
  if (lang === 'java') return `class Solution {\n    public static int ${name}(int[] nums) {\n        // ваш код\n        return 0;\n    }\n}\n`;
  if (lang === 'javascript') return `function ${name}(nums) {\n  // ваш код\n}\n`;
  return `def ${name}(nums):\n    # ваш код\n    pass\n`;
}

export const emptyTask = (): TaskDraft => ({
  language: 'java',
  functionName: 'solve',
  starterCode: starterTemplate('java', 'solve'),
  rows: [{ args: '', expected: '', hidden: false }],
  hints: ['', '', ''],
  buggyCode: '',
  bugLines: '',
  bugExplanation: '',
});

export function taskFromLesson(l: { language?: CodeLanguage | null; functionName?: string | null; starterCode?: string | null; tests?: TaskTest[] | null; hints?: string[] | null; buggyCode?: string | null; bugLines?: number[] | null; bugExplanation?: string | null }): TaskDraft {
  const lang = l.language ?? 'java';
  const fn = l.functionName ?? 'solve';
  const h = l.hints ?? [];
  return {
    language: lang,
    functionName: fn,
    starterCode: l.starterCode ?? starterTemplate(lang, fn),
    rows: l.tests?.length
      ? l.tests.map((t) => ({ args: JSON.stringify(t.args).slice(1, -1), expected: JSON.stringify(t.expected), hidden: !!t.hidden }))
      : [{ args: '', expected: '', hidden: false }],
    hints: [h[0] ?? '', h[1] ?? '', h[2] ?? ''],
    buggyCode: l.buggyCode ?? '',
    bugLines: (l.bugLines ?? []).join(', '),
    bugExplanation: l.bugExplanation ?? '',
  };
}

/** Проверяет форму задачи и превращает её в поля LessonRequest. Ошибку возвращает текстом. */
export function taskToRequest(
  t: TaskDraft,
  /** Для прогона эталоном: пустой ответ допустим, его подставит эталон */
  opts: { allowEmptyExpected?: boolean } = {},
): { fields: Pick<LessonRequest, 'type' | 'language' | 'functionName' | 'starterCode' | 'tests' | 'hints' | 'buggyCode' | 'bugLines' | 'bugExplanation'> } | { error: string } {
  if (!/^[A-Za-z_$][\w$]*$/.test(t.functionName)) return { error: 'Имя функции — латиница, цифры и _, например twoSum' };
  const rows = t.rows.filter((r) => r.args.trim() || r.expected.trim());
  if (!rows.length) return { error: 'Добавьте хотя бы один тест' };
  const tests: TaskTest[] = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    let args: unknown;
    let expected: unknown;
    try {
      args = JSON.parse(`[${r.args}]`);
    } catch {
      return { error: `Тест ${i + 1}: аргументы — не JSON. Пример: [2, 7, 11], 9` };
    }
    try {
      expected = opts.allowEmptyExpected && !r.expected.trim() ? null : JSON.parse(r.expected);
    } catch {
      return { error: `Тест ${i + 1}: ожидаемый ответ — не JSON. Строки пишите в кавычках: "olleh"` };
    }
    tests.push({ args: args as unknown[], expected, hidden: r.hidden });
  }
  if (!opts.allowEmptyExpected && tests.every((x) => x.hidden)) return { error: 'Хотя бы один тест должен быть открытым — по нему ученик поймёт формат' };
  const hints = t.hints.map((h) => h.trim()).filter(Boolean);
  // «Найди ошибку у ИИ» — только если есть код с ошибкой
  const buggyCode = t.buggyCode.trim() ? t.buggyCode : null;
  let bugLines: number[] | null = null;
  if (buggyCode) {
    bugLines = t.bugLines.split(/[,\s]+/).filter(Boolean).map(Number);
    const total = buggyCode.replace(/\n$/, '').split('\n').length;
    if (!bugLines.length || bugLines.some((n) => !Number.isInteger(n) || n < 1 || n > total)) return { error: `«Найди ошибку у ИИ»: укажите номера строк с ошибкой от 1 до ${total}, например 4` };
    if (!t.bugExplanation.trim()) return { error: '«Найди ошибку у ИИ»: напишите разбор ошибки — ученик увидит его в конце' };
  }
  return { fields: { type: 'PRACTICE', language: t.language, functionName: t.functionName, starterCode: t.starterCode, tests, hints, buggyCode, bugLines, bugExplanation: buggyCode ? t.bugExplanation.trim() : null } };
}

export function TaskEditor({ value, onChange }: { value: TaskDraft; onChange: (v: TaskDraft) => void }) {
  const [reference, setReference] = useState('');
  const [check, setCheck] = useState<TestResult[] | null>(null);
  const [checking, setChecking] = useState(false);
  const set = (patch: Partial<TaskDraft>) => onChange({ ...value, ...patch });
  const setRow = (i: number, patch: Partial<TestRow>) => set({ rows: value.rows.map((r, j) => (j === i ? { ...r, ...patch } : r)) });

  const changeLanguage = (lang: CodeLanguage) => {
    // Стартовый код меняем на шаблон, только если учитель его ещё не трогал
    const untouched = !value.starterCode.trim() || value.starterCode === starterTemplate(value.language, value.functionName);
    set({ language: lang, starterCode: untouched ? starterTemplate(lang, value.functionName) : value.starterCode });
    setCheck(null);
  };
  const changeName = (fn: string) => {
    const untouched = value.starterCode === starterTemplate(value.language, value.functionName);
    set({ functionName: fn, starterCode: untouched ? starterTemplate(value.language, fn) : value.starterCode });
  };

  const runReference = async () => {
    const parsed = taskToRequest(value, { allowEmptyExpected: true });
    if ('error' in parsed) return toast.error(parsed.error);
    if (!reference.trim()) return toast.error('Вставьте эталонное решение');
    setChecking(true);
    setCheck([]);
    try {
      setCheck(await runTests(value.language, reference, value.functionName, parsed.fields.tests!, (r) => setCheck((p) => [...(p ?? []), r])));
    } catch (e) {
      toast.error(String(e));
      setCheck(null);
    } finally {
      setChecking(false);
    }
  };

  /** Ответы эталона → в колонку «Ожидается»: учитель пишет только входные данные */
  const fillExpected = () => {
    if (!check) return;
    const filled = value.rows.filter((r) => r.args.trim() || r.expected.trim());
    const rows = filled.map((r, i) => (check[i] && 'actual' in check[i] && check[i].status !== 'error' ? { ...r, expected: JSON.stringify(check[i].actual) } : r));
    set({ rows });
    setCheck(null);
    toast.success('Ответы эталонного решения подставлены в тесты');
  };

  const passed = check?.filter((r) => r.status === 'passed').length ?? 0;
  const canFill = !!check && !checking && check.some((r) => r.status === 'failed');

  return (
    <div className="space-y-5">
      <div className="grid sm:grid-cols-2 gap-4">
        <Select label="Язык" value={value.language} onChange={(e) => changeLanguage(e.target.value as CodeLanguage)}>
          {(Object.keys(LANGUAGE_LABEL) as CodeLanguage[]).map((l) => (
            <option key={l} value={l}>
              {LANGUAGE_LABEL[l]}
              {l === 'java' ? ' (проверка на сервере)' : ' (проверка в браузере)'}
            </option>
          ))}
        </Select>
        <Input
          label={value.language === 'java' ? 'Метод класса Solution' : 'Имя функции'}
          value={value.functionName}
          onChange={(e) => changeName(e.target.value.trim())}
          className="font-mono"
          hint="Тесты вызывают именно её"
        />
      </div>

      <div className="space-y-1.5">
        <span className="block text-[13px] font-semibold">Стартовый код — его ученик увидит в редакторе</span>
        <div className="rounded-xl border border-line overflow-hidden">
          <CodeEditor language={value.language} value={value.starterCode} onChange={(v) => set({ starterCode: v })} height={200} />
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-end justify-between gap-3">
          <div>
            <span className="block text-[13px] font-semibold">Тесты</span>
            <span className="text-xs text-muted">
              Аргументы через запятую в JSON: <code className="font-mono">[2, 7, 11], 9</code> или <code className="font-mono">"hello"</code>. Скрытые тесты ученик не видит — только результат.
            </span>
          </div>
        </div>
        <div className="hidden sm:grid grid-cols-[1fr_1fr_auto_auto] gap-2 px-1 text-[11px] font-bold uppercase tracking-wide text-faint">
          <span>Аргументы</span>
          <span>Ожидается</span>
          <span>Скрытый</span>
          <span className="w-8" />
        </div>
        {value.rows.map((r, i) => {
          const res = check?.[i];
          return (
            <div key={i} className="grid grid-cols-[1fr_auto] sm:grid-cols-[1fr_1fr_auto_auto] gap-2 items-center">
              <input
                aria-label={`Аргументы теста ${i + 1}`}
                className={cx('h-10 px-3 rounded-xl border bg-surface font-mono text-[13px] min-w-0 col-span-2 sm:col-span-1', res && res.status !== 'passed' ? 'border-danger' : 'border-line')}
                value={r.args}
                placeholder="[2, 7, 11, 15], 9"
                onChange={(e) => setRow(i, { args: e.target.value })}
              />
              <input
                aria-label={`Ожидаемый ответ теста ${i + 1}`}
                className="h-10 px-3 rounded-xl border border-line bg-surface font-mono text-[13px] min-w-0"
                value={r.expected}
                placeholder="[0, 1]"
                onChange={(e) => setRow(i, { expected: e.target.value })}
              />
              <label className="inline-flex items-center justify-center gap-1.5 h-10 px-2 text-xs font-semibold text-muted cursor-pointer" title="Скрытый тест">
                <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={r.hidden} onChange={(e) => setRow(i, { hidden: e.target.checked })} />
                <EyeOff className="size-3.5" />
              </label>
              <button
                type="button"
                aria-label={`Удалить тест ${i + 1}`}
                className="grid place-items-center size-8 rounded-lg text-muted hover:text-danger hover:bg-danger-soft disabled:opacity-30"
                disabled={value.rows.length === 1}
                onClick={() => set({ rows: value.rows.filter((_, j) => j !== i) })}
              >
                <Trash2 className="size-4" />
              </button>
            </div>
          );
        })}
        <Button variant="ghost" size="sm" icon={<Plus className="size-3.5" />} onClick={() => set({ rows: [...value.rows, { args: '', expected: '', hidden: false }] })}>
          Добавить тест
        </Button>
      </div>

      <Card className="p-4 bg-surface-2/50 space-y-3">
        <div>
          <div className="flex items-center gap-2 font-extrabold text-sm">
            <FlaskConical className="size-4 text-accent" /> Проверить тесты эталонным решением
          </div>
          <p className="text-xs text-muted mt-0.5">
            Вставьте своё правильное решение: так вы убедитесь, что тесты верные. Можно заполнить только аргументы — ответы подставит эталон. Эталон не сохраняется и ученику не показывается.
          </p>
        </div>
        <div className="rounded-xl border border-line overflow-hidden">
          <CodeEditor language={value.language} value={reference} onChange={setReference} height={180} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" loading={checking} onClick={runReference} icon={<FlaskConical className="size-3.5" />}>
            Прогнать тесты
          </Button>
          {canFill && (
            <Button variant="highlight" size="sm" onClick={fillExpected} icon={<Wand2 className="size-3.5" />}>
              Подставить ответы эталона
            </Button>
          )}
          {check && !checking && (
            <span className={cx('text-sm font-bold', passed === check.length && check.length > 0 ? 'text-success' : 'text-danger')}>
              Совпало {passed} из {check.length}
            </span>
          )}
        </div>
        {check && check.length > 0 && (
          <ul className="space-y-1 text-[13px]">
            {check.map((r) => (
              <li key={r.index} className="flex items-start gap-2">
                {r.status === 'passed' ? <Check className="size-4 text-success shrink-0 mt-0.5" /> : <X className="size-4 text-danger shrink-0 mt-0.5" />}
                <span className="font-mono min-w-0 break-all">
                  Тест {r.index + 1}:{' '}
                  {r.status === 'passed'
                    ? 'ок'
                    : r.error
                      ? r.error + (r.line ? ` (строка ${r.line})` : '')
                      : `эталон вернул ${fmtValue(r.actual, value.language)}, в тесте ${fmtValue(r.expected, value.language)}`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="space-y-3">
        <div>
          <span className="block text-[13px] font-semibold">Подсказки для ученика</span>
          <span className="text-xs text-muted">Ученик открывает их по очереди. Не пишите готовое решение — только наводите на мысль.</span>
        </div>
        {HINT_LABELS.map((label, i) => (
          <Textarea
            key={i}
            label={label}
            value={value.hints[i]}
            rows={2}
            className={i === 2 ? 'font-mono text-[13px]' : undefined}
            onChange={(e) => {
              const hints = [...value.hints] as TaskDraft['hints'];
              hints[i] = e.target.value;
              set({ hints });
            }}
          />
        ))}
      </div>

      <BugHuntEditor value={value} set={set} />
    </div>
  );
}

/** Необязательный режим «Найди ошибку у ИИ»: решение с ошибкой, строки и разбор + проверка, что тесты её ловят */
function BugHuntEditor({ value, set }: { value: TaskDraft; set: (patch: Partial<TaskDraft>) => void }) {
  const [open, setOpen] = useState(!!value.buggyCode.trim());
  const [checking, setChecking] = useState(false);
  const [verdict, setVerdict] = useState<{ ok: boolean; text: string } | null>(null);

  const check = async () => {
    const parsed = taskToRequest(value);
    if ('error' in parsed) return toast.error(parsed.error);
    if (!value.buggyCode.trim()) return toast.error('Вставьте решение с ошибкой');
    setChecking(true);
    try {
      const res = await runTests(value.language, value.buggyCode, value.functionName, parsed.fields.tests!);
      const failed = res.filter((r) => r.status !== 'passed');
      const visibleFailed = failed.filter((r) => !r.hidden).length;
      if (!failed.length) setVerdict({ ok: false, text: 'Решение с ошибкой проходит все тесты — ученик не сможет доказать ошибку. Добавьте тест, который её ловит.' });
      else
        setVerdict({
          ok: true,
          text: `Ошибку ловят ${failed.length} из ${res.length} тестов${visibleFailed ? '' : ' (только скрытые — хорошо: в примерах из условия решение выглядит рабочим)'}.`,
        });
    } finally {
      setChecking(false);
    }
  };

  return (
    <Card className="p-4 space-y-4">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="w-full flex items-center gap-3 text-left">
        <span className="grid place-items-center size-9 rounded-xl bg-accent-soft text-accent shrink-0">
          <Bot className="size-4" />
        </span>
        <span className="flex-1">
          <span className="block font-extrabold text-sm">
            «Найди ошибку у ИИ» <span className="font-semibold text-muted">— необязательно</span>
          </span>
          <span className="block text-xs text-muted">Ученик получит правдоподобное решение с ошибкой: найдёт строку, исправит, докажет тестом и объяснит.</span>
        </span>
        <ChevronDown className={cx('size-4 transition', open && 'rotate-180')} />
      </button>
      {open && (
        <>
          <div className="space-y-1.5">
            <span className="block text-[13px] font-semibold">Решение «от ИИ» с незаметной ошибкой</span>
            <div className="rounded-xl border border-line overflow-hidden">
              <CodeEditor language={value.language} value={value.buggyCode} onChange={(v) => set({ buggyCode: v })} height={200} />
            </div>
            <span className="block text-xs text-muted">Хорошая ошибка — типичная для нейросетей: граница цикла, пропущенный случай, неверный порядок действий.</span>
          </div>
          <Input label="Строки с ошибкой" value={value.bugLines} onChange={(e) => set({ bugLines: e.target.value })} placeholder="например, 4 или 4, 5" className="font-mono" hint="Ученик должен нажать на одну из них" />
          <Textarea label="Разбор ошибки" value={value.bugExplanation} onChange={(e) => set({ bugExplanation: e.target.value })} rows={3} placeholder="Почему это ошибка и как её исправить — ученик увидит после своего объяснения" />
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" loading={checking} onClick={check} icon={<FlaskConical className="size-3.5" />}>
              Проверить, что тесты ловят ошибку
            </Button>
            {value.buggyCode && (
              <Button variant="ghost" size="sm" onClick={() => { set({ buggyCode: '', bugLines: '', bugExplanation: '' }); setVerdict(null); }}>
                Убрать режим
              </Button>
            )}
          </div>
          {verdict && (
            <div className={cx('flex items-start gap-2 rounded-xl p-3 text-sm', verdict.ok ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger')}>
              {verdict.ok ? <Check className="size-4 shrink-0 mt-0.5" strokeWidth={3} /> : <X className="size-4 shrink-0 mt-0.5" />}
              <span>{verdict.text}</span>
            </div>
          )}
        </>
      )}
    </Card>
  );
}
