/**
 * Проверка задач из src/mock/seed.ts (их же грузит в бэкенд seed-backend):
 *   1. эталонное решение (reference) проходит ВСЕ тесты и укладывается в лимит времени;
 *   2. стартовый код НЕ проходит все тесты (иначе задачу «решает» пустая заготовка);
 *   3. у задачи есть открытый тест, имя функции и три подсказки.
 *
 *   npm run validate-tasks            # все задачи
 *   npm run validate-tasks -- java    # только один язык (python | javascript | java)
 *
 * Языки исполняются тем же кодом, что у ученика: Python — обвязка из public/runners/py-worker.js
 * через Pyodide, Java — runJava() из dev-плагина (Harness.java бэка), сравнение — src/lib/compare.ts.
 * Код выхода 1, если есть ошибки — годится для CI и для проверки после правок (см. CLAUDE.md).
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { loadPyodide } from 'pyodide';
import type { CodeLanguage, TaskTest } from '../src/api/types.ts';
import { TEST_TIMEOUT_MS, deepEqual } from '../src/lib/compare.ts';
import { LESSONS } from '../src/mock/seed.ts';
import { runJava, type RunResult } from './vite-java-runner.ts';

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const HARNESS_JAVA = here('../../lms-microservices/course-service/src/main/resources/runner/Harness.java');
const onlyLang = process.argv[2] as CodeLanguage | undefined;

/* ---------- исполнители: код + функция + аргументы тестов → результаты по порядку ---------- */

type Runner = (code: string, fn: string, args: unknown[][]) => Promise<RunResult[]>;

let pyRun: ((code: string, fn: string, argsJson: string) => string) | null = null;
const runPython: Runner = async (code, fn, args) => {
  if (!pyRun) {
    // Та же обвязка, что в браузере: берём строку HARNESS прямо из воркера
    const worker = readFileSync(here('../public/runners/py-worker.js'), 'utf8');
    const harness = /const HARNESS = `([\s\S]*?)`;/.exec(worker)?.[1];
    if (!harness) throw new Error('Не нашёл HARNESS в public/runners/py-worker.js');
    const py = await loadPyodide();
    py.runPython(harness);
    pyRun = py.globals.get('__kursor_run');
  }
  return args.map((a) => {
    const t = performance.now();
    const r = JSON.parse(pyRun!(code, fn, JSON.stringify(a))) as RunResult;
    // Pyodide в Node синхронный: лимит проверяем по факту, а не прерыванием
    const ms = performance.now() - t;
    return ms > TEST_TIMEOUT_MS ? { ok: false, timeout: true, ms } : r;
  });
};

const runJs: Runner = async (code, fn, args) =>
  args.map((a) => {
    const logs: string[] = [];
    const ctx = vm.createContext({ console: { log: (...x: unknown[]) => logs.push(x.join(' ')) }, __args: structuredClone(a) });
    try {
      const t = performance.now();
      const res = vm.runInContext(`"use strict";\n${code}\n;${fn}(...__args)`, ctx, { timeout: TEST_TIMEOUT_MS });
      return { ok: true, actual: res === undefined ? null : JSON.parse(JSON.stringify(res)), ms: performance.now() - t, stdout: logs.join('\n') };
    } catch (e) {
      const err = e as Error & { code?: string };
      if (err.code === 'ERR_SCRIPT_EXECUTION_TIMEOUT') return { ok: false, timeout: true };
      return { ok: false, error: `${err.name}: ${err.message}` };
    }
  });

const runJavaTask: Runner = (code, fn, args) => runJava(HARNESS_JAVA, code, fn, args);

const RUNNERS: Record<CodeLanguage, Runner> = { python: runPython, javascript: runJs, java: runJavaTask };

/* ---------- проверка ---------- */

const fmt = (v: unknown) => {
  const s = JSON.stringify(v);
  return s && s.length > 60 ? s.slice(0, 57) + '…' : s;
};

function describeFail(t: TaskTest, r: RunResult | undefined, i: number) {
  const where = `тест ${i + 1}${t.hidden ? ' (скрытый)' : ''} ${fmt(t.args)}`;
  if (!r) return `${where}: не запускался`;
  if (r.timeout) return `${where}: превышен лимит ${TEST_TIMEOUT_MS} мс`;
  if (!r.ok) return `${where}: ${r.error}${r.line ? ` (строка ${r.line})` : ''}`;
  return `${where}: ожидалось ${fmt(t.expected)}, эталон вернул ${fmt(r.actual)}`;
}

async function main() {
  const tasks = LESSONS.filter((l) => l.type === 'PRACTICE' && (!onlyLang || l.language === onlyLang));
  console.log(`Проверяю задач: ${tasks.length}${onlyLang ? ` (${onlyLang})` : ''}\n`);
  let failed = 0;

  for (const task of tasks) {
    const problems: string[] = [];
    const lang = task.language!;
    const fn = task.functionName ?? '';
    const tests = task.tests ?? [];

    if (!fn) problems.push('нет имени функции');
    if (!tests.length) problems.push('нет тестов');
    if (tests.length && tests.every((t) => t.hidden)) problems.push('все тесты скрытые — ученик не увидит формат');
    if ((task.hints ?? []).filter(Boolean).length < 3) problems.push('меньше трёх подсказок');
    if (!task.reference) problems.push('нет эталонного решения (reference)');

    if (fn && tests.length && task.reference) {
      const run = RUNNERS[lang];
      const args = tests.map((t) => t.args);
      const ref = await run(task.reference, fn, args);
      tests.forEach((t, i) => {
        const r = ref[i];
        if (!r || !r.ok || r.timeout || !deepEqual(r.actual, t.expected)) problems.push(describeFail(t, r, i));
      });
      const starter = await run(task.starterCode ?? '', fn, args);
      const starterPasses = tests.every((t, i) => starter[i]?.ok && deepEqual(starter[i].actual, t.expected));
      if (starterPasses) problems.push('стартовый код уже проходит все тесты');

      // «Найди ошибку у ИИ»: ошибка должна ловиться тестами, иначе её нельзя доказать
      if (task.buggyCode) {
        const lines = task.buggyCode.split('\n').length;
        const bad = (task.bugLines ?? []).filter((n) => n < 1 || n > lines);
        if (!task.bugLines?.length) problems.push('«Найди ошибку»: не указаны строки с ошибкой (bugLines)');
        if (bad.length) problems.push(`«Найди ошибку»: строк ${bad.join(', ')} нет в коде (всего ${lines})`);
        if (!task.bugExplanation?.trim()) problems.push('«Найди ошибку»: нет разбора ошибки (bugExplanation)');
        const buggy = await run(task.buggyCode, fn, args);
        const caught = tests.filter((t, i) => !(buggy[i]?.ok && deepEqual(buggy[i].actual, t.expected))).length;
        if (!caught) problems.push('«Найди ошибку»: решение с ошибкой проходит все тесты — добавьте тест, который её ловит');
      }
    }

    const mark = problems.length ? '✗' : '✓';
    const bugMark = task.buggyCode ? ' + «Найди ошибку у ИИ»' : '';
    console.log(`${mark} [${lang}] ${task.title} — ${tests.length} ${tests.length === 1 ? 'тест' : 'тестов'}${bugMark}`);
    problems.forEach((p) => console.log(`    • ${p}`));
    if (problems.length) failed++;
  }

  console.log(failed ? `\nОшибки в задачах: ${failed} из ${tasks.length}` : `\nВсе задачи в порядке (${tasks.length}).`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error(`\nСбой проверки: ${e instanceof Error ? e.message : e}`);
  process.exit(2);
});
