import { useEffect, useRef, useState } from 'react';
import type { OnMount } from '@monaco-editor/react';
import { CodeEditor } from './CodeEditor';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Check, Clock, EyeOff, Lightbulb, Loader2, Play, RotateCcw, Sparkles, X } from 'lucide-react';
import { api } from '../api/endpoints';
import { errorMessage } from '../api/http';
import type { CodeLanguage, HintResponse, Lesson } from '../api/types';
import { LANGUAGE_LABEL, fmtValue, getRunner, isServerLanguage, runTests, type RunnerState, type TestResult } from '../lib/runner';
import { Badge, Button, Card, cx, toast } from './ui';

const HINT_LEVELS = ['Направление', 'Идея', 'Псевдокод'] as const;

type Monaco = Parameters<OnMount>[1];
type EditorInstance = Parameters<OnMount>[0];

function useRunnerState(lang: CodeLanguage) {
  const runner = getRunner(lang);
  const [state, setState] = useState<RunnerState>(runner.state);
  useEffect(() => {
    setState(runner.state);
    return runner.subscribe(setState);
  }, [runner]);
  return state;
}

export function PracticePanel({ lesson, userId, onSolved, fresh }: { lesson: Lesson; userId: number; onSolved?: () => void; /** Повторение: начать со стартового кода, а не с прошлого решения */ fresh?: boolean }) {
  const lang = lesson.language ?? 'python';
  const fn = lesson.functionName ?? 'solution';
  const tests = lesson.tests ?? [];
  const storageKey = `kursor-code-${userId}-${lesson.id}`;
  const starter = lesson.starterCode ?? '';
  const qc = useQueryClient();

  const [code, setCode] = useState(() => (fresh ? starter : (localStorage.getItem(storageKey) ?? starter)));
  const [results, setResults] = useState<TestResult[] | null>(null);
  const [running, setRunning] = useState(false);
  const [hints, setHints] = useState<HintResponse[]>([]);
  const runnerState = useRunnerState(lang);
  const editorRef = useRef<EditorInstance | null>(null);
  const monacoRef = useRef<Monaco | null>(null);

  useEffect(() => {
    localStorage.setItem(storageKey, code);
  }, [code, storageKey]);

  const setErrorMarker = (r: TestResult | undefined) => {
    const model = editorRef.current?.getModel();
    const monaco = monacoRef.current;
    if (!model || !monaco) return;
    const markers =
      r?.line && r.line > 0 && r.line <= model.getLineCount()
        ? [{ startLineNumber: r.line, endLineNumber: r.line, startColumn: 1, endColumn: model.getLineMaxColumn(r.line), message: r.error ?? '', severity: monaco.MarkerSeverity.Error }]
        : [];
    monaco.editor.setModelMarkers(model, 'kursor', markers);
  };

  const submit = useMutation({
    mutationFn: (r: TestResult[]) =>
      api.practice.submit(lesson.id, { code, passed: r.filter((x) => x.status === 'passed').length, total: tests.length, hintsUsed: hints.length }),
    // Попытка меняет расписание повторов на экране «Обучение»
    onSuccess: () => qc.invalidateQueries({ queryKey: ['practice', 'review'] }),
  });

  const run = async () => {
    setRunning(true);
    setResults([]);
    setErrorMarker(undefined);
    try {
      const out = await runTests(lang, code, fn, tests, (r) => setResults((prev) => [...(prev ?? []), r]));
      setResults(out);
      setErrorMarker(out.find((r) => r.status === 'error'));
      const allPassed = out.length === tests.length && out.every((r) => r.status === 'passed');
      submit.mutate(out);
      if (allPassed) {
        toast.success('Все тесты пройдены! Задачу можно отметить решённой.');
        onSolved?.();
      }
    } catch (e) {
      toast.error(`Не удалось запустить код: ${errorMessage(e)}`);
    } finally {
      setRunning(false);
    }
  };

  const reset = () => {
    setCode(starter);
    setResults(null);
    setErrorMarker(undefined);
  };

  const firstFail = results?.find((r) => r.status !== 'passed');
  const hint = useMutation({
    mutationFn: () => {
      const level = Math.min(hints.length + 1, 3) as 1 | 2 | 3;
      // Данные скрытого теста ИИ не отправляем — только факт ошибки
      const failedTest = firstFail
        ? firstFail.hidden
          ? { args: [], expected: null, error: firstFail.status === 'timeout' ? firstFail.error : 'Не проходит скрытый тест — проверьте граничные случаи' }
          : { args: firstFail.args, expected: firstFail.expected, actual: firstFail.actual, error: firstFail.error ?? null }
        : null;
      return api.practice.hint(lesson.id, { level, failedTest, code });
    },
    onSuccess: (h) => setHints((prev) => [...prev, h]),
    onError: (e) => toast.error(errorMessage(e)),
  });

  const passed = results?.filter((r) => r.status === 'passed').length ?? 0;
  const finished = !!results && !running;
  const allPassed = finished && results.length === tests.length && passed === tests.length;

  return (
    <div className="space-y-4">
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 px-4 py-3 border-b border-line">
          <Badge tone="accent">{LANGUAGE_LABEL[lang]}</Badge>
          <code className="font-mono text-sm text-muted">{lang === 'java' ? `Solution.${fn}()` : `${fn}()`}</code>
          <span className="ml-auto inline-flex items-center gap-1.5 text-xs font-semibold text-muted">
            {runnerState === 'loading' && (
              <>
                <Loader2 className="size-3.5 animate-spin" /> {lang === 'python' ? 'Загружаем Python в браузер…' : 'Готовим среду…'}
              </>
            )}
            {runnerState === 'ready' && (
              <>
                <span className="size-2 rounded-full bg-success" /> {isServerLanguage(lang) ? 'Проверка на сервере' : 'Среда готова'}
              </>
            )}
            {runnerState === 'error' && <span className="text-danger">Среда не загрузилась — проверьте интернет</span>}
          </span>
        </div>
        <CodeEditor
          language={lang}
          value={code}
          onChange={setCode}
          onMount={(editor, monaco) => {
            editorRef.current = editor;
            monacoRef.current = monaco;
            editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => document.getElementById('run-tests')?.click());
          }}
        />
        <div className="flex flex-wrap items-center gap-2 px-4 py-3 border-t border-line">
          <Button id="run-tests" variant="accent" onClick={run} loading={running} disabled={runnerState === 'error'} icon={<Play className="size-4" />}>
            Запустить тесты
          </Button>
          <span className="hidden sm:inline text-xs text-faint">Ctrl + Enter</span>
          <Button variant="ghost" size="sm" className="ml-auto" onClick={reset} icon={<RotateCcw className="size-3.5" />}>
            Сбросить код
          </Button>
        </div>
      </Card>

      {results && (
        <Card className="p-4 sm:p-5">
          <div className="flex items-center gap-3 mb-4">
            <div
              className={cx(
                'grid place-items-center size-10 rounded-xl',
                !finished ? 'bg-surface-2 text-muted' : allPassed ? 'bg-success text-on-success' : 'bg-danger-soft text-danger',
              )}
            >
              {!finished ? <Loader2 className="size-5 animate-spin" /> : allPassed ? <Check className="size-5" strokeWidth={3} /> : <X className="size-5" strokeWidth={3} />}
            </div>
            <div>
              <div className="font-extrabold">{!finished ? 'Проверяем…' : allPassed ? 'Все тесты пройдены' : `Пройдено ${passed} из ${tests.length}`}</div>
              <div className="text-xs text-muted">Открытые тесты показывают данные, скрытые — только результат</div>
            </div>
          </div>
          <div className="flex gap-1 mb-4" aria-hidden>
            {tests.map((_, i) => {
              const r = results[i];
              return (
                <div
                  key={i}
                  className={cx(
                    'h-1.5 flex-1 rounded-full transition-colors',
                    !r ? 'bg-surface-2' : r.status === 'passed' ? 'bg-success' : 'bg-danger',
                  )}
                />
              );
            })}
          </div>
          <ul className="space-y-2">
            {results.map((r) => (
              <TestRow key={r.index} r={r} fn={fn} lang={lang} />
            ))}
          </ul>
        </Card>
      )}

      <Card className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="grid place-items-center size-10 rounded-xl bg-highlight text-on-highlight">
            <Sparkles className="size-5" />
          </div>
          <div className="flex-1 min-w-48">
            <div className="font-extrabold">Подсказки</div>
            <div className="text-xs text-muted">ИИ-наставник смотрит на ваш код и подсказывает, но готового решения не напишет</div>
          </div>
          {hints.length < 3 && (
            <Button variant="secondary" onClick={() => hint.mutate()} loading={hint.isPending} icon={<Lightbulb className="size-4" />}>
              Подсказка {hints.length + 1}/3: {HINT_LEVELS[hints.length]}
            </Button>
          )}
        </div>
        {hints.length > 0 && (
          <ol className="mt-4 space-y-2">
            {hints.map((h, i) => (
              <li key={i} className="rounded-xl bg-surface-2 p-3.5 animate-rise">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-accent">
                    {i + 1}. {HINT_LEVELS[i]}
                  </span>
                  <span className="text-[11px] font-semibold text-muted" title={h.source === 'ai' ? 'Подсказка написана по вашему коду. Сервер проверил, что в ней нет готового кода' : 'Подсказка из урока'}>
                    {h.source === 'ai' ? '· ИИ-наставник' : '· от преподавателя'}
                  </span>
                </div>
                <div className={cx('text-sm whitespace-pre-wrap', i === 2 && 'font-mono text-[13px]')}>{h.text}</div>
              </li>
            ))}
          </ol>
        )}
      </Card>
    </div>
  );
}

