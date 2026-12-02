package com.lms.service;

import com.lms.client.EnrollmentClient;
import com.lms.common.exception.BaseException;
import com.lms.common.exception.ResourceNotFoundException;
import com.lms.model.Course;
import com.lms.repository.CourseRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class CourseAccessServiceTest {

    @Mock private CourseRepository courseRepository;
    @Mock private EnrollmentClient enrollmentClient;

    @InjectMocks
    private CourseAccessService access;

    private final Course course = Course.builder().id(10L).teacherId(2L).build();

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    private void login(Long userId, String role) {
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(userId, null, List.of(new SimpleGrantedAuthority(role))));
    }

    @Test
    void owner_CanManage() {
        login(2L, "ROLE_TEACHER");
        when(courseRepository.findById(10L)).thenReturn(Optional.of(course));

        assertSame(course, access.requireManageable(10L));
    }

    @Test
    void anotherTeacher_CannotManage() {
        login(3L, "ROLE_TEACHER");
        when(courseRepository.findById(10L)).thenReturn(Optional.of(course));

        BaseException e = assertThrows(BaseException.class, () -> access.requireManageable(10L));
        assertEquals(HttpStatus.FORBIDDEN, e.getStatus());
    }

    @Test
    void admin_CanManageAnyCourse() {
        login(1L, "ROLE_ADMIN");
        when(courseRepository.findById(10L)).thenReturn(Optional.of(course));

        assertDoesNotThrow(() -> access.requireManageable(10L));
    }

    @Test
    void student_CannotManage() {
        login(2L, "ROLE_STUDENT"); // даже с совпадающим id
        when(courseRepository.findById(10L)).thenReturn(Optional.of(course));

        assertThrows(BaseException.class, () -> access.requireManageable(10L));
    }

    @Test
    void missingCourse_IsNotFound() {
        login(2L, "ROLE_TEACHER");
        when(courseRepository.findById(10L)).thenReturn(Optional.empty());

        assertThrows(ResourceNotFoundException.class, () -> access.requireManageable(10L));
    }

    @Test
    void notEnrolledStudent_CannotRead() {
        login(5L, "ROLE_STUDENT");
        when(enrollmentClient.checkEnrollment(5L, 10L)).thenReturn(false);

        BaseException e = assertThrows(BaseException.class, () -> access.assertCanRead(10L));
        assertEquals(HttpStatus.FORBIDDEN, e.getStatus());
    }

    @Test
    void enrolledStudent_CanRead() {
        login(5L, "ROLE_STUDENT");
        when(enrollmentClient.checkEnrollment(5L, 10L)).thenReturn(true);

        assertDoesNotThrow(() -> access.assertCanRead(10L));
    }

    @Test
    void teacher_CanReadWithoutEnrollment() {
        login(3L, "ROLE_TEACHER");

        assertDoesNotThrow(() -> access.assertCanRead(10L));
        verifyNoInteractions(enrollmentClient);
    }
}
