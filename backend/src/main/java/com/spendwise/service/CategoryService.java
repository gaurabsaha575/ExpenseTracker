package com.spendwise.service;

import com.spendwise.dto.category.CategoryRequest;
import com.spendwise.dto.category.CategoryResponse;

import java.util.List;

public interface CategoryService {
    List<CategoryResponse> getAllCategories(Long userId);
    CategoryResponse createCategory(Long userId, CategoryRequest request);
    CategoryResponse updateCategory(Long userId, Long categoryId, CategoryRequest request);
    void deleteCategory(Long userId, Long categoryId);
}
