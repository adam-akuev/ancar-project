package com.lms.repository;

import com.lms.model.Submission;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface SubmissionRepository extends JpaRepository<Submission, Long> {
    List<Submission> findByStudentIdAndLessonIdOrderByCreatedAtDesc(Long studentId, Long lessonId);

    List<Submission> findByLessonIdInOrderByCreatedAtAsc(Collection<Long> lessonIds);

    List<Submission> findByStudentIdOrderByCreatedAtAsc(Long studentId);
}
