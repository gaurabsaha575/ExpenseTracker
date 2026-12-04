package com.spendwise.dto.assistant;

import jakarta.validation.constraints.NotBlank;

public record AssistantCommandRequest(
        @NotBlank(message = "Command text is required")
        String text,
        String lang
) {}
