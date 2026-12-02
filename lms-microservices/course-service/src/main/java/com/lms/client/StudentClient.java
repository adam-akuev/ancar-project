package com.lms.client;

import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;

import java.util.Collection;
import java.util.Map;

@FeignClient(name = "student-service", contextId = "internalStudentClient")
public interface StudentClient {

    @GetMapping("/api/students/internal/names")
    Map<Long, String> names(@RequestParam("ids") Collection<Long> ids);
}
