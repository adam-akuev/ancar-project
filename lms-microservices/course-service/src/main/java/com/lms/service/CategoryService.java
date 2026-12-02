package com.lms.service;

import com.lms.common.exception.BaseException;
import com.lms.dto.category.CategoryRequest;
import com.lms.dto.category.CategoryResponse;
import com.lms.mapper.CategoryMapper;
import com.lms.model.Category;
import com.lms.repository.CategoryRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.text.Normalizer;
import java.util.List;
import java.util.Locale;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class CategoryService {

    private final CategoryRepository categoryRepository;
    private final CategoryMapper categoryMapper;

    public List<CategoryResponse> getAll() {
        return categoryMapper.toResponseList(categoryRepository.findAll());
    }

    @Transactional
    public CategoryResponse createCategory(CategoryRequest request) {
        String trimmedName = request.name().trim();

        if (categoryRepository.existsByNameIgnoreCase(trimmedName)) {
            throw new BaseException("Категория с таким названием уже существует", HttpStatus.CONFLICT);
        }

        Category category = categoryMapper.toEntity(request);

        category.setName(trimmedName);
        category.setSlug(generateSlug(trimmedName));

        Category savedCategory = categoryRepository.save(category);
        return categoryMapper.toResponse(savedCategory);
    }

    private static final String[] CYRILLIC = {
            "a", "b", "v", "g", "d", "e", "zh", "z", "i", "y", "k", "l", "m", "n", "o", "p",
            "r", "s", "t", "u", "f", "kh", "ts", "ch", "sh", "shch", "", "y", "", "e", "yu", "ya"};

    /**
     * Slug уникален в БД. Раньше кириллица просто выбрасывалась, и вторая русская категория
     * падала с конфликтом пустого slug — теперь транслитерируем, а пустой/занятый делаем уникальным.
     */
    String generateSlug(String input) {
        if (input == null || input.isBlank()) return uniqueSlug("category");
        StringBuilder sb = new StringBuilder();
        for (char ch : input.trim().toLowerCase(Locale.ROOT).toCharArray()) {
            if (ch >= 'а' && ch <= 'я') sb.append(CYRILLIC[ch - 'а']);
            else if (ch == 'ё') sb.append("e");
            else sb.append(ch);
        }
        String normalized = Normalizer.normalize(sb.toString().replaceAll("\\s+", "-"), Normalizer.Form.NFD);
        String slug = normalized.replaceAll("[^\\w-]", "").replaceAll("-{2,}", "-").replaceAll("^-|-$", "").toLowerCase(Locale.ROOT);
        return uniqueSlug(slug.isEmpty() ? "category" : slug);
    }

    private String uniqueSlug(String base) {
        String slug = base;
        for (int i = 2; categoryRepository.existsBySlug(slug); i++) slug = base + "-" + i;
        return slug;
    }
}