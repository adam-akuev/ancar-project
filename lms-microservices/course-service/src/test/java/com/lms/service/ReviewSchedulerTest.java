package com.lms.service;

import com.lms.dto.practice.PracticeDtos.ReviewItem;
import com.lms.dto.practice.PracticeDtos.ReviewResponse;
import com.lms.model.Course;
import com.lms.model.Lesson;
import com.lms.model.LessonType;
import com.lms.model.Submission;
import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class ReviewSchedulerTest {

    private static final LocalDateTime NOW = LocalDateTime.of(2026, 12, 10, 12, 0);
    private final List<Submission> subs = new ArrayList<>();
    private final Course course = Course.builder().id(5L).title("Python с нуля").build();
    private final Map<Long, Lesson> lessons = Map.of(
            1L, lesson(1L, "Чётное"), 2L, lesson(2L, "Максимум"), 3L, lesson(3L, "Сумма двух"), 4L, lesson(4L, "Скобки"));

    private Lesson lesson(long id, String title) {
        return Lesson.builder().id(id).title(title).type(LessonType.PRACTICE).language("python").course(course).build();
    }

    /** Попытка daysAgo дней назад (дробные — часы) */
    private void attempt(long lesson, int passed, int total, int hints, double daysAgo) {
        Submission s = new Submission();
        s.setStudentId(1L);
        s.setLessonId(lesson);
        s.setPassed(passed);
        s.setTotal(total);
        s.setHintsUsed(hints);
        s.setCreatedAt(NOW.minusMinutes((long) (daysAgo * 24 * 60)));
        subs.add(s);
    }

    private ReviewResponse run() {
        return ReviewScheduler.compute(lessons, subs, NOW);
    }

    @Test
    void easySolveIsNotReviewed() {
        attempt(1, 4, 4, 0, 5);
        ReviewResponse r = run();
        assertTrue(r.due().isEmpty());
        assertTrue(r.upcoming().isEmpty());
    }

    @Test
    void unsolvedIsDueNow() {
        attempt(3, 2, 4, 1, 2);
        attempt(3, 3, 4, 2, 1);
        ReviewItem item = run().due().get(0);
        assertEquals(3L, item.lessonId());
        assertEquals("Не решена: лучший результат 3 из 4", item.reason());
        assertEquals("Python с нуля", item.courseTitle());
    }

    @Test
    void hardSolveComesBackAfterOneDayThenThreeThenSeven() {
        // Решена с 3-й попытки 2 дня назад → повтор через 1 день уже наступил
        attempt(2, 1, 4, 0, 2.1);
        attempt(2, 2, 4, 0, 2.05);
        attempt(2, 4, 4, 0, 2);
        ReviewItem due = run().due().get(0);
        assertEquals("Решена с 3-й попытки", due.reason());
        assertEquals(NOW.minusDays(1), due.dueAt());

        // Успешный повтор сегодня → следующий через 3 дня
        attempt(2, 4, 4, 0, 0);
        ReviewResponse r = run();
        assertTrue(r.due().isEmpty());
        assertEquals("Повтор 2 из 3", r.upcoming().get(0).reason());
        assertEquals(NOW.plusDays(3), r.upcoming().get(0).dueAt());
    }

    @Test
    void solveWithHintIsHardEvenOnFirstTry() {
        attempt(4, 8, 8, 1, 0.5);
        ReviewResponse r = run();
        assertTrue(r.due().isEmpty());
        assertEquals("Решена с подсказкой", r.upcoming().get(0).reason());
    }

    @Test
    void failedReviewIsDueNowAndMasteredIsDropped() {
        attempt(2, 4, 4, 1, 30);
        attempt(2, 4, 4, 1, 28);
        attempt(2, 4, 4, 1, 24);
        attempt(2, 4, 4, 1, 16); // три успешных повтора → усвоена
        assertTrue(run().due().isEmpty() && run().upcoming().isEmpty());

        attempt(4, 3, 3, 2, 3);
        attempt(4, 1, 3, 2, 0.2); // повтор провалился
        assertEquals("Повтор не удался — попробуйте ещё раз", run().due().get(0).reason());
    }
}
