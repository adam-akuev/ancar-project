package com.lms.mapper;

import com.lms.dto.progress.LessonProgressResponse;
import com.lms.dto.review.ReviewRequestDto;
import com.lms.model.Course;
import com.lms.model.LessonProgress;
import com.lms.model.Review;
import org.junit.jupiter.api.Test;
import org.mapstruct.factory.Mappers;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

/** Регрессии на сгенерированный MapStruct-код и Lombok-builder'ы */
class MappingRegressionTest {

    private static LessonProgress progress(long id, long lessonId) {
        LessonProgress p = new LessonProgress();
        p.setId(id);
        p.setLessonId(lessonId);
        p.setCompleted(true);
        return p;
    }

    @Test
    void progressMapper_FillsCompletedLessonIds() {
        LessonProgressMapper mapper = Mappers.getMapper(LessonProgressMapper.class);

        LessonProgressResponse r = mapper.toResponse(50, List.of(progress(1, 11), progress(2, 12)));

        assertEquals(List.of(11L, 12L), r.completedLessonIds());
        assertEquals(12L, r.lastCompletedLessonId());
    }

    @Test
    void reviewMapper_SetsCreatedAt() {
        ReviewMapper mapper = Mappers.getMapper(ReviewMapper.class);

        Review review = mapper.toEntity(new ReviewRequestDto(5, "Отлично"), 1L, 2L);

        assertNotNull(review.getCreatedAt());
    }

    @Test
    void courseBuilder_InitializesLessons() {
        assertNotNull(Course.builder().title("T").build().getLessons());
    }
}
