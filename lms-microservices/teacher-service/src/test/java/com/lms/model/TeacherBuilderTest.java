package com.lms.model;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertTrue;

class TeacherBuilderTest {

    @Test
    void builder_CreatesActiveTeacherByDefault() {
        // createProfileFromEvent создаёт профиль через builder — без @Builder.Default active был false
        assertTrue(Teacher.builder().id(1L).fullName("Тест").build().isActive());
    }
}
