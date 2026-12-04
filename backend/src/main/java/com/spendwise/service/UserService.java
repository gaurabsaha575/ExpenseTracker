package com.spendwise.service;

import com.spendwise.dto.user.ChangePasswordRequest;
import com.spendwise.dto.user.OnboardingRequest;
import com.spendwise.dto.user.UpdateProfileRequest;
import com.spendwise.dto.user.UserResponse;

public interface UserService {
    UserResponse getCurrentUser(Long userId);
    UserResponse updateProfile(Long userId, UpdateProfileRequest request);
    UserResponse completeOnboarding(Long userId, OnboardingRequest request);
    void changePassword(Long userId, ChangePasswordRequest request);
}
