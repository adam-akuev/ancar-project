package com.lms.service;

import com.lms.common.exception.BaseException;
import com.lms.common.exception.ResourceNotFoundException;
import com.lms.dto.quiz.SubmitQuizRequest;
import com.lms.repository.QuizRepository;
import com.lms.repository.UserQuizAttemptRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.http.HttpStatus;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class QuizServiceTest {

    @Mock private QuizRepository quizRepository;
    @Mock private UserQuizAttemptRepository attemptRepository;
    @Mock private LessonProgressService progressService;
    @Mock private CourseAccessService courseAccessService;
    @Mock private RabbitTemplate rabbitTemplate;

    @InjectMocks
    private QuizService quizService;

    private final SubmitQuizRequest answers = new SubmitQuizRequest(List.of(new SubmitQuizRequest.AnswerDto(1L, 1L)));

    @Test
    void submit_Forbidden_WhenNotEnrolled() {
        doThrow(new BaseException("Сначала запишитесь!", HttpStatus.FORBIDDEN))
                .when(courseAccessService).assertEnrolled(7L, 10L);

        assertThrows(BaseException.class, () -> quizService.submitQuiz(10L, 7L, answers));
        verifyNoInteractions(attemptRepository, rabbitTemplate);
    }

    @Test
    void submit_Conflict_WhenLessonsNotCompleted() {
        when(progressService.isAllLessonsCompleted(7L, 10L)).thenReturn(false);

        BaseException e = assertThrows(BaseException.class, () -> quizService.submitQuiz(10L, 7L, answers));
        assertEquals(HttpStatus.CONFLICT, e.getStatus());
        verifyNoInteractions(attemptRepository, rabbitTemplate);
    }

    @Test
    void getQuiz_NotFound_Is404() {
        when(progressService.isAllLessonsCompleted(7L, 10L)).thenReturn(true);
        when(quizRepository.findByCourseIdWithQuestions(10L)).thenReturn(Optional.empty());

        assertThrows(ResourceNotFoundException.class, () -> quizService.getFinalQuiz(10L, 7L));
    }

    @Test
    void manage_Forbidden_ForNonOwner() {
        when(courseAccessService.requireManageable(10L))
                .thenThrow(new BaseException("Вы можете изменять только свои курсы", HttpStatus.FORBIDDEN));

        assertThrows(BaseException.class, () -> quizService.getQuizForManagement(10L));
        verifyNoInteractions(quizRepository);
    }
}
