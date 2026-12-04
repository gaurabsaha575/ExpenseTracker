package com.spendwise.dto.category;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CategoryRequest(
        @NotBlank(message = "Category name is required")
        @Size(min = 2, max = 60, message = "Category name must be between 2 and 60 characters")
        String name,

        @NotBlank(message = "Color is required")
        String color,

        @NotBlank(message = "Icon is required")
        String icon
) {}
