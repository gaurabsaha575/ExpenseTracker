package com.spendwise.mapper;

import com.spendwise.dto.category.CategoryResponse;
import com.spendwise.entity.Category;
import org.mapstruct.Mapper;

@Mapper(componentModel = "spring")
public interface CategoryMapper {
    CategoryResponse toResponse(Category category);
}
