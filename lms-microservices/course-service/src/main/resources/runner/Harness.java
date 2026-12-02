import java.io.ByteArrayOutputStream;
import java.io.PrintStream;
import java.lang.reflect.*;
import java.nio.charset.StandardCharsets;
import java.util.*;

/**
 * Обвязка для проверки Java-решений. Компилируется вместе с Solution.java учеников.
 * Использование: java Harness <имяМетода> <таймаутНаТестМс>, в stdin — JSON-массив аргументов тестов: [[...], [...]].
 * Для каждого теста печатает строку "@@R " + JSON {ok, actual?, error?, line?, stdout, ms?, timeout?}.
 * После таймаута останавливается: зависший поток нельзя прервать надёжно.
 *
 * Используется и course-service (JavaCodeRunner), и dev-сервером фронта (lms-web/vite.config.ts).
 * Без внешних зависимостей и совместим с Java 17.
 */
public class Harness {
    private static final String MARK = "@@R ";

    public static void main(String[] argv) throws Exception {
        String fn = argv[0];
        long timeout = Long.parseLong(argv[1]);
        PrintStream out = new PrintStream(new java.io.FileOutputStream(java.io.FileDescriptor.out), true, StandardCharsets.UTF_8);
        String input = new String(System.in.readAllBytes(), StandardCharsets.UTF_8);
        List<?> tests = (List<?>) new Json(input).parse();

        Class<?> cls;
        try {
            cls = Class.forName("Solution");
        } catch (ClassNotFoundException e) {
            out.println(MARK + fail("Не найден класс Solution — не переименовывайте его", null));
            return;
        }
        Method method = null;
        for (Method m : cls.getDeclaredMethods()) if (m.getName().equals(fn)) { method = m; break; }
        if (method == null) {
            out.println(MARK + fail("Метод " + fn + "() не найден в классе Solution — не переименовывайте его", null));
            return;
        }
        method.setAccessible(true);
        Object instance = null;
        if (!Modifier.isStatic(method.getModifiers())) {
            Constructor<?> c = cls.getDeclaredConstructor();
            c.setAccessible(true);
            instance = c.newInstance();
        }

        for (Object t : tests) {
            List<?> args = (List<?>) t;
            Type[] types = method.getGenericParameterTypes();
            ByteArrayOutputStream buf = new ByteArrayOutputStream();
            PrintStream prev = System.out;
            System.setOut(new PrintStream(buf, true, StandardCharsets.UTF_8));
            Object[] box = new Object[3]; // результат, исключение, мс
            final Method m = method;
            final Object inst = instance;
            Thread th = new Thread(null, () -> {
                try {
                    if (args.size() != types.length) throw new IllegalArgumentException("Тест передаёт " + args.size() + " аргум., а метод принимает " + types.length);
                    Object[] params = new Object[types.length];
                    for (int i = 0; i < types.length; i++) params[i] = convert(args.get(i), types[i]);
                    long t0 = System.nanoTime();
                    Object r = m.invoke(inst, params);
                    box[2] = (System.nanoTime() - t0) / 1e6;
                    box[0] = r;
                } catch (InvocationTargetException e) {
                    box[1] = e.getCause();
                } catch (Throwable e) {
                    box[1] = e;
                }
            }, "solution", 256L * 1024 * 1024);
            th.setDaemon(true);
            th.start();
            th.join(timeout);
            System.setOut(prev);
            String stdout = buf.toString(StandardCharsets.UTF_8);
            if (th.isAlive()) {
                out.println(MARK + "{\"ok\":false,\"timeout\":true,\"stdout\":" + str(stdout) + "}");
                out.flush();
                Runtime.getRuntime().halt(0);
            }
            if (box[1] != null) {
                Throwable e = (Throwable) box[1];
                Integer line = null;
                for (StackTraceElement el : e.getStackTrace()) if ("Solution.java".equals(el.getFileName())) { line = el.getLineNumber(); break; }
                String msg = e.getClass().getSimpleName() + (e.getMessage() != null ? ": " + e.getMessage() : "");
                out.println(MARK + "{\"ok\":false,\"error\":" + str(msg) + ",\"line\":" + line + ",\"stdout\":" + str(stdout) + "}");
            } else {
                out.println(MARK + "{\"ok\":true,\"actual\":" + toJson(box[0]) + ",\"ms\":" + box[2] + ",\"stdout\":" + str(stdout) + "}");
            }
        }
        out.flush();
        Runtime.getRuntime().halt(0);
    }

    private static String fail(String error, Integer line) {
        return "{\"ok\":false,\"error\":" + str(error) + ",\"line\":" + line + ",\"stdout\":\"\"}";
    }

    /* ---------- JSON → типы параметров метода ---------- */

