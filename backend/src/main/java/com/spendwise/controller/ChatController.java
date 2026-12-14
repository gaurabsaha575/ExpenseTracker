package com.spendwise.controller;

import com.spendwise.service.ChatService;
import com.spendwise.service.ChatService.*;
import com.spendwise.util.SecurityUtils;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/chat")
@RequiredArgsConstructor
@Tag(name = "Chat", description = "Trip group chat with offline-safe message sending")
public class ChatController {

    private final ChatService chatService;

    @GetMapping("/conversations")
    @Operation(summary = "Groups the user can chat in, newest activity first")
    public ResponseEntity<List<ConversationDto>> conversations() {
        return ResponseEntity.ok(chatService.conversations(SecurityUtils.getCurrentUserId()));
    }

    @GetMapping("/groups/{groupId}/messages")
    @Operation(summary = "Latest messages, or only those after a given message id")
    public ResponseEntity<List<MessageDto>> messages(@PathVariable Long groupId, @RequestParam(required = false) Long after) {
        return ResponseEntity.ok(chatService.messages(SecurityUtils.getCurrentUserId(), groupId, after));
    }

    @PostMapping("/groups/{groupId}/messages")
    @Operation(summary = "Send a message (idempotent through clientId)")
    public ResponseEntity<MessageDto> send(@PathVariable Long groupId, @RequestBody SendMessageRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED).body(chatService.send(SecurityUtils.getCurrentUserId(), groupId, req));
    }
}
