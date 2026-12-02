/**
 * Запуск кода ученика на тестах задачи. Код исполняется в Web Worker'ах из public/runners/
 * (Python — Pyodide, JS — нативно), сервер код не выполняет.
 * Каждый тест — отдельный вызов с таймаутом; зависший воркер убивается и создаётся заново.
 */
import { api } from '../api/endpoints';
import type { CodeLanguage, TaskTest } from '../api/types';
import { TEST_TIMEOUT_MS, deepEqual } from './compare';

export { TEST_TIMEOUT_MS, deepEqual };

export const LANGUAGE_LABEL: Record<CodeLanguage, string> = { python: 'Python', javascript: 'JavaScript', java: 'Java' };
/** Языки, код на которых исполняет сервер (course-service, в mock — dev-сервер Vite) */
export const isServerLanguage = (lang: CodeLanguage) => lang === 'java';

export type RunnerState = 'loading' | 'ready' | 'error';
export type TestStatus = 'passed' | 'failed' | 'error' | 'timeout';

export interface TestResult {
  index: number;
  hidden: boolean;
  args: unknown[];
  expected: unknown;
  actual?: unknown;
  status: TestStatus;
  error?: string | null;
  line?: number | null;
  stdout?: string;
  ms?: number;
}

interface RawResult {
  id: number;
  ok: boolean;
  actual?: unknown;
  error?: string;
  line?: number | null;
  stdout?: string;
  ms?: number;
}

const WORKER_URL: Record<'python' | 'javascript', string> = {
  python: '/runners/py-worker.js',
  javascript: '/runners/js-worker.js',
};

interface RunnerLike {
  state: RunnerState;
  subscribe(l: (s: RunnerState) => void): () => void;
}
/** Серверный язык: готовить в браузере нечего */
const serverRunner: RunnerLike = { state: 'ready', subscribe: () => () => {} };

class Runner {
  private worker!: Worker;
  private ready!: Promise<void>;
  private seq = 0;
  private pending = new Map<number, (r: RawResult) => void>();
  state: RunnerState = 'loading';
  private listeners = new Set<(s: RunnerState) => void>();

  constructor(private lang: 'python' | 'javascript') {
    this.spawn();
  }

  private setState(s: RunnerState) {
    this.state = s;
    this.listeners.forEach((l) => l(s));
  }

  subscribe(l: (s: RunnerState) => void) {
    this.listeners.add(l);
    return () => void this.listeners.delete(l);
  }

  private spawn() {
    this.setState('loading');
    this.worker = new Worker(WORKER_URL[this.lang]);
    this.ready = new Promise((resolve, reject) => {
      this.worker.onmessage = (e: MessageEvent) => {
        const m = e.data;
        if (m.type === 'ready') {
          this.setState('ready');
          resolve();
        } else if (m.type === 'load-error') {
          this.setState('error');
          reject(new Error(m.error));
        } else if (m.type === 'result') {
          this.pending.get(m.id)?.(m);
          this.pending.delete(m.id);
        }
      };
      this.worker.onerror = (e) => {
        this.setState('error');
        reject(new Error(e.message));
      };
    });
    this.ready.catch(() => {});
  }

  private restart() {
    this.worker.terminate();
    this.pending.clear();
    this.spawn();
  }

  async run(code: string, fn: string, args: unknown[], timeoutMs = TEST_TIMEOUT_MS): Promise<RawResult | 'timeout'> {
    await this.ready;
    const id = ++this.seq;
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        this.restart();
        resolve('timeout');
      }, timeoutMs);
      this.pending.set(id, (r) => {
        clearTimeout(timer);
        resolve(r);
      });
      this.worker.postMessage({ id, code, fn, args });
    });
  }
}

const runners = new Map<CodeLanguage, Runner>();
/** Ленивый синглтон: первый вызов начинает загрузку (Pyodide ~3–5 с), поэтому зовите заранее. */
export function getRunner(lang: CodeLanguage): RunnerLike {
  if (lang === 'java') return serverRunner;
  return browserRunner(lang);
}
function browserRunner(lang: 'python' | 'javascript') {
  let r = runners.get(lang);
  if (!r) runners.set(lang, (r = new Runner(lang)));
  return r;
}


export async function runTests(
  lang: CodeLanguage,
  code: string,
  fn: string,
  tests: TaskTest[],
  onResult?: (r: TestResult) => void,
): Promise<TestResult[]> {
  if (lang === 'java') return runOnServer(lang, code, fn, tests, onResult);
  const runner = browserRunner(lang);
  const out: TestResult[] = [];
  for (let i = 0; i < tests.length; i++) {
    const t = tests[i];
    const raw = await runner.run(code, fn, t.args);
    const base = { index: i, hidden: !!t.hidden, args: t.args, expected: t.expected };
    let r: TestResult;
    if (raw === 'timeout') r = { ...base, status: 'timeout', error: `Превышен лимит времени ${TEST_TIMEOUT_MS / 1000} с — нужен более быстрый алгоритм` };
    else if (!raw.ok) r = { ...base, status: 'error', error: raw.error, line: raw.line, stdout: raw.stdout };
    else r = { ...base, status: deepEqual(raw.actual, t.expected) ? 'passed' : 'failed', actual: raw.actual, stdout: raw.stdout, ms: raw.ms };
    out.push(r);
    onResult?.(r);
    // Синтаксическая ошибка или отсутствие функции не зависят от теста — дальше гонять бессмысленно
    if (r.status === 'error' && (r.error?.startsWith('SyntaxError') || r.error?.includes('не найдена'))) break;
  }
  return out;
}

/** Java: один запрос на все тесты, сервер отвечает результатами по порядку */
async function runOnServer(lang: CodeLanguage, code: string, fn: string, tests: TaskTest[], onResult?: (r: TestResult) => void): Promise<TestResult[]> {
  const { results } = await api.practice.run({ language: lang, code, functionName: fn, args: tests.map((t) => t.args) });
  const out: TestResult[] = [];
  let timedOut = false;
  tests.forEach((t, i) => {
    const raw = results[i];
    const base = { index: i, hidden: !!t.hidden, args: t.args, expected: t.expected };
    let r: TestResult | null = null;
    if (timedOut) r = { ...base, status: 'timeout', error: 'Не запускался: предыдущий тест превысил лимит времени' };
    else if (!raw) return; // компиляция не прошла — остальные тесты не запускались
    else if (raw.timeout) {
      timedOut = true;
      r = { ...base, status: 'timeout', error: `Превышен лимит времени ${TEST_TIMEOUT_MS / 1000} с — нужен более быстрый алгоритм`, stdout: raw.stdout };
    } else if (!raw.ok) r = { ...base, status: 'error', error: raw.error, line: raw.line, stdout: raw.stdout };
    else r = { ...base, status: deepEqual(raw.actual, t.expected) ? 'passed' : 'failed', actual: raw.actual, stdout: raw.stdout, ms: raw.ms ?? undefined };
    out.push(r);
    onResult?.(r);
  });
  return out;
}

/** Python-представление значения для показа ученику (True/None вместо true/null). */
export function fmtValue(v: unknown, lang: CodeLanguage): string {
  const json = JSON.stringify(v);
  if (json === undefined) return String(v);
  if (lang !== 'python') return json;
  return json.replace(/\btrue\b/g, 'True').replace(/\bfalse\b/g, 'False').replace(/\bnull\b/g, 'None');
}
