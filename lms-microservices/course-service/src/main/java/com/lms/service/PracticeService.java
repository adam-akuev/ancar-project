package com.lms.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.lms.common.exception.ResourceNotFoundException;
import com.lms.dto.practice.PracticeDtos.FailedTest;
import com.lms.dto.practice.PracticeDtos.HintRequest;
import com.lms.dto.practice.PracticeDtos.HintResponse;
import com.lms.dto.practice.PracticeDtos.SubmissionRequest;
import com.lms.mapper.LessonMapper;
import com.lms.dto.practice.PracticeDtos.SubmissionResponse;
import com.lms.model.Lesson;
import com.lms.model.LessonType;
import com.lms.model.Submission;
import com.lms.repository.LessonRepository;
import com.lms.repository.SubmissionRepository;
import com.lms.client.EnrollmentClient;
import com.lms.client.StudentClient;
import com.lms.dto.practice.PracticeDtos.CourseStats;
import com.lms.dto.practice.PracticeDtos.ReviewResponse;
import com.lms.dto.practice.PracticeDtos.SkillProfile;
import com.lms.model.Course;
import com.lms.repository.CourseRepository;
import com.lms.service.ai.AiHintService;
import io.micrometer.core.instrument.MeterRegistry;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class PracticeService {

    private final LessonRepository lessonRepository;
    private final SubmissionRepository submissionRepository;
    private final CourseAccessService courseAccessService;
    private final LessonMapper lessonMapper;
    private final ObjectMapper objectMapper;
    private final StudentClient studentClient;
    private final EnrollmentClient enrollmentClient;
    private final CourseRepository courseRepository;
    private final AiHintService aiHintService;
    /** Метрики обучения для Grafana: kursor_submissions_total, kursor_hints_total */
    private final MeterRegistry meters;

    /**
     * Ряды счётчиков с нулём заранее: иначе первая попытка создаёт ряд сразу со значением 1,
     * и increase() в Prometheus её не видит (в Grafana остаётся 0).
     */
    @jakarta.annotation.PostConstruct
    void registerMetrics() {
        for (String language : List.of("python", "javascript", "java")) {
            for (String result : List.of("solved", "failed")) meters.counter("kursor.submissions", "language", language, "result", result);
        }
        for (String source : List.of("ai", "teacher")) {
            for (int level = 1; level <= 3; level++) meters.counter("kursor.hints", "source", source, "level", String.valueOf(level));
        }
    }

    @Transactional
    public SubmissionResponse submit(Long studentId, Long lessonId, SubmissionRequest req) {
        Lesson lesson = practiceLesson(lessonId);
        courseAccessService.assertCanRead(lesson.getCourse().getId());

        Submission s = new Submission();
        s.setStudentId(studentId);
        s.setLessonId(lessonId);
        s.setCode(req.code());
        s.setPassed(Math.min(req.passed(), req.total()));
        s.setTotal(req.total());
        s.setHintsUsed(req.hintsUsed());
        SubmissionResponse saved = toResponse(submissionRepository.save(s));
        meters.counter("kursor.submissions",
                "language", String.valueOf(lesson.getLanguage()),
                "result", req.total() > 0 && req.passed() >= req.total() ? "solved" : "failed").increment();
        return saved;
    }

    public List<SubmissionResponse> mine(Long studentId, Long lessonId) {
        return submissionRepository.findByStudentIdAndLessonIdOrderByCreatedAtDesc(studentId, lessonId)
                .stream().map(this::toResponse).toList();
    }

    /**
     * Подсказка уровня 1–3: разбор упавшего теста + персональная подсказка ИИ-наставника по коду ученика.
     * Если ИИ выключен (нет LLM_API_KEY), недоступен, исчерпан лимит или ответ содержал код — подсказка преподавателя.
     */
    public HintResponse hint(Long userId, Long lessonId, HintRequest req) {
        Lesson lesson = practiceLesson(lessonId);
        courseAccessService.assertCanRead(lesson.getCourse().getId());

        int level = Math.max(1, Math.min(3, req.level()));
        List<String> hints = lessonMapper.toResponse(lesson).hints();
        String base = hints != null && hints.size() >= level && !hints.get(level - 1).isBlank()
                ? hints.get(level - 1)
                : "Перечитайте условие и проверьте граничные случаи: пустой ввод, один элемент, отрицательные числа.";

        FailedTest ft = req.failedTest();
        String lead = "";
        if (ft != null && ft.error() != null && ft.error().startsWith("Превышен лимит")) {
            lead = "Решение верное на маленьких входах, но не укладывается по времени на большом скрытом тесте. Оцените сложность вашего алгоритма.\n\n";
        } else if (ft != null && ft.error() != null) {
            String[] lines = ft.error().strip().split("\\R");
            lead = "Код падает с ошибкой «" + lines[lines.length - 1] + "». Сначала разберитесь с ней.\n\n";
        } else if (ft != null && ft.args() != null && !ft.args().isEmpty()) {
            lead = "Посмотрите на тест с входом " + json(ft.args()).replaceAll("^\\[|]$", "")
                    + ": ожидалось " + json(ft.expected()) + ", а получилось " + json(ft.actual()) + ".\n\n";
        }
        String finalLead = lead;
        HintResponse res = aiHintService.hint(userId, lesson, level, req.code(), lead, base)
                .map(ai -> new HintResponse(level, finalLead + ai, "ai"))
                .orElseGet(() -> new HintResponse(level, finalLead + base, "teacher"));
        meters.counter("kursor.hints", "source", res.source(), "level", String.valueOf(level)).increment();
        return res;
    }

    /** Что ученику пора повторить (интервальное повторение по его попыткам) */
    public ReviewResponse review(Long studentId) {
        List<Submission> subs = submissionRepository.findByStudentIdOrderByCreatedAtAsc(studentId);
        if (subs.isEmpty()) return new ReviewResponse(List.of(), List.of());
        Set<Long> lessonIds = subs.stream().map(Submission::getLessonId).collect(Collectors.toSet());
        Map<Long, Lesson> lessons = lessonRepository.findAllById(lessonIds).stream()
                .filter(l -> l.getType() == LessonType.PRACTICE)
                .collect(Collectors.toMap(Lesson::getId, l -> l));
        return ReviewScheduler.compute(lessons, subs, LocalDateTime.now());
    }

    /** Профиль навыков ученика: курсы (записан или пробовал задачи), языки, календарь активности, серии */
    public SkillProfile skills(Long studentId) {
        List<Submission> subs = submissionRepository.findByStudentIdOrderByCreatedAtAsc(studentId);
        Set<Long> courseIds = new LinkedHashSet<>();
        try {
            courseIds.addAll(enrollmentClient.getStudentCourseIds(studentId));
        } catch (Exception e) {
            log.warn("Не удалось получить курсы ученика: {}", e.getMessage());
        }
        if (!subs.isEmpty()) {
            lessonRepository.findAllById(subs.stream().map(Submission::getLessonId).collect(Collectors.toSet()))
                    .forEach(l -> courseIds.add(l.getCourse().getId()));
        }
        List<Course> courses = courseRepository.findAllById(courseIds).stream().sorted(Comparator.comparing(Course::getId)).toList();
        Map<Long, List<Lesson>> tasks = new LinkedHashMap<>();
        for (Course c : courses) {
            tasks.put(c.getId(), lessonRepository.findByCourseId(c.getId()).stream()
                    .filter(l -> l.getType() == LessonType.PRACTICE)
                    .sorted(Comparator.comparing(Lesson::getId))
                    .toList());
        }
        return SkillProfileCalculator.compute(courses, tasks, subs, LocalDate.now());
    }

    /** Аналитика курса для его преподавателя (или администратора) */
    public CourseStats courseStats(Long courseId) {
        courseAccessService.requireManageable(courseId);
        List<Lesson> tasks = lessonRepository.findByCourseId(courseId).stream()
                .filter(l -> l.getType() == LessonType.PRACTICE)
                .sorted(Comparator.comparing(Lesson::getId))
                .toList();
        if (tasks.isEmpty()) return new CourseStats(0, 0, List.of(), List.of());
        List<Submission> subs = submissionRepository.findByLessonIdInOrderByCreatedAtAsc(tasks.stream().map(Lesson::getId).toList());
        return PracticeStatsCalculator.compute(tasks, subs, studentNames(subs));
    }

    private Map<Long, String> studentNames(List<Submission> subs) {
        Set<Long> ids = subs.stream().map(Submission::getStudentId).collect(Collectors.toSet());
        if (ids.isEmpty()) return Map.of();
        try {
            return studentClient.names(ids);
        } catch (Exception e) {
            log.warn("Не удалось получить имена учеников: {}", e.getMessage());
            return Map.of();
        }
    }

    private String json(Object v) {
        try {
            return objectMapper.writeValueAsString(v);
        } catch (Exception e) {
            return String.valueOf(v);
        }
    }

    private Lesson practiceLesson(Long lessonId) {
        Lesson lesson = lessonRepository.findById(lessonId)
                .orElseThrow(() -> new ResourceNotFoundException("Урок с ID " + lessonId + " не найден"));
        if (lesson.getType() != LessonType.PRACTICE) {
            throw new ResourceNotFoundException("Урок " + lessonId + " — не задача");
        }
        return lesson;
    }

    private SubmissionResponse toResponse(Submission s) {
        return new SubmissionResponse(s.getId(), s.getLessonId(), s.getCode(), s.getPassed(), s.getTotal(), s.getHintsUsed(), s.getCreatedAt());
    }
}
