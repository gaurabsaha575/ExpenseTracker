package com.spendwise.service;

import com.spendwise.entity.AppNotification;
import com.spendwise.entity.Friendship;
import com.spendwise.entity.User;
import com.spendwise.exception.BadRequestException;
import com.spendwise.exception.ResourceNotFoundException;
import com.spendwise.repository.AppNotificationRepository;
import com.spendwise.repository.FriendshipRepository;
import com.spendwise.repository.UserRepository;
import com.spendwise.util.UserCodes;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

/** Friend requests between SpendWise users, identified by their unique SpendWise ID. */
@Service
@RequiredArgsConstructor
public class FriendService {

    private final FriendshipRepository friendshipRepository;
    private final UserRepository userRepository;
    private final AppNotificationRepository notificationRepository;

    public record FriendDto(Long friendshipId, Long userId, String fullName, String userCode, LocalDateTime since) {}
    public record RequestDto(Long id, Long userId, String fullName, String userCode, LocalDateTime createdAt) {}
    public record OverviewDto(List<FriendDto> friends, List<RequestDto> incoming, List<RequestDto> outgoing) {}
    /** relation is one of SELF, FRIENDS, REQUEST_SENT, REQUEST_RECEIVED, NONE. */
    public record PreviewDto(String fullName, String userCode, String relation, Long requestId) {}

    @Transactional(readOnly = true)
    public OverviewDto overview(Long userId) {
        List<FriendDto> friends = friendshipRepository.findAcceptedFor(userId).stream()
                .map(f -> {
                    User other = f.getRequester().getId().equals(userId) ? f.getAddressee() : f.getRequester();
                    return new FriendDto(f.getId(), other.getId(), other.getFullName(), other.getUserCode(),
                            f.getRespondedAt() != null ? f.getRespondedAt() : f.getCreatedAt());
                })
                .toList();
        List<RequestDto> incoming = friendshipRepository
                .findByAddresseeIdAndStatusOrderByCreatedAtDesc(userId, Friendship.PENDING).stream()
                .map(f -> new RequestDto(f.getId(), f.getRequester().getId(), f.getRequester().getFullName(),
                        f.getRequester().getUserCode(), f.getCreatedAt()))
                .toList();
        List<RequestDto> outgoing = friendshipRepository
                .findByRequesterIdAndStatusOrderByCreatedAtDesc(userId, Friendship.PENDING).stream()
                .map(f -> new RequestDto(f.getId(), f.getAddressee().getId(), f.getAddressee().getFullName(),
                        f.getAddressee().getUserCode(), f.getCreatedAt()))
                .toList();
        return new OverviewDto(friends, incoming, outgoing);
    }

    @Transactional(readOnly = true)
    public PreviewDto preview(Long userId, String code) {
        User target = findByCode(code);
        return toPreview(userId, target);
    }

    @Transactional
    public PreviewDto sendRequest(Long userId, String code) {
        User me = userRepository.findById(userId).orElseThrow(() -> new ResourceNotFoundException("User not found"));
        User target = findByCode(code);
        if (target.getId().equals(userId)) throw new BadRequestException("That is your own SpendWise ID");

        Optional<Friendship> existing = friendshipRepository.findBetween(userId, target.getId());
        if (existing.isPresent()) {
            Friendship f = existing.get();
            if (Friendship.ACCEPTED.equals(f.getStatus())) {
                throw new BadRequestException("You are already friends with " + target.getFullName());
            }
            if (f.getRequester().getId().equals(userId)) {
                throw new BadRequestException("Friend request already sent to " + target.getFullName());
            }
            // They already asked us: sending a request back simply accepts theirs.
            accept(f, me);
            return toPreview(userId, target);
        }

        friendshipRepository.save(Friendship.builder()
                .requester(me)
                .addressee(target)
                .status(Friendship.PENDING)
                .build());
        notify(target, "New friend request", me.getFullName() + " (" + me.getUserCode() + ") wants to connect with you on SpendWise.");
        return toPreview(userId, target);
    }

    @Transactional
    public void respond(Long userId, Long requestId, boolean accept) {
        Friendship f = friendshipRepository.findById(requestId)
                .orElseThrow(() -> new ResourceNotFoundException("Friend request not found"));
        if (!f.getAddressee().getId().equals(userId) || !Friendship.PENDING.equals(f.getStatus())) {
            throw new BadRequestException("This request cannot be answered");
        }
        if (accept) {
            accept(f, f.getAddressee());
        } else {
            friendshipRepository.delete(f);
        }
    }

    @Transactional
    public void remove(Long userId, Long friendshipId) {
        Friendship f = friendshipRepository.findById(friendshipId)
                .orElseThrow(() -> new ResourceNotFoundException("Friend not found"));
        if (!f.getRequester().getId().equals(userId) && !f.getAddressee().getId().equals(userId)) {
            throw new BadRequestException("Access denied");
        }
        friendshipRepository.delete(f);
    }

    private void accept(Friendship f, User acceptor) {
        f.setStatus(Friendship.ACCEPTED);
        f.setRespondedAt(LocalDateTime.now());
        friendshipRepository.save(f);
        notify(f.getRequester(), "Friend request accepted",
                acceptor.getFullName() + " accepted your friend request. You can now add them to group splits.");
    }

    private PreviewDto toPreview(Long userId, User target) {
        if (target.getId().equals(userId)) return new PreviewDto(target.getFullName(), target.getUserCode(), "SELF", null);
        Optional<Friendship> existing = friendshipRepository.findBetween(userId, target.getId());
        if (existing.isEmpty()) return new PreviewDto(target.getFullName(), target.getUserCode(), "NONE", null);
        Friendship f = existing.get();
        if (Friendship.ACCEPTED.equals(f.getStatus())) return new PreviewDto(target.getFullName(), target.getUserCode(), "FRIENDS", f.getId());
        boolean sentByMe = f.getRequester().getId().equals(userId);
        return new PreviewDto(target.getFullName(), target.getUserCode(), sentByMe ? "REQUEST_SENT" : "REQUEST_RECEIVED", f.getId());
    }

    private User findByCode(String code) {
        String normalized = UserCodes.normalize(code);
        return userRepository.findByUserCodeIgnoreCase(normalized)
                .orElseThrow(() -> new ResourceNotFoundException("No SpendWise user found with ID " + normalized));
    }

    private void notify(User user, String title, String message) {
        notificationRepository.save(AppNotification.builder().user(user).title(title).message(message).build());
    }
}
