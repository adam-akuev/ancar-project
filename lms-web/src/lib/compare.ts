/**
 * Сравнение ответа решения с ожидаемым. Без зависимостей — используется и в браузере (lib/runner.ts),
 * и в Node (scripts/validate-tasks.ts), чтобы правила проверки были одни и те же.
 */

/** Лимит на один тест. Для O(n²) на больших входах его не хватит — так и задумано. */
export const TEST_TIMEOUT_MS = 2500;

/** Структурное сравнение с игнорированием порядка ключей объектов. */
export function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) < 1e-9;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => deepEqual(x, b[i]));
  const ka = Object.keys(a as object);
  const kb = Object.keys(b as object);
  return ka.length === kb.length && ka.every((k) => Object.prototype.hasOwnProperty.call(b, k) && deepEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}
