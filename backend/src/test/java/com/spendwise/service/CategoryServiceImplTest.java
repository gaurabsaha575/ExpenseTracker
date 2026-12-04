package com.spendwise.service;

import com.spendwise.dto.category.CategoryRequest;
import com.spendwise.entity.Category;
import com.spendwise.entity.User;
import com.spendwise.exception.DuplicateResourceException;
import com.spendwise.exception.ForbiddenException;
import com.spendwise.mapper.CategoryMapper;
import com.spendwise.repository.CategoryRepository;
import com.spendwise.repository.ExpenseRepository;
import com.spendwise.repository.UserRepository;
import com.spendwise.service.impl.CategoryServiceImpl;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class CategoryServiceImplTest {

    @Mock private CategoryRepository categoryRepository;
    @Mock private ExpenseRepository expenseRepository;
    @Mock private UserRepository userRepository;
    @Mock private CategoryMapper categoryMapper;

    @InjectMocks
    private CategoryServiceImpl categoryService;

    @Test
    void createCategory_DuplicateDefaultName_ThrowsConflict() {
        when(categoryRepository.existsByNameIgnoreCaseAndUserIsNull("Food")).thenReturn(true);

        assertThatThrownBy(() -> categoryService.createCategory(1L, new CategoryRequest("Food", "#F97316", "utensils")))
                .isInstanceOf(DuplicateResourceException.class);
    }

    @Test
    void deleteCategory_DefaultCategory_ThrowsForbidden() {
        Category def = Category.builder().id(1L).name("Food").defaultCategory(true).build();
        when(categoryRepository.findById(1L)).thenReturn(Optional.of(def));

        assertThatThrownBy(() -> categoryService.deleteCategory(1L, 1L))
                .isInstanceOf(ForbiddenException.class);
    }

    @Test
    void deleteCategory_OtherUsersCategory_ThrowsForbidden() {
        User owner = User.builder().id(2L).build();
        Category custom = Category.builder().id(50L).user(owner).defaultCategory(false).build();
        when(categoryRepository.findById(50L)).thenReturn(Optional.of(custom));

        assertThatThrownBy(() -> categoryService.deleteCategory(1L, 50L))
                .isInstanceOf(ForbiddenException.class);
    }
}
