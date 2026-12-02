/**
 * Dev-плагин Vite: запуск Java-решений без бэкенда (для npm run dev:mock).
 * Повторяет JavaCodeRunner из course-service и использует тот же Harness.java.
 * Нужен установленный JDK (javac и java в PATH или JAVA_HOME). В прод-сборку не попадает.
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { copyFile, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { Plugin } from 'vite';

const MARK = '@@R ';
const TEST_TIMEOUT_MS = 2500;
const FORBIDDEN = /ProcessBuilder|Runtime\s*\.|java\.io\.File|java\.nio\.file|java\.net|System\s*\.\s*exit|ClassLoader|setSecurityManager/;

export type RunResult = { ok: boolean; actual?: unknown; error?: string | null; line?: number | null; stdout?: string; ms?: number | null; timeout?: boolean };

const bin = (name: string) => {
  const home = process.env.JAVA_HOME;
  const exe = process.platform === 'win32' ? `${name}.exe` : name;
  return home && existsSync(join(home, 'bin', exe)) ? join(home, 'bin', exe) : name;
};

function exec(cmd: string, args: string[], opts: { input?: string; timeoutMs: number; cwd: string }) {
  return new Promise<{ code: number | null; stdout: string; stderr: string; error?: string }>((done) => {
    const p = spawn(cmd, args, { cwd: opts.cwd });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => p.kill('SIGKILL'), opts.timeoutMs);
    p.stdout.on('data', (d) => (stdout += d));
    p.stderr.on('data', (d) => (stderr += d));
    p.on('error', (e) => {
      clearTimeout(timer);
      done({ code: null, stdout, stderr, error: e.message });
    });
    p.on('close', (code) => {
      clearTimeout(timer);
      done({ code, stdout, stderr });
    });
    if (opts.input != null) p.stdin.end(opts.input);
  });
}

const lineOf = (code: string, offset: number) => code.slice(0, offset).split('\n').length;

/** Компиляция и запуск Java-решения с Harness.java. Используется dev-плагином и scripts/validate-tasks.ts */
export async function runJava(harness: string, code: string, fn: string, args: unknown[][]): Promise<RunResult[]> {
  const bad = FORBIDDEN.exec(code);
  if (bad) return [{ ok: false, error: `В решении нельзя использовать «${bad[0]}»`, line: lineOf(code, bad.index) }];
  const dir = await mkdtemp(join(tmpdir(), 'kursor-java-'));
  try {
    await writeFile(join(dir, 'Solution.java'), code, 'utf8');
    await copyFile(harness, join(dir, 'Harness.java'));
    const c = await exec(bin('javac'), ['-J-Duser.language=ru', '-encoding', 'UTF-8', '-nowarn', '-proc:none', '-d', '.', 'Solution.java', 'Harness.java'], { cwd: dir, timeoutMs: 30_000 });
    if (c.error) return [{ ok: false, error: `Не найден javac — установите JDK 17+ (${c.error})` }];
    if (c.code !== 0) {
      const m = /Solution\.java:(\d+): (?:error|ошибка): (.+)/.exec(c.stderr);
      return [{ ok: false, error: `Ошибка компиляции: ${m ? m[2] : c.stderr.trim().split('\n')[0]}`, line: m ? Number(m[1]) : null }];
    }
    const r = await exec(bin('java'), ['-Xmx192m', '-XX:+UseSerialGC', '-XX:TieredStopAtLevel=1', '-Dfile.encoding=UTF-8', '-cp', '.', 'Harness', fn, String(TEST_TIMEOUT_MS)], {
      cwd: dir,
      input: JSON.stringify(args),
      timeoutMs: args.length * TEST_TIMEOUT_MS + 8000,
    });
    const results: RunResult[] = r.stdout
      .split(/\r?\n/)
      .filter((l) => l.startsWith(MARK))
      .map((l) => JSON.parse(l.slice(MARK.length)));
    const last = results[results.length - 1];
    const stopped = last?.timeout || (results.length === 1 && !last.ok && /не найден/.test(last.error ?? ''));
    if (results.length < args.length && !stopped) results.push({ ok: false, error: 'Программа завершилась досрочно (нехватка памяти или бесконечная рекурсия?)' });
    return results;
  } finally {
    rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

export function javaRunnerDev(webRoot: string): Plugin {
  const harness = resolve(webRoot, '../lms-microservices/course-service/src/main/resources/runner/Harness.java');
  return {
    name: 'kursor-java-runner-dev',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__dev/java-run', (req, res) => {
        let body = '';
        req.on('data', (d) => (body += d));
        req.on('end', async () => {
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          try {
            if (!existsSync(harness)) throw new Error(`Не найден ${harness}`);
            const { code, functionName, args } = JSON.parse(body);
            res.end(JSON.stringify({ results: await runJava(harness, code, functionName, args) }));
          } catch (e) {
            res.end(JSON.stringify({ results: [{ ok: false, error: `Dev-раннер Java: ${(e as Error).message}` }] }));
          }
        });
      });
    },
  };
}
