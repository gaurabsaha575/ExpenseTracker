package com.spendwise.dto.assistant;

public record AssistantCommandResponse(
        String replyText,
        String spokenText,
        String lang,
        boolean actionExecuted,
        String actionType,
        String navigateTo,
        boolean budgetExceededAlert,
        Object data
) {}
