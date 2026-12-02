import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Bot, Check, FlaskConical, MousePointerClick, PenLine, Search, Sparkles, Wrench, X } from 'lucide-react';
import { api } from '../api/endpoints';
import type { CodeLanguage, Lesson } from '../api/types';
import { deepEqual } from '../lib/compare';
import { LANGUAGE_LABEL, fmtValue, runTests, type TestResult } from '../lib/runner';
import { CodeEditor } from './CodeEditor';
import { Button, Card, Textarea, cx, toast } from './ui';

/**
 * «Найди ошибку у ИИ» — навык эпохи ИИ: не верить уверенному ответу, а проверять.
 *   1. найти строку с ошибкой в «решении ИИ»;
 *   2. исправить — исправление проверяется тестами задачи;
 *   3. доказать тестом: придумать вход, на котором ИИ ошибается, а исправленный код — нет
 *      (эталон — ваше исправление, уже прошедшее все тесты);
 *   4. объяснить своими словами, после чего показывается разбор преподавателя.
 * Прогресс хранится в localStorage, решение уходит в попытки (видно в аналитике и повторении).
 */

type Step = 1 | 2 | 3 | 4 | 5;

interface State {
  step: Step;
  misses: number;
  fixCode: string;
  fixRuns: number;
  args: string;
  expected: string;
  explanation: string;
  /** Текст доказательства с шага 3 */
  proof?: string;
}

const STEPS = [
  { n: 1, title: 'Где ошибка?', icon: Search },
  { n: 2, title: 'Исправьте', icon: Wrench },
  { n: 3, title: 'Докажите тестом', icon: FlaskConical },
  { n: 4, title: 'Объясните', icon: PenLine },
] as const;

