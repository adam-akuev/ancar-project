package com.lms.service.ai;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class HintGuardTest {

    @Test
    void plainAdviceAndRussianPseudocodePass() {
        assertFalse(HintGuard.leaksCode(
                "Посмотрите на начальное значение максимума: подойдёт ли 0, если все числа отрицательные?", "find_max"));
        assertFalse(HintGuard.leaksCode("""
                1. Возьмите первый элемент как текущий максимум.
                2. Пройдите по остальным элементам.
                3. Если элемент больше максимума — запомните его.
                4. Верните максимум.""", "find_max"));
        // упоминание функции и переменной в тексте — не код
        assertFalse(HintGuard.leaksCode("Ваша функция find_max(nums) возвращает 0 на тесте [-7, -2, -9]. Где задаётся best = 0?", "find_max"));
    }

    @Test
    void codeBlocksAreRejected() {
        assertTrue(HintGuard.leaksCode("Попробуйте так:\n```\nbest = nums[0]\n```", "find_max"));
    }

    @Test
    void pythonSolutionIsRejected() {
        assertTrue(HintGuard.leaksCode("def find_max(nums):\n    best = nums[0]\n    for x in nums:\n        if x > best:\n            best = x\n    return best", "find_max"));
        assertTrue(HintGuard.leaksCode("Например:\nfor x in nums:\n    if x > best:\n        best = x", "find_max"));
    }

    @Test
    void javaAndJsSolutionsAreRejected() {
        assertTrue(HintGuard.leaksCode("public static boolean isPrime(int n) { return n > 1; }", "isPrime"));
        assertTrue(HintGuard.leaksCode("for (int d = 2; d * d <= n; d++) {\n  if (n % d == 0) return false;\n}", "isPrime"));
        assertTrue(HintGuard.leaksCode("const unique = (arr) => [...new Set(arr)];", "unique"));
    }

    @Test
    void tidyRemovesMarkdown() {
        assertEquals("Идея\n\nСтек поможет.", HintGuard.tidy("## Идея\n\n\n\n**Стек** поможет.".replace("**Стек**", "Стек")));
        assertEquals("Важно: стек", HintGuard.tidy("Важно: **стек**"));
    }
}
