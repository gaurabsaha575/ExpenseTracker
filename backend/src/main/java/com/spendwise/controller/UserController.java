package com.spendwise.controller;

import com.spendwise.dto.auth.MessageResponse;
import com.spendwise.dto.user.ChangePasswordRequest;
import com.spendwise.dto.user.OnboardingRequest;
import com.spendwise.dto.user.UpdateProfileRequest;
import com.spendwise.dto.user.UserResponse;
import com.spendwise.service.UserService;
import com.spendwise.util.SecurityUtils;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/users/me")
@RequiredArgsConstructor
@Tag(name = "Profile & Settings", description = "User profile, onboarding, currency, theme, and password settings")
public class UserController {

    private final UserService userService;

    @GetMapping
    @Operation(summary = "Get current authenticated user profile")
    public ResponseEntity<UserResponse> getProfile() {
        return ResponseEntity.ok(userService.getCurrentUser(SecurityUtils.getCurrentUserId()));
    }

    @PutMapping
    @Operation(summary = "Update user profile and preferences")
    public ResponseEntity<UserResponse> updateProfile(@Valid @RequestBody UpdateProfileRequest request) {
        return ResponseEntity.ok(userService.updateProfile(SecurityUtils.getCurrentUserId(), request));
    }

    @PostMapping("/onboarding")
    @Operation(summary = "Complete first-login onboarding setup")
    public ResponseEntity<UserResponse> completeOnboarding(@Valid @RequestBody OnboardingRequest request) {
        return ResponseEntity.ok(userService.completeOnboarding(SecurityUtils.getCurrentUserId(), request));
    }

    @PutMapping("/password")
    @Operation(summary = "Change current user password")
    public ResponseEntity<MessageResponse> changePassword(@Valid @RequestBody ChangePasswordRequest request) {
        userService.changePassword(SecurityUtils.getCurrentUserId(), request);
        return ResponseEntity.ok(new MessageResponse("Password updated successfully"));
    }
}
