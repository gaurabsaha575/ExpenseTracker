package com.spendwise.service;

import com.spendwise.dto.assistant.AssistantBriefingResponse;
import com.spendwise.dto.assistant.AssistantCommandRequest;
import com.spendwise.dto.assistant.AssistantCommandResponse;

public interface AiAssistantService {
    AssistantBriefingResponse getBriefing(Long userId, String lang);
    AssistantCommandResponse processCommand(Long userId, AssistantCommandRequest request);
}
