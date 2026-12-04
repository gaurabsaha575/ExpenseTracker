package com.spendwise.service.impl;

import com.spendwise.dto.category.CategoryRequest;
import com.spendwise.dto.category.CategoryResponse;
import com.spendwise.entity.Category;
import com.spendwise.entity.User;
import com.spendwise.exception.BadRequestException;
import com.spendwise.exception.DuplicateResourceException;
import com.spendwise.exception.ForbiddenException;
import com.spendwise.exception.ResourceNotFoundException;
import com.spendwise.mapper.CategoryMapper;
import com.spendwise.repository.CategoryRepository;
import com.spendwise.repository.ExpenseRepository;
import com.spendwise.repository.UserRepository;
import com.spendwise.service.CategoryService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Slf4j
@Service
@RequiredArgsConstructor
public class CategoryServiceImpl implements CategoryService {

    private final CategoryRepository categoryRepository;
    private final ExpenseRepository expenseRepository;
    private final UserRepository userRepository;
    private final CategoryMapper categoryMapper;

    @Override
    @Transactional(readOnly = true)
    public List<CategoryResponse> getAllCategories(Long userId) {
        return categoryRepository.findAllAccessibleByUserId(userId)
                .stream()
                .map(categoryMapper::toResponse)
                .toList();
    }

    @Override
    @Transactional
    public CategoryResponse createCategory(Long userId, CategoryRequest request) {
        String name = request.name().trim();
        if (categoryRepository.existsByNameIgnoreCaseAndUserIsNull(name)
                || categoryRepository.existsByNameIgnoreCaseAndUserId(name, userId)) {
            throw new DuplicateResourceException("Category '" + name + "' already exists");
        }

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        Category category = Category.builder()
                .user(user)
                .name(name)
                .color(request.color().trim())
                .icon(request.icon().trim())
                .defaultCategory(false)
                .build();

        Category saved = categoryRepository.save(category);
        log.info("Created custom category id={} for userId={}", saved.getId(), userId);
        return categoryMapper.toResponse(saved);
    }

    @Override
    @Transactional
    public CategoryResponse updateCategory(Long userId, Long categoryId, CategoryRequest request) {
        Category category = findOwnedCustomCategory(userId, categoryId);
        category.setName(request.name().trim());
        category.setColor(request.color().trim());
        category.setIcon(request.icon().trim());
        return categoryMapper.toResponse(categoryRepository.save(category));
    }

    @Override
    @Transactional
    public void deleteCategory(Long userId, Long categoryId) {
        Category category = findOwnedCustomCategory(userId, categoryId);
        if (expenseRepository.countByCategoryId(categoryId) > 0) {
            throw new BadRequestException("Cannot delete a category that has existing expenses");
        }
        categoryRepository.delete(category);
        log.info("Deleted custom category id={} for userId={}", categoryId, userId);
    }

    private Category findOwnedCustomCategory(Long userId, Long categoryId) {
        Category category = categoryRepository.findById(categoryId)
                .orElseThrow(() -> new ResourceNotFoundException("Category not found"));
        if (category.isDefaultCategory() || category.getUser() == null || !category.getUser().getId().equals(userId)) {
            throw new ForbiddenException("Default categories cannot be modified or deleted");
        }
        return category;
    }
}
