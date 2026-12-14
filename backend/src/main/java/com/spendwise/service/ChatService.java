package com.spendwise.service;

import com.spendwise.entity.GroupMessage;
import com.spendwise.entity.SplitGroup;
import com.spendwise.entity.User;
import com.spendwise.exception.BadRequestException;
import com.spendwise.exception.ResourceNotFoundException;
import com.spendwise.repository.GroupMessageRepository;
import com.spendwise.repository.SplitGroupMemberRepository;
import com.spendwise.repository.SplitGroupRepository;
import com.spendwise.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;

/**
 * Chat for trip / split groups. Every message carries a client generated id, so a phone that was offline can
 * safely retry sending and the server stores each message only once.
 */
@Service
@RequiredArgsConstructor
public class ChatService {

    private static final int MAX_LENGTH = 2000;

    private final SplitGroupRepository groupRepository;
    private final SplitGroupMemberRepository memberRepository;
    private final GroupMessageRepository messageRepository;
    private final UserRepository userRepository;

    public record ConversationDto(Long groupId, String name, int memberCount, Long lastMessageId, String lastMessage,
                                  String lastSender, LocalDateTime lastAt) {}
    public record MessageDto(Long id, Long senderId, String senderName, String content, String clientId,
                             LocalDateTime createdAt, boolean mine) {}
    public record SendMessageRequest(String content, String clientId) {}

    @Transactional(readOnly = true)
    public List<ConversationDto> conversations(Long userId) {
        List<ConversationDto> list = new ArrayList<>();
        for (SplitGroup g : groupRepository.findAccessibleByUser(userId)) {
            int members = memberRepository.findByGroupIdOrderByIdAsc(g.getId()).size();
            Optional<GroupMessage> last = messageRepository.findFirstByGroupIdOrderByIdDesc(g.getId());
            list.add(new ConversationDto(g.getId(), g.getName(), members,
                    last.map(GroupMessage::getId).orElse(null),
                    last.map(GroupMessage::getContent).orElse(null),
                    last.map(m -> m.getSender().getFullName()).orElse(null),
                    last.map(GroupMessage::getCreatedAt).orElse(g.getCreatedAt())));
        }
        list.sort(Comparator.comparing(ConversationDto::lastAt, Comparator.nullsLast(Comparator.naturalOrder())).reversed());
        return list;
    }

    @Transactional(readOnly = true)
    public List<MessageDto> messages(Long userId, Long groupId, Long afterId) {
        requireAccess(userId, groupId);
        List<GroupMessage> rows;
        if (afterId == null) {
            rows = new ArrayList<>(messageRepository.findTop100ByGroupIdOrderByIdDesc(groupId));
            Collections.reverse(rows);
        } else {
            rows = messageRepository.findByGroupIdAndIdGreaterThanOrderByIdAsc(groupId, afterId, PageRequest.of(0, 200));
        }
        return rows.stream().map(m -> toDto(m, userId)).toList();
    }

    @Transactional
    public MessageDto send(Long userId, Long groupId, SendMessageRequest req) {
        SplitGroup group = requireAccess(userId, groupId);
        String content = req.content() == null ? "" : req.content().trim();
        if (content.isEmpty()) throw new BadRequestException("Message cannot be empty");
        if (content.length() > MAX_LENGTH) throw new BadRequestException("Message is too long (max " + MAX_LENGTH + " characters)");

        String clientId = req.clientId() == null || req.clientId().isBlank() ? null : req.clientId().trim();
        if (clientId != null) {
            Optional<GroupMessage> duplicate = messageRepository.findBySenderIdAndClientId(userId, clientId);
            if (duplicate.isPresent()) return toDto(duplicate.get(), userId);
        }
        User sender = userRepository.findById(userId).orElseThrow(() -> new ResourceNotFoundException("User not found"));
        GroupMessage saved = messageRepository.save(GroupMessage.builder()
                .group(group).sender(sender).content(content).clientId(clientId).build());
        return toDto(saved, userId);
    }

    private MessageDto toDto(GroupMessage m, Long userId) {
        return new MessageDto(m.getId(), m.getSender().getId(), m.getSender().getFullName(), m.getContent(),
                m.getClientId(), m.getCreatedAt(), m.getSender().getId().equals(userId));
    }

    private SplitGroup requireAccess(Long userId, Long groupId) {
        SplitGroup g = groupRepository.findById(groupId).orElseThrow(() -> new ResourceNotFoundException("Group not found"));
        boolean owner = g.getCreatedBy().getId().equals(userId);
        if (!owner && !memberRepository.existsByGroupIdAndUserId(groupId, userId)) {
            throw new BadRequestException("Access denied to this group");
        }
        return g;
    }
}
