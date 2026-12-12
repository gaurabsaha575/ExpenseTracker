package com.spendwise.controller;

import com.spendwise.service.ParentModeService;
import com.spendwise.service.ParentModeService.*;
import com.spendwise.util.SecurityUtils;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/parent")
@RequiredArgsConstructor
@Tag(name = "Parent Mode", description = "Parent-student linking, read-only category dashboard, allowance control, and extra money requests")
public class ParentModeController {

    private final ParentModeService parentModeService;

    @GetMapping("/overview")
    @Operation(summary = "Get parent/student overview, read-only category summaries, requests, and notifications")
    public ResponseEntity<ParentOverviewDto> getOverview() {
        return ResponseEntity.ok(parentModeService.getOverview(SecurityUtils.getCurrentUserId()));
    }

    @PostMapping("/invite-code")
    @Operation(summary = "Generate or retrieve student invite code")
    public ResponseEntity<InviteCodeResponse> generateInviteCode() {
        return ResponseEntity.ok(parentModeService.generateInviteCode(SecurityUtils.getCurrentUserId()));
    }

    @PostMapping("/link")
    @Operation(summary = "Link a parent account to a student using invite code")
    public ResponseEntity<Void> linkStudent(@RequestBody LinkStudentRequest req) {
        parentModeService.linkStudent(SecurityUtils.getCurrentUserId(), req.inviteCode());
        return ResponseEntity.ok().build();
    }

    @PostMapping("/extra-request")
    @Operation(summary = "Student sends an extra money request to linked parent")
    public ResponseEntity<Void> createExtraRequest(@RequestBody ExtraMoneyCreateRequest req) {
        parentModeService.createExtraRequest(SecurityUtils.getCurrentUserId(), req);
        return ResponseEntity.status(HttpStatus.CREATED).build();
    }

    @PostMapping("/requests/{requestId}/decision")
    @Operation(summary = "Parent approves or declines an extra money request")
    public ResponseEntity<Void> decideRequest(@PathVariable Long requestId, @RequestBody DecisionRequest req) {
        parentModeService.decideRequest(SecurityUtils.getCurrentUserId(), requestId, req);
        return ResponseEntity.ok().build();
    }

    @PutMapping("/students/{studentId}/allowance")
    @Operation(summary = "Parent updates linked student's monthly allowance")
    public ResponseEntity<Void> updateAllowance(@PathVariable Long studentId, @RequestBody AllowanceUpdateRequest req) {
        parentModeService.updateStudentAllowance(SecurityUtils.getCurrentUserId(), studentId, req.monthlyAllowance());
        return ResponseEntity.ok().build();
    }

    @PostMapping("/notifications/read-all")
    @Operation(summary = "Mark all notifications as read")
    public ResponseEntity<Void> markAllRead() {
        parentModeService.markAllNotificationsRead(SecurityUtils.getCurrentUserId());
        return ResponseEntity.ok().build();
    }
}
