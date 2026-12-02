package com.lms.dto.lesson;

import io.swagger.v3.oas.annotations.media.Schema;

import java.util.List;

@Schema(description = "Тест задачи: аргументы вызова и ожидаемый результат")
public record TaskTest(
        @Schema(description = "Аргументы функции", example = "[[2, 7, 11, 15], 9]")
        List<Object> args,

        @Schema(description = "Ожидаемый результат", example = "[0, 1]")
        Object expected,

        @Schema(description = "Скрытый тест: ученик видит только результат, без данных")
        Boolean hidden
) {}
