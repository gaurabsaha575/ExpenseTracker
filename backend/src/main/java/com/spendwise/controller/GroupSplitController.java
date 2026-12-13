package com.spendwise.controller;

import com.spendwise.service.GroupSplitService;
import com.spendwise.service.GroupSplitService.*;
import com.spendwise.util.SecurityUtils;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/groups")
@RequiredArgsConstructor
@Tag(name = "Group Splits", description = "Hostel/trip expense splitting, debt simplification, and UPI deep links")
public class GroupSplitController {

    private final GroupSplitService groupSplitService;

    @GetMapping
    @Operation(summary = "List user's split groups")
    public ResponseEntity<List<GroupSummary>> listGroups() {
        return ResponseEntity.ok(groupSplitService.listGroups(SecurityUtils.getCurrentUserId()));
    }

    @PostMapping
    @Operation(summary = "Create a new split group")
    public ResponseEntity<GroupSummary> createGroup(@RequestBody CreateGroupRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(groupSplitService.createGroup(SecurityUtils.getCurrentUserId(), req));
    }

    @GetMapping("/lookup")
    @Operation(summary = "Look up a SpendWise user by their unique ID before adding them to a group")
    public ResponseEntity<UserLookupDto> lookup(@RequestParam String code) {
        return ResponseEntity.ok(groupSplitService.lookupUser(code));
    }

    @GetMapping("/{groupId}")
    @Operation(summary = "Get group details, simplified debts, UPI settle links, and activity feed")
    public ResponseEntity<GroupDetailDto> getGroupDetail(@PathVariable Long groupId) {
        return ResponseEntity.ok(groupSplitService.getGroupDetail(SecurityUtils.getCurrentUserId(), groupId));
    }

    @PostMapping("/{groupId}/members")
    @Operation(summary = "Add a member to a split group")
    public ResponseEntity<MemberDto> addMember(@PathVariable Long groupId, @RequestBody MemberInput input) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(groupSplitService.addMember(SecurityUtils.getCurrentUserId(), groupId, input));
    }

    @PostMapping("/{groupId}/expenses")
    @Operation(summary = "Add a shared group expense (EQUAL, PERCENTAGE, or EXACT)")
    public ResponseEntity<Void> addExpense(@PathVariable Long groupId, @RequestBody AddGroupExpenseRequest req) {
        groupSplitService.addExpense(SecurityUtils.getCurrentUserId(), groupId, req);
        return ResponseEntity.status(HttpStatus.CREATED).build();
    }

    @PostMapping("/{groupId}/settle")
    @Operation(summary = "Record a settlement between group members")
    public ResponseEntity<Void> settle(@PathVariable Long groupId, @RequestBody SettleDebtRequest req) {
        groupSplitService.settle(SecurityUtils.getCurrentUserId(), groupId, req);
        return ResponseEntity.ok().build();
    }
}