export function BugHuntPanel({ lesson, userId, onSolved }: { lesson: Lesson; userId: number; onSolved?: () => void }) {
  const lang = lesson.language ?? 'python';
  const fn = lesson.functionName ?? 'solution';
  const tests = lesson.tests ?? [];
  const buggy = lesson.buggyCode ?? '';
  const bugLines = lesson.bugLines ?? [];
  const key = `kursor-bughunt-${userId}-${lesson.id}`;
  const qc = useQueryClient();

  const [s, setS] = useState<State>(() => {
    try {
      const saved = localStorage.getItem(key);
      if (saved) return JSON.parse(saved);
    } catch {
      /* начнём заново */
    }
    return { step: 1, misses: 0, fixCode: buggy, fixRuns: 0, args: '', expected: '', explanation: '' };
  });
  const set = (patch: Partial<State>) => setS((p) => ({ ...p, ...patch }));
  useEffect(() => localStorage.setItem(key, JSON.stringify(s)), [s, key]);

  // Если задача уже пройдена раньше — сразу отмечаем
  useEffect(() => {
    if (s.step === 5) onSolved?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = useMutation({
    mutationFn: () => api.practice.submit(lesson.id, { code: s.fixCode, passed: tests.length, total: tests.length, hintsUsed: 0 }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['practice', 'review'] }),
  });

  return (
    <div className="space-y-4">
      {/* Реплика «ИИ» */}
      <Card className="p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <span className="grid place-items-center size-10 rounded-xl bg-accent-soft text-accent shrink-0">
            <Bot className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-extrabold">ИИ-ассистент</div>
            <p className="mt-0.5 text-sm text-muted">
              Готово! Вот решение на {LANGUAGE_LABEL[lang]}. Оно короткое, работает быстро и, уверен, проходит все тесты.
            </p>
          </div>
        </div>
        <CodeLines
          code={buggy}
          pickable={s.step === 1}
          correctLines={s.step > 1 ? bugLines : []}
          onPick={(line) => {
            if (bugLines.includes(line)) {
              set({ step: 2 });
              toast.success(`Да, ошибка в строке ${line}. Теперь исправьте её.`);
            } else {
              set({ misses: s.misses + 1 });
              toast.info(`Строка ${line} работает правильно — ищите дальше`);
            }
          }}
        />
        {s.step === 1 && (
          <p className="mt-3 flex items-center gap-2 text-sm font-semibold text-accent">
            <MousePointerClick className="size-4" /> Не верьте на слово: нажмите на строку, где, по-вашему, ошибка
          </p>
        )}
      </Card>

      <Stepper step={s.step} />

      {s.step === 2 && <FixStep lang={lang} fn={fn} tests={tests} code={s.fixCode} onChange={(fixCode) => set({ fixCode })} onRun={() => set({ fixRuns: s.fixRuns + 1 })} onPassed={() => set({ step: 3 })} />}

      {s.step === 3 && (
        <ProveStep
          lang={lang}
          fn={fn}
          buggy={buggy}
          fixed={s.fixCode}
          example={tests.find((t) => !t.hidden)?.args}
          args={s.args}
          expected={s.expected}
          onChange={(p) => set(p)}
          onProved={(proof) => set({ step: 4, proof })}
        />
      )}

      {s.step >= 4 && s.proof && (
        <div className="flex items-start gap-2 rounded-xl bg-success-soft p-3 text-sm text-success">
          <FlaskConical className="size-4 shrink-0 mt-0.5" />
          <span>
            <b>Тест, который ловит ошибку:</b> <span className="font-mono text-[13px]">{s.proof}</span>
          </span>
        </div>
      )}

      {s.step === 4 && (
        <Card className="p-4 sm:p-5 space-y-3">
          <StepTitle n={4} title="Объясните своими словами" text="В чём была ошибка ИИ и как вы это проверили? Одной-двух фраз достаточно." />
          <Textarea value={s.explanation} onChange={(e) => set({ explanation: e.target.value })} rows={3} placeholder="Например: ИИ кладёт число в словарь до проверки, поэтому оно находит пару само с собой. Проверил на [3, 3] и 6." />
          <Button
            variant="accent"
            disabled={s.explanation.trim().length < 20}
            loading={submit.isPending}
            onClick={async () => {
              await submit.mutateAsync().catch(() => undefined);
              set({ step: 5 });
              onSolved?.();
            }}
          >
            Завершить
          </Button>
          {s.explanation.trim().length < 20 && <p className="text-xs text-muted">Ещё немного подробнее — хотя бы 20 символов.</p>}
        </Card>
      )}

      {s.step === 5 && (
        <Card className="p-5 sm:p-6 border-success/40 space-y-4">
          <div className="flex items-center gap-3">
            <span className="grid place-items-center size-10 rounded-xl bg-success text-on-success">
              <Check className="size-5" strokeWidth={3} />
            </span>
            <div>
              <div className="font-extrabold">Вы проверили ИИ и оказались правы</div>
              <div className="text-xs text-muted">
                Промахов при поиске строки: {s.misses} · проверок исправления: {s.fixRuns}
              </div>
            </div>
          </div>
          <div className="rounded-xl bg-surface-2 p-4">
            <div className="text-[11px] font-bold uppercase tracking-wide text-accent mb-1">Ваше объяснение</div>
            <p className="text-sm whitespace-pre-wrap">{s.explanation}</p>
          </div>
          {lesson.bugExplanation && (
            <div className="rounded-xl border border-line p-4">
              <div className="text-[11px] font-bold uppercase tracking-wide text-muted mb-1">Разбор преподавателя</div>
              <p className="text-sm whitespace-pre-wrap">{lesson.bugExplanation}</p>
            </div>
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setS({ step: 1, misses: 0, fixCode: buggy, fixRuns: 0, args: '', expected: '', explanation: '' })}
          >
            Пройти заново
          </Button>
        </Card>
      )}
    </div>
  );
}

/* ---------- части ---------- */

function Stepper({ step }: { step: Step }) {
  return (
    <ol className="grid grid-cols-4 gap-2" aria-label="Шаги">
      {STEPS.map(({ n, title, icon: Icon }) => {
        const done = step > n;
        const active = step === n;
        return (
          <li
            key={n}
            aria-current={active ? 'step' : undefined}
            className={cx(
              'min-w-0 flex flex-col items-center gap-1.5 rounded-xl px-1.5 py-2.5 text-center text-xs font-semibold border',
              done ? 'border-success/40 bg-success-soft text-success' : active ? 'border-accent bg-accent-soft text-accent' : 'border-line text-faint',
            )}
          >
            <span className={cx('grid place-items-center size-6 rounded-full shrink-0', done ? 'bg-success text-on-success' : active ? 'bg-accent text-on-accent' : 'bg-surface-2')}>
              {done ? <Check className="size-3.5" strokeWidth={3} /> : <Icon className="size-3.5" />}
            </span>
            <span className="leading-tight [overflow-wrap:anywhere]">{title}</span>
          </li>
        );
      })}
    </ol>
  );
}

function StepTitle({ n, title, text }: { n: number; title: string; text: string }) {
  return (
    <div>
      <div className="text-[11px] font-bold uppercase tracking-wide text-accent">Шаг {n} из 4</div>
      <div className="font-extrabold">{title}</div>
      <p className="text-sm text-muted">{text}</p>
    </div>
  );
}

/** Код «ИИ» построчно; на шаге 1 строки кликабельны */
function CodeLines({ code, pickable, correctLines, onPick }: { code: string; pickable: boolean; correctLines: number[]; onPick: (line: number) => void }) {
  const lines = code.replace(/\n$/, '').split('\n');
  return (
    <div className="mt-4 rounded-xl border border-line bg-surface-2 py-2 font-mono text-[13px] leading-relaxed overflow-x-auto">
      {lines.map((text, i) => {
        const n = i + 1;
        const ok = correctLines.includes(n);
        const content = (
          <>
            <span className="w-8 shrink-0 pr-3 text-right text-faint select-none">{n}</span>
            <span className="whitespace-pre">{text || ' '}</span>
            {ok && <span className="ml-auto pl-4 pr-2 text-xs font-sans font-bold text-danger whitespace-nowrap">← ошибка</span>}
          </>
        );
        return pickable ? (
          <button key={n} type="button" onClick={() => onPick(n)} className="flex w-full min-w-max items-center px-2 text-left hover:bg-accent-soft focus:bg-accent-soft focus:outline-none" aria-label={`Строка ${n}: ${text.trim()}`}>
            {content}
          </button>
        ) : (
          <div key={n} className={cx('flex min-w-max items-center px-2', ok && 'bg-danger-soft')}>
            {content}
          </div>
        );
      })}
    </div>
  );
}

function FixStep({ lang, fn, tests, code, onChange, onRun, onPassed }: { lang: CodeLanguage; fn: string; tests: NonNullable<Lesson['tests']>; code: string; onChange: (v: string) => void; onRun: () => void; onPassed: () => void }) {
  const [results, setResults] = useState<TestResult[] | null>(null);
  const [running, setRunning] = useState(false);
  const run = async () => {
    setRunning(true);
    onRun();
    try {
      const r = await runTests(lang, code, fn, tests);
      setResults(r);
      if (r.length === tests.length && r.every((x) => x.status === 'passed')) {
        toast.success('Все тесты пройдены — исправление работает');
        onPassed();
      }
    } catch (e) {
      toast.error(String(e));
    } finally {
      setRunning(false);
    }
  };
  const fail = results?.find((r) => r.status !== 'passed');
  const passed = results?.filter((r) => r.status === 'passed').length ?? 0;
  return (
    <Card className="overflow-hidden">
      <div className="p-4 sm:p-5">
        <StepTitle n={2} title="Исправьте решение ИИ" text="Поправьте код так, чтобы прошли все тесты задачи — в том числе скрытые." />
      </div>
      <div className="border-y border-line">
        <CodeEditor language={lang} value={code} onChange={onChange} height={240} />
      </div>
      <div className="p-4 sm:p-5 space-y-3">
        <Button variant="accent" loading={running} onClick={run}>
          Проверить на тестах
        </Button>
        {results && fail && (
          <div className="rounded-xl border border-danger/40 bg-danger-soft/40 p-3 text-sm">
            <div className="font-bold">
              Пройдено {passed} из {tests.length}
            </div>
            <div className="mt-1 font-mono text-[13px]">
              {fail.hidden ? `Скрытый тест №${fail.index + 1}` : `${fn}(${fail.args.map((a) => fmtValue(a, lang)).join(', ')})`}
              {': '}
              {fail.error ?? (fail.hidden ? 'ответ не совпал' : `ожидалось ${fmtValue(fail.expected, lang)}, получено ${fmtValue(fail.actual, lang)}`)}
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}

function ProveStep(p: {
  lang: CodeLanguage;
  fn: string;
  buggy: string;
  fixed: string;
  example?: unknown[];
  args: string;
  expected: string;
  onChange: (patch: { args?: string; expected?: string }) => void;
  onProved: (proof: string) => void;
}) {
  const [checking, setChecking] = useState(false);
  const [verdict, setVerdict] = useState<{ ok: boolean; text: string } | null>(null);
  const exampleArgs = p.example ? JSON.stringify(p.example).slice(1, -1) : '';

  const check = async () => {
    let args: unknown[];
    let expected: unknown;
    try {
      args = JSON.parse(`[${p.args}]`);
    } catch {
      return setVerdict({ ok: false, text: `Аргументы — в формате JSON через запятую, например: ${exampleArgs || '[1, 2, 3]'}` });
    }
    try {
      expected = JSON.parse(p.expected);
    } catch {
      return setVerdict({ ok: false, text: 'Правильный ответ — в формате JSON: числа как есть, строки в кавычках, true/false, null.' });
    }
    setChecking(true);
    try {
      const probe = [{ args, expected }];
      const [fixed] = await runTests(p.lang, p.fixed, p.fn, probe);
      const [ai] = await runTests(p.lang, p.buggy, p.fn, probe);
      const show = (r: TestResult) => (r.error ? `ошибка «${r.error}»` : fmtValue(r.actual, p.lang));
      if (!fixed || fixed.error) return setVerdict({ ok: false, text: `Ваше исправленное решение на этих данных даёт ${fixed ? show(fixed) : 'ошибку'} — выберите другой вход.` });
      if (!deepEqual(fixed.actual, expected)) return setVerdict({ ok: false, text: `Исправленное решение возвращает ${show(fixed)}, а вы указали ${fmtValue(expected, p.lang)}. Проверьте правильный ответ.` });
      if (ai && ai.status === 'passed') return setVerdict({ ok: false, text: `Решение ИИ тоже возвращает ${show(ai)} — этот тест ошибку не ловит. Подумайте, в каком случае срабатывает ошибочная строка.` });
      const proof = `${p.fn}(${p.args}): ИИ вернул ${ai ? show(ai) : 'неверный ответ'}, а правильно ${fmtValue(expected, p.lang)}.`;
      toast.success('Тест ловит ошибку ИИ');
      p.onProved(proof);
    } finally {
      setChecking(false);
    }
  };

  return (
    <Card className="p-4 sm:p-5 space-y-3">
      <StepTitle n={3} title="Докажите тестом" text="Придумайте вход, на котором решение ИИ ошибается. Правильный ответ проверим вашим исправленным решением." />
      <div className="grid sm:grid-cols-2 gap-3">
        <label className="space-y-1.5">
          <span className="block text-[13px] font-semibold">Аргументы {p.fn}()</span>
          <input
            className="w-full h-11 px-3 rounded-xl border border-line bg-surface font-mono text-[13px] focus:outline-none focus:border-accent"
            value={p.args}
            placeholder={exampleArgs}
            onChange={(e) => p.onChange({ args: e.target.value })}
          />
        </label>
        <label className="space-y-1.5">
          <span className="block text-[13px] font-semibold">Правильный ответ</span>
          <input
            className="w-full h-11 px-3 rounded-xl border border-line bg-surface font-mono text-[13px] focus:outline-none focus:border-accent"
            value={p.expected}
            placeholder="например, [0, 1] или true"
            onChange={(e) => p.onChange({ expected: e.target.value })}
          />
        </label>
      </div>
      <Button variant="accent" loading={checking} onClick={check} icon={<FlaskConical className="size-4" />} disabled={!p.args.trim() || !p.expected.trim()}>
        Проверить тест
      </Button>
      {verdict && (
        <div className={cx('flex items-start gap-2 rounded-xl p-3 text-sm', verdict.ok ? 'bg-success-soft text-success' : 'bg-surface-2')}>
          {verdict.ok ? <Check className="size-4 shrink-0 mt-0.5" strokeWidth={3} /> : <X className="size-4 shrink-0 mt-0.5 text-danger" />}
          <span className={verdict.ok ? 'font-semibold' : ''}>{verdict.text}</span>
        </div>
      )}
      <p className="flex items-center gap-1.5 text-xs text-muted">
        <Sparkles className="size-3.5" /> Хороший тест бьёт ровно в ошибочную строку: пустой ввод, повтор, граница диапазона.
      </p>
    </Card>
  );
}
