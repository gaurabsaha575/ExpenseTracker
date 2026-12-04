package com.spendwise.controller;

import com.spendwise.dto.assistant.AssistantBriefingResponse;
import com.spendwise.dto.assistant.AssistantCommandRequest;
import com.spendwise.dto.assistant.AssistantCommandResponse;
import com.spendwise.service.AiAssistantService;
import com.spendwise.util.SecurityUtils;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/assistant")
@RequiredArgsConstructor
@Tag(name = "AI Voice Assistant", description = "Proactive monthly analysis, budget alerts, and voice command execution")
public class AiAssistantController {

    private final AiAssistantService aiAssistantService;

    @GetMapping("/briefing")
    @Operation(summary = "Get proactive monthly spending & budget analysis in the selected language")
    public ResponseEntity<AssistantBriefingResponse> getBriefing(
            @RequestParam(defaultValue = "en") String lang
    ) {
        return ResponseEntity.ok(aiAssistantService.getBriefing(SecurityUtils.getCurrentUserId(), lang));
    }

    @PostMapping("/command")
    @Operation(summary = "Parse and execute a natural language voice/text command")
    public ResponseEntity<AssistantCommandResponse> processCommand(
            @Valid @RequestBody AssistantCommandRequest request
    ) {
        return ResponseEntity.ok(aiAssistantService.processCommand(SecurityUtils.getCurrentUserId(), request));
    }
}
