/* Исполнение Python-кода ученика в браузере через Pyodide (WebAssembly).
 * Протокол: { id, code, fn, args } → { id, ok, actual?, error?, line?, stdout, ms? }
 * Каждый запуск — в чистом пространстве имён. Таймаут контролирует главный поток (terminate()). */
// Pyodide лежит локально в public/pyodide (копируется из node_modules скриптом scripts/copy-pyodide.mjs)
importScripts('/pyodide/pyodide.js');

const HARNESS = `
import json, sys, io, time, traceback

def __kursor_run(code, fn, args_json):
    ns = {"__name__": "__solution__"}
    out = io.StringIO()
    old = sys.stdout
    sys.stdout = out
    try:
        try:
            exec(compile(code, "solution.py", "exec"), ns)
        except SyntaxError as e:
            return json.dumps({"ok": False, "error": f"SyntaxError: {e.msg}", "line": e.lineno, "stdout": out.getvalue()}, ensure_ascii=False)
        f = ns.get(fn)
        if not callable(f):
            return json.dumps({"ok": False, "error": f"Функция {fn}() не найдена — не переименовывайте её", "stdout": out.getvalue()}, ensure_ascii=False)
        t = time.perf_counter()
        res = f(*json.loads(args_json))
        ms = (time.perf_counter() - t) * 1000
        return json.dumps({"ok": True, "actual": res, "stdout": out.getvalue(), "ms": ms}, ensure_ascii=False, default=repr)
    except BaseException as e:
        frames = [fr for fr in traceback.extract_tb(e.__traceback__) if fr.filename == "solution.py"]
        line = frames[-1].lineno if frames else None
        return json.dumps({"ok": False, "error": f"{type(e).__name__}: {e}", "line": line, "stdout": out.getvalue()}, ensure_ascii=False)
    finally:
        sys.stdout = old
`;

let run;
const ready = loadPyodide({ indexURL: '/pyodide/' })
  .then((py) => {
    py.runPython(HARNESS);
    run = py.globals.get('__kursor_run');
    postMessage({ type: 'ready' });
  })
  .catch((e) => postMessage({ type: 'load-error', error: String(e) }));

onmessage = async (e) => {
  await ready;
  const { id, code, fn, args } = e.data;
  try {
    const raw = run(code, fn, JSON.stringify(args));
    postMessage({ type: 'result', id, ...JSON.parse(raw) });
  } catch (err) {
    postMessage({ type: 'result', id, ok: false, error: String(err), stdout: '' });
  }
};
