package com.lms.mapper;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.lms.dto.lesson.LessonRequest;
import com.lms.dto.lesson.LessonResponse;
import com.lms.dto.lesson.TaskTest;
import com.lms.model.Course;
import com.lms.model.Lesson;
import com.lms.model.LessonType;
import jakarta.persistence.EntityManager;
import org.mapstruct.Mapper;
import org.springframework.beans.factory.annotation.Autowired;

import java.util.List;

/**
 * Маппинг написан вручную: тесты хранятся в БД как JSON-текст.
 */
@Mapper(componentModel = "spring")
public abstract class LessonMapper {

    private static final TypeReference<List<TaskTest>> TESTS = new TypeReference<>() {};
    private static final TypeReference<List<String>> HINTS = new TypeReference<>() {};
    private static final TypeReference<List<Integer>> LINES = new TypeReference<>() {};

    @Autowired
    protected EntityManager entityManager;

    @Autowired
    protected ObjectMapper objectMapper;

    public LessonResponse toResponse(Lesson lesson) {
        if (lesson == null) return null;
        LessonType type = lesson.getType() == null ? LessonType.THEORY : lesson.getType();
        if (type == LessonType.THEORY) {
            return new LessonResponse(lesson.getId(), lesson.getTitle(), lesson.getContent());
        }
        return new LessonResponse(
                lesson.getId(), lesson.getTitle(), lesson.getContent(), type,
                lesson.getLanguage(), lesson.getFunctionName(), lesson.getStarterCode(),
                read(lesson.getTestsJson(), TESTS), read(lesson.getHintsJson(), HINTS),
                lesson.getBuggyCode(), read(lesson.getBugLinesJson(), LINES), lesson.getBugExplanation());
    }

    public Lesson toEntity(LessonRequest request) {
        if (request == null) return null;
        Lesson lesson = new Lesson();
        updateEntityFromDto(request, lesson);
        return lesson;
    }

    public void updateEntityFromDto(LessonRequest request, Lesson lesson) {
        if (request == null) return;
        lesson.setTitle(request.title());
        lesson.setContent(request.content());
        if (request.courseId() != null) lesson.setCourse(mapCourseIdToCourse(request.courseId()));
        LessonType type = request.type() == null ? LessonType.THEORY : request.type();
        lesson.setType(type);
        boolean practice = type == LessonType.PRACTICE;
        lesson.setLanguage(practice ? request.language() : null);
        lesson.setFunctionName(practice ? request.functionName() : null);
        lesson.setStarterCode(practice ? request.starterCode() : null);
        lesson.setTestsJson(practice ? write(request.tests()) : null);
        lesson.setHintsJson(practice ? write(request.hints()) : null);
        boolean bugHunt = practice && request.buggyCode() != null && !request.buggyCode().isBlank();
        lesson.setBuggyCode(bugHunt ? request.buggyCode() : null);
        lesson.setBugLinesJson(bugHunt ? write(request.bugLines()) : null);
        lesson.setBugExplanation(bugHunt ? request.bugExplanation() : null);
    }

    Course mapCourseIdToCourse(Long courseId) {
        return entityManager.getReference(Course.class, courseId);
    }

    private <T> T read(String json, TypeReference<T> type) {
        if (json == null || json.isBlank()) return null;
        try {
            return objectMapper.readValue(json, type);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Повреждённый JSON задачи в БД", e);
        }
    }

    private String write(Object value) {
        if (value == null) return null;
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalArgumentException("Не удалось сохранить тесты задачи", e);
        }
    }
}
