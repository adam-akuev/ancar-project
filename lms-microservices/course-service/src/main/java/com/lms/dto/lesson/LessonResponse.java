package com.lms.dto.lesson;

import com.lms.model.LessonType;
import io.swagger.v3.oas.annotations.media.Schema;

import java.util.List;

@Schema(description = "Информация об уроке")
public record LessonResponse(
        @Schema(description = "Уникальный идентификатор урока", example = "1001")
        Long id,

        @Schema(description = "Название урока", example = "Введение в Spring Security")
        String title,

        @Schema(description = "Содержимое урока или условие задачи")
        String content,

        @Schema(description = "Тип урока", example = "THEORY")
        LessonType type,

        @Schema(description = "Язык задачи", example = "java")
        String language,

        @Schema(description = "Функция/метод, который вызывают тесты", example = "twoSum")
        String functionName,

        @Schema(description = "Стартовый код")
        String starterCode,

        @Schema(description = "Тесты задачи")
        List<TaskTest> tests,

        @Schema(description = "Подсказки преподавателя")
        List<String> hints,

        @Schema(description = "«Найди ошибку у ИИ»: решение с ошибкой")
        String buggyCode,

        @Schema(description = "Номера строк с ошибкой")
        List<Integer> bugLines,

        @Schema(description = "Разбор ошибки от преподавателя")
        String bugExplanation
) {
    /** Урок-теория (старый контракт) */
    public LessonResponse(Long id, String title, String content) {
        this(id, title, content, LessonType.THEORY, null, null, null, null, null, null, null, null);
    }
}
