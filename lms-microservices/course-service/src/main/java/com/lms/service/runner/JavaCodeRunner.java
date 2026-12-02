package com.lms.service.runner;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.lms.dto.practice.PracticeDtos.RunResult;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Timer;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

import javax.tools.*;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.*;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;

/**
 * Проверка Java-решений: Solution.java ученика + resources/runner/Harness.java компилируются во временной папке,
 * затем запускаются в отдельном процессе JVM с ограничением памяти и времени на каждый тест.
 *
 * Это не полноценная песочница: опасные API отсекаются по тексту кода, а сам сервис должен работать в контейнере.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class JavaCodeRunner {

    private static final String MARK = "@@R ";
    /** Грубая защита от очевидных злоупотреблений: процессы, файлы, сеть, завершение JVM */
    private static final Pattern FORBIDDEN = Pattern.compile(
            "ProcessBuilder|Runtime\\s*\\.|java\\.io\\.File|java\\.nio\\.file|java\\.net|System\\s*\\.\\s*exit|ClassLoader|setSecurityManager");
    /** Параллельно не больше двух JVM — сервис живёт в 256–512 МБ */
    private static final Semaphore SLOTS = new Semaphore(2);

    private final ObjectMapper objectMapper;
    /** kursor_java_run_seconds{outcome=ok|timeout|compile_error} — время компиляции и прогона тестов */
    private final MeterRegistry meters;

    @Value("${app.runner.test-timeout-ms:2500}")
    private long testTimeoutMs;

    public List<RunResult> run(String code, String functionName, List<List<Object>> args) {
        var bad = FORBIDDEN.matcher(code);
        if (bad.find()) {
            return List.of(RunResult.error("В решении нельзя использовать «" + bad.group() + "»", lineOf(code, bad.start())));
        }
        boolean acquired = false;
        Path dir = null;
        try {
            acquired = SLOTS.tryAcquire(15, TimeUnit.SECONDS);
            if (!acquired) return List.of(RunResult.error("Сервер проверки занят — попробуйте через несколько секунд", null));
            dir = Files.createTempDirectory("kursor-java-");
            Files.writeString(dir.resolve("Solution.java"), code, StandardCharsets.UTF_8);
            try (InputStream h = new ClassPathResource("runner/Harness.java").getInputStream()) {
                Files.write(dir.resolve("Harness.java"), h.readAllBytes());
            }

            Timer.Sample sample = Timer.start(meters);
            RunResult compileError = compile(dir);
            if (compileError != null) {
                sample.stop(meters.timer("kursor.java.run", "outcome", "compile_error"));
                return List.of(compileError);
            }
            List<RunResult> results = execute(dir, functionName, args);
            sample.stop(meters.timer("kursor.java.run", "outcome", results.stream().anyMatch(RunResult::timeout) ? "timeout" : "ok"));
            return results;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return List.of(RunResult.error("Проверка прервана", null));
        } catch (IOException e) {
            log.error("Java runner failed", e);
            return List.of(RunResult.error("Не удалось запустить проверку: " + e.getMessage(), null));
        } finally {
            if (acquired) SLOTS.release();
            deleteQuietly(dir);
        }
    }

    private RunResult compile(Path dir) {
        JavaCompiler compiler = ToolProvider.getSystemJavaCompiler();
        if (compiler == null) return RunResult.error("На сервере нет компилятора Java (нужен JDK, а не JRE)", null);
        var diagnostics = new DiagnosticCollector<JavaFileObject>();
        try (var fm = compiler.getStandardFileManager(diagnostics, Locale.forLanguageTag("ru"), StandardCharsets.UTF_8)) {
            var units = fm.getJavaFileObjects(dir.resolve("Solution.java").toFile(), dir.resolve("Harness.java").toFile());
            var opts = List.of("-d", dir.toString(), "-encoding", "UTF-8", "-nowarn", "-proc:none");
            boolean ok = compiler.getTask(null, fm, diagnostics, opts, null, units).call();
            if (ok) return null;
        } catch (IOException e) {
            return RunResult.error("Ошибка компилятора: " + e.getMessage(), null);
        }
        return diagnostics.getDiagnostics().stream()
                .filter(d -> d.getKind() == Diagnostic.Kind.ERROR)
                .findFirst()
                .map(d -> RunResult.error("Ошибка компиляции: " + d.getMessage(Locale.forLanguageTag("ru")), (int) d.getLineNumber()))
                .orElse(RunResult.error("Ошибка компиляции", null));
    }

    private List<RunResult> execute(Path dir, String fn, List<List<Object>> args) throws IOException, InterruptedException {
        String java = Path.of(System.getProperty("java.home"), "bin", "java").toString();
        Process p = new ProcessBuilder(java, "-Xmx192m", "-XX:+UseSerialGC", "-XX:TieredStopAtLevel=1", "-Dfile.encoding=UTF-8",
                "-cp", dir.toString(), "Harness", fn, String.valueOf(testTimeoutMs))
                .directory(dir.toFile())
                .redirectError(ProcessBuilder.Redirect.DISCARD)
                .start();
        try (OutputStream in = p.getOutputStream()) {
            in.write(objectMapper.writeValueAsBytes(args));
        }
        long budget = args.size() * testTimeoutMs + 8000;
        if (!p.waitFor(budget, TimeUnit.MILLISECONDS)) p.destroyForcibly();
        String out = new String(p.getInputStream().readAllBytes(), StandardCharsets.UTF_8);

        List<RunResult> results = new ArrayList<>();
        for (String line : out.split("\\R")) {
            if (!line.startsWith(MARK)) continue;
            JsonNode n = objectMapper.readTree(line.substring(MARK.length()));
            results.add(new RunResult(
                    n.path("ok").asBoolean(),
                    n.has("actual") ? objectMapper.treeToValue(n.get("actual"), Object.class) : null,
                    n.hasNonNull("error") ? n.get("error").asText() : null,
                    n.hasNonNull("line") ? n.get("line").asInt() : null,
                    n.path("stdout").asText(""),
                    n.hasNonNull("ms") ? n.get("ms").asDouble() : null,
                    n.path("timeout").asBoolean()));
        }
        boolean stopped = !results.isEmpty() && (results.get(results.size() - 1).timeout() || results.size() == 1 && !results.get(0).ok() && results.get(0).error() != null && args.size() > 1 && results.get(0).error().contains("не найден"));
        if (results.size() < args.size() && !stopped) {
            results.add(RunResult.error("Программа завершилась досрочно (нехватка памяти или бесконечная рекурсия?)", null));
        }
        return results;
    }

    private static Integer lineOf(String code, int offset) {
        int line = 1;
        for (int i = 0; i < offset && i < code.length(); i++) if (code.charAt(i) == '\n') line++;
        return line;
    }

    private static void deleteQuietly(Path dir) {
        if (dir == null) return;
        try (var walk = Files.walk(dir)) {
            walk.sorted(Comparator.reverseOrder()).forEach(f -> f.toFile().delete());
        } catch (IOException ignored) {
            // временная папка — не критично
        }
    }
}