function TestRow({ r, fn, lang }: { r: TestResult; fn: string; lang: CodeLanguage }) {
  const ok = r.status === 'passed';
  const icon =
    r.status === 'passed' ? <Check className="size-4" strokeWidth={3} /> : r.status === 'timeout' ? <Clock className="size-4" /> : r.status === 'error' ? <AlertTriangle className="size-4" /> : <X className="size-4" strokeWidth={3} />;
  const call = `${fn}(${r.args.map((a) => fmtValue(a, lang)).join(', ')})`;
  return (
    <li className={cx('rounded-xl border p-3 text-sm', ok ? 'border-line' : 'border-danger/40 bg-danger-soft/40')}>
      <div className="flex items-center gap-2">
        <span className={cx('grid place-items-center size-6 rounded-full shrink-0', ok ? 'bg-success text-on-success' : 'bg-danger text-bg')}>{icon}</span>
        {r.hidden ? (
          <span className="inline-flex items-center gap-1.5 font-semibold text-muted">
            <EyeOff className="size-3.5" /> Скрытый тест №{r.index + 1}
          </span>
        ) : (
          <code className="font-mono text-[13px] truncate" title={call}>
            {call.length > 90 ? call.slice(0, 90) + '…' : call}
          </code>
        )}
        {r.ms != null && <span className="ml-auto text-xs text-faint tabular-nums shrink-0">{r.ms < 1 ? '<1' : Math.round(r.ms)} мс</span>}
      </div>
      {!ok && (
        <div className="mt-2 pl-8 space-y-1 font-mono text-[13px]">
          {r.error ? (
            <div className="text-danger">
              {r.error}
              {r.line ? <span className="text-muted"> (строка {r.line})</span> : null}
            </div>
          ) : r.hidden ? (
            <div className="text-muted font-sans">Ответ не совпал. Подумайте о граничных случаях.</div>
          ) : (
            <>
              <div>
                <span className="text-muted font-sans">Ожидалось: </span>
                {fmtValue(r.expected, lang)}
              </div>
              <div>
                <span className="text-muted font-sans">Получено: </span>
                <span className="text-danger">{fmtValue(r.actual, lang)}</span>
              </div>
            </>
          )}
          {r.stdout && !r.hidden && <pre className="mt-1 whitespace-pre-wrap text-muted">print: {r.stdout.trimEnd()}</pre>}
        </div>
      )}
    </li>
  );
}
