package com.spendwise.dto.auth;

public record MessageResponse(
        String message,
        String mockResetToken
) {
    public MessageResponse(String message) {
        this(message, null);
    }
}
