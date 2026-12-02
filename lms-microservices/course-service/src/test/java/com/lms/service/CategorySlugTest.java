package com.lms.service;

import com.lms.mapper.CategoryMapper;
import com.lms.repository.CategoryRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class CategorySlugTest {

    @Mock private CategoryRepository categoryRepository;
    @Mock private CategoryMapper categoryMapper;
    @InjectMocks private CategoryService categoryService;

    @Test
    void cyrillicIsTransliterated() {
        when(categoryRepository.existsBySlug(anyString())).thenReturn(false);
        assertEquals("instrumenty", categoryService.generateSlug("Инструменты"));
        assertEquals("algoritmy-i-struktury", categoryService.generateSlug("Алгоритмы и структуры"));
        assertEquals("java-core", categoryService.generateSlug("Java Core"));
    }

    @Test
    void takenSlugGetsSuffix() {
        when(categoryRepository.existsBySlug("python")).thenReturn(true);
        when(categoryRepository.existsBySlug("python-2")).thenReturn(false);
        assertEquals("python-2", categoryService.generateSlug("Python!"));
    }

    @Test
    void emptySlugFallsBack() {
        when(categoryRepository.existsBySlug(anyString())).thenReturn(false);
        assertEquals("category", categoryService.generateSlug("!!!"));
    }
}
