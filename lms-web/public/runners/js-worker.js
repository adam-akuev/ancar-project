/* Исполнение JavaScript-кода ученика в отдельном воркере (без доступа к DOM и токенам страницы).
 * Протокол тот же, что у py-worker.js. */
postMessage({ type: 'ready' });

onmessage = (e) => {
  const { id, code, fn, args } = e.data;
  const logs = [];
  const fmt = (v) => (typeof v === 'string' ? v : (() => { try { return JSON.stringify(v); } catch { return String(v); } })());
  const sandboxConsole = { log: (...a) => logs.push(a.map(fmt).join(' ')), error: (...a) => logs.push(a.map(fmt).join(' ')) };
  const stdout = () => (logs.length ? logs.join('\n') + '\n' : '');
  if (!/^[A-Za-z_$][\w$]*$/.test(fn)) {
    postMessage({ type: 'result', id, ok: false, error: 'Некорректное имя функции', stdout: '' });
    return;
  }
  let f;
  try {
    f = new Function('console', `"use strict";\n${code}\n;return typeof ${fn} === 'function' ? ${fn} : undefined;`)(sandboxConsole);
  } catch (err) {
    postMessage({ type: 'result', id, ok: false, error: `${err.name}: ${err.message}`, stdout: stdout() });
    return;
  }
  if (!f) {
    postMessage({ type: 'result', id, ok: false, error: `Функция ${fn}() не найдена — не переименовывайте её`, stdout: stdout() });
    return;
  }
  try {
    const t = performance.now();
    const res = f(...structuredClone(args));
    const ms = performance.now() - t;
    const actual = res === undefined ? null : JSON.parse(JSON.stringify(res));
    postMessage({ type: 'result', id, ok: true, actual, stdout: stdout(), ms });
  } catch (err) {
    const m = String(err && err.stack || '').match(/<anonymous>:(\d+):\d+/);
    postMessage({ type: 'result', id, ok: false, error: `${err && err.name || 'Error'}: ${err && err.message || err}`, line: m ? Number(m[1]) - 3 : null, stdout: stdout() });
  }
};
