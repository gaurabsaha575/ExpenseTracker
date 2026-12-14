package com.spendwise.controller;

import com.spendwise.service.FriendService;
import com.spendwise.service.FriendService.*;
import com.spendwise.util.SecurityUtils;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/friends")
@RequiredArgsConstructor
@Tag(name = "Friends", description = "Friend requests using the unique SpendWise ID")
public class FriendController {

    public record FriendRequestInput(String code) {}

    private final FriendService friendService;

    @GetMapping
    @Operation(summary = "Friends, incoming requests and outgoing requests")
    public ResponseEntity<OverviewDto> overview() {
        return ResponseEntity.ok(friendService.overview(SecurityUtils.getCurrentUserId()));
    }

    @GetMapping("/preview")
    @Operation(summary = "Who owns this SpendWise ID, and how are we related?")
    public ResponseEntity<PreviewDto> preview(@RequestParam String code) {
        return ResponseEntity.ok(friendService.preview(SecurityUtils.getCurrentUserId(), code));
    }

    @PostMapping("/request")
    @Operation(summary = "Send a friend request by SpendWise ID")
    public ResponseEntity<PreviewDto> request(@RequestBody FriendRequestInput input) {
        return ResponseEntity.ok(friendService.sendRequest(SecurityUtils.getCurrentUserId(), input.code()));
    }

    @PostMapping("/{id}/accept")
    @Operation(summary = "Accept a friend request")
    public ResponseEntity<Void> accept(@PathVariable Long id) {
        friendService.respond(SecurityUtils.getCurrentUserId(), id, true);
        return ResponseEntity.ok().build();
    }

    @PostMapping("/{id}/decline")
    @Operation(summary = "Decline a friend request")
    public ResponseEntity<Void> decline(@PathVariable Long id) {
        friendService.respond(SecurityUtils.getCurrentUserId(), id, false);
        return ResponseEntity.ok().build();
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Remove a friend or cancel a request")
    public ResponseEntity<Void> remove(@PathVariable Long id) {
        friendService.remove(SecurityUtils.getCurrentUserId(), id);
        return ResponseEntity.noContent().build();
    }
}
