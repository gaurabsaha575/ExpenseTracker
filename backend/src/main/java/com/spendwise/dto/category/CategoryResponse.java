package com.spendwise.dto.category;

public record CategoryResponse(
        Long id,
        String name,
        String color,
        String icon,
        boolean defaultCategory
) {}