    static Object convert(Object v, Type type) {
        if (type instanceof ParameterizedType) {
            ParameterizedType p = (ParameterizedType) type;
            Class<?> raw = (Class<?>) p.getRawType();
            Type[] ta = p.getActualTypeArguments();
            if (Map.class.isAssignableFrom(raw)) {
                Map<Object, Object> m = new LinkedHashMap<>();
                for (Map.Entry<?, ?> e : ((Map<?, ?>) v).entrySet()) m.put(convert(e.getKey(), ta[0]), convert(e.getValue(), ta[1]));
                return m;
            }
            Collection<Object> c = Set.class.isAssignableFrom(raw) ? new LinkedHashSet<>() : new ArrayList<>();
            for (Object x : (List<?>) v) c.add(convert(x, ta[0]));
            return c;
        }
        Class<?> c = (Class<?>) type;
        if (v == null) return null;
        if (c.isArray()) {
            List<?> list = (List<?>) v;
            Object arr = Array.newInstance(c.getComponentType(), list.size());
            for (int i = 0; i < list.size(); i++) Array.set(arr, i, convert(list.get(i), c.getComponentType()));
            return arr;
        }
        if (c == int.class || c == Integer.class) return ((Number) v).intValue();
        if (c == long.class || c == Long.class) return ((Number) v).longValue();
        if (c == double.class || c == Double.class) return ((Number) v).doubleValue();
        if (c == float.class || c == Float.class) return ((Number) v).floatValue();
        if (c == short.class || c == Short.class) return ((Number) v).shortValue();
        if (c == byte.class || c == Byte.class) return ((Number) v).byteValue();
        if (c == boolean.class || c == Boolean.class) return v;
        if (c == char.class || c == Character.class) return ((String) v).charAt(0);
        if (c == String.class) return v;
        if (List.class.isAssignableFrom(c) || c == Collection.class) return new ArrayList<>((List<?>) v);
        if (Set.class.isAssignableFrom(c)) return new LinkedHashSet<>((List<?>) v);
        return v;
    }

    /* ---------- результат → JSON ---------- */

    static String toJson(Object v) {
        if (v == null) return "null";
        if (v instanceof String || v instanceof Character) return str(v.toString());
        if (v instanceof Boolean) return v.toString();
        if (v instanceof Double || v instanceof Float) {
            double d = ((Number) v).doubleValue();
            return Double.isFinite(d) ? Double.toString(d) : str(Double.toString(d));
        }
        if (v instanceof Number) return v.toString();
        StringBuilder sb = new StringBuilder();
        if (v.getClass().isArray()) {
            sb.append('[');
            for (int i = 0; i < Array.getLength(v); i++) sb.append(i > 0 ? "," : "").append(toJson(Array.get(v, i)));
            return sb.append(']').toString();
        }
        if (v instanceof Iterable) {
            sb.append('[');
            boolean first = true;
            for (Object x : (Iterable<?>) v) { sb.append(first ? "" : ",").append(toJson(x)); first = false; }
            return sb.append(']').toString();
        }
        if (v instanceof Map) {
            sb.append('{');
            boolean first = true;
            for (Map.Entry<?, ?> e : ((Map<?, ?>) v).entrySet()) {
                sb.append(first ? "" : ",").append(str(String.valueOf(e.getKey()))).append(':').append(toJson(e.getValue()));
                first = false;
            }
            return sb.append('}').toString();
        }
        return str(v.toString());
    }

    static String str(String s) {
        StringBuilder sb = new StringBuilder("\"");
        for (char ch : s.toCharArray()) {
            switch (ch) {
                case '"': sb.append("\\\""); break;
                case '\\': sb.append("\\\\"); break;
                case '\n': sb.append("\\n"); break;
                case '\r': sb.append("\\r"); break;
                case '\t': sb.append("\\t"); break;
                default:
                    if (ch < 0x20) sb.append(String.format("\\u%04x", (int) ch));
                    else sb.append(ch);
            }
        }
        return sb.append('"').toString();
    }

    /** Минимальный JSON-парсер: объекты → LinkedHashMap, массивы → ArrayList, числа → Long/Double */
    static final class Json {
        private final String s;
        private int i;

        Json(String s) { this.s = s; }

        Object parse() {
            ws();
            char c = s.charAt(i);
            if (c == '{') {
                i++;
                Map<String, Object> m = new LinkedHashMap<>();
                ws();
                if (s.charAt(i) == '}') { i++; return m; }
                while (true) {
                    ws();
                    String k = (String) parse();
                    ws(); i++; // :
                    m.put(k, parse());
                    ws();
                    if (s.charAt(i++) == '}') return m;
                }
            }
            if (c == '[') {
                i++;
                List<Object> l = new ArrayList<>();
                ws();
                if (s.charAt(i) == ']') { i++; return l; }
                while (true) {
                    l.add(parse());
                    ws();
                    if (s.charAt(i++) == ']') return l;
                }
            }
            if (c == '"') {
                i++;
                StringBuilder sb = new StringBuilder();
                while (s.charAt(i) != '"') {
                    char ch = s.charAt(i++);
                    if (ch == '\\') {
                        char e = s.charAt(i++);
                        switch (e) {
                            case 'n': sb.append('\n'); break;
                            case 't': sb.append('\t'); break;
                            case 'r': sb.append('\r'); break;
                            case 'b': sb.append('\b'); break;
                            case 'f': sb.append('\f'); break;
                            case 'u': sb.append((char) Integer.parseInt(s.substring(i, i + 4), 16)); i += 4; break;
                            default: sb.append(e);
                        }
                    } else sb.append(ch);
                }
                i++;
                return sb.toString();
            }
            if (s.startsWith("true", i)) { i += 4; return Boolean.TRUE; }
            if (s.startsWith("false", i)) { i += 5; return Boolean.FALSE; }
            if (s.startsWith("null", i)) { i += 4; return null; }
            int st = i;
            while (i < s.length() && "+-0123456789.eE".indexOf(s.charAt(i)) >= 0) i++;
            String num = s.substring(st, i);
            if (num.contains(".") || num.contains("e") || num.contains("E")) return Double.parseDouble(num);
            return Long.parseLong(num);
        }

        private void ws() {
            while (i < s.length() && Character.isWhitespace(s.charAt(i))) i++;
        }
    }
}
