package com.spendwise.service;

import com.spendwise.dto.analytics.DashboardResponse;
import com.spendwise.entity.*;
import com.spendwise.exception.BadRequestException;
import com.spendwise.exception.ResourceNotFoundException;
import com.spendwise.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.security.SecureRandom;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

@Service
@RequiredArgsConstructor
public class ParentModeService {

    private static final String CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final SecureRandom RANDOM = new SecureRandom();

    private final UserRepository userRepository;
    private final ParentStudentLinkRepository linkRepository;
    private final ExtraMoneyRequestRepository requestRepository;
    private final AppNotificationRepository notificationRepository;
    private final AnalyticsService analyticsService;
    private final IncomeRepository incomeRepository;

    public record InviteCodeResponse(String inviteCode) {}
    public record LinkStudentRequest(String inviteCode) {}
    public record ExtraMoneyCreateRequest(BigDecimal amount, String reason) {}
    public record DecisionRequest(boolean approved, String note) {}
    public record AllowanceUpdateRequest(BigDecimal monthlyAllowance) {}

    public record NotificationDto(Long id, String title, String message, boolean read, LocalDateTime createdAt) {}
    public record ExtraMoneyRequestDto(Long id, Long studentId, String studentName, String parentName, BigDecimal amount, String reason, String status, String parentNote, LocalDateTime createdAt) {}
    public record LinkedPersonDto(Long id, String fullName, String email) {}
    public record StudentSummaryDto(
            Long studentId,
            String studentName,
            String currency,
            BigDecimal monthlyAllowance,
            BigDecimal totalSpent,
            BigDecimal remainingBalance,
            List<DashboardResponse.CategoryBreakdownItem> categoryBreakdown
    ) {}
    public record ParentOverviewDto(
            String role,
            String inviteCode,
            List<LinkedPersonDto> linkedParents,
            List<StudentSummaryDto> linkedStudents,
            List<ExtraMoneyRequestDto> requests,
            List<NotificationDto> notifications
    ) {}

    @Transactional
    public InviteCodeResponse generateInviteCode(Long userId) {
        User user = userRepository.findById(userId).orElseThrow(() -> new ResourceNotFoundException("User not found"));
        if (user.getInviteCode() == null || user.getInviteCode().isBlank()) {
            StringBuilder sb = new StringBuilder("SW-");
            for (int i = 0; i < 6; i++) {
                sb.append(CODE_CHARS.charAt(RANDOM.nextInt(CODE_CHARS.length())));
            }
            user.setInviteCode(sb.toString());
            userRepository.save(user);
        }
        return new InviteCodeResponse(user.getInviteCode());
    }

    @Transactional
    public void linkStudent(Long parentUserId, String inviteCode) {
        if (inviteCode == null || inviteCode.isBlank()) throw new BadRequestException("Invite code is required");
        User parent = userRepository.findById(parentUserId).orElseThrow(() -> new ResourceNotFoundException("User not found"));
        User student = userRepository.findByInviteCode(inviteCode.trim().toUpperCase())
                .orElseThrow(() -> new BadRequestException("Invalid student invite code"));

        if (student.getId().equals(parent.getId())) {
            throw new BadRequestException("You cannot link to yourself");
        }
        if (linkRepository.findByParentUserIdAndStudentUserId(parent.getId(), student.getId()).isPresent()) {
            return;
        }
        if (parent.getRole() == Role.USER) {
            parent.setRole(Role.PARENT);
            userRepository.save(parent);
        }
        linkRepository.save(ParentStudentLink.builder().parentUser(parent).studentUser(student).build());
        notify(student, "Parent Linked", parent.getFullName() + " linked to your SpendWise account.");
        notify(parent, "Student Linked", "You are now linked with " + student.getFullName() + ".");
    }

    @Transactional(readOnly = true)
    public ParentOverviewDto getOverview(Long userId) {
        User user = userRepository.findById(userId).orElseThrow(() -> new ResourceNotFoundException("User not found"));
        List<ParentStudentLink> asStudent = linkRepository.findByStudentUserId(userId);
        List<ParentStudentLink> asParent = linkRepository.findByParentUserId(userId);

        List<LinkedPersonDto> parents = asStudent.stream()
                .map(l -> new LinkedPersonDto(l.getParentUser().getId(), l.getParentUser().getFullName(), l.getParentUser().getEmail()))
                .toList();

        LocalDate now = LocalDate.now();
        List<StudentSummaryDto> students = asParent.stream()
                .map(l -> {
                    User st = l.getStudentUser();
                    DashboardResponse dash = analyticsService.getDashboard(st.getId(), now.getMonthValue(), now.getYear());
                    return new StudentSummaryDto(
                            st.getId(),
                            st.getFullName(),
                            st.getCurrency(),
                            st.getMonthlyAllowance(),
                            dash.totalSpent(),
                            dash.remainingBalance(),
                            dash.categoryBreakdown()
                    );
                })
                .toList();

        List<ExtraMoneyRequest> reqs = asParent.isEmpty()
                ? requestRepository.findByStudentUserIdOrderByCreatedAtDesc(userId)
                : requestRepository.findByParentUserIdOrderByCreatedAtDesc(userId);

        List<ExtraMoneyRequestDto> reqDtos = reqs.stream()
                .map(r -> new ExtraMoneyRequestDto(
                        r.getId(),
                        r.getStudentUser().getId(),
                        r.getStudentUser().getFullName(),
                        r.getParentUser().getFullName(),
                        r.getAmount(),
                        r.getReason(),
                        r.getStatus(),
                        r.getParentNote(),
                        r.getCreatedAt()
                ))
                .toList();

        List<NotificationDto> notifs = notificationRepository.findByUserIdOrderByCreatedAtDesc(userId).stream()
                .limit(20)
                .map(n -> new NotificationDto(n.getId(), n.getTitle(), n.getMessage(), n.isRead(), n.getCreatedAt()))
                .toList();

        return new ParentOverviewDto(user.getRole().name(), user.getInviteCode(), parents, students, reqDtos, notifs);
    }

    @Transactional
    public void createExtraRequest(Long studentUserId, ExtraMoneyCreateRequest req) {
        if (req.amount() == null || req.amount().compareTo(BigDecimal.ZERO) <= 0) {
            throw new BadRequestException("Amount must be greater than zero");
        }
        if (req.reason() == null || req.reason().isBlank()) {
            throw new BadRequestException("Reason is required");
        }
        User student = userRepository.findById(studentUserId).orElseThrow(() -> new ResourceNotFoundException("User not found"));
        List<ParentStudentLink> links = linkRepository.findByStudentUserId(studentUserId);
        if (links.isEmpty()) {
            throw new BadRequestException("No parent is linked yet. Share your invite code with a parent first.");
        }
        User parent = links.get(0).getParentUser();
        requestRepository.save(ExtraMoneyRequest.builder()
                .studentUser(student)
                .parentUser(parent)
                .amount(req.amount())
                .reason(req.reason().trim())
                .status("PENDING")
                .build());
        notify(parent, "Extra Money Request", student.getFullName() + " requested ₹" + req.amount() + " for: " + req.reason().trim());
    }

    @Transactional
    public void decideRequest(Long parentUserId, Long requestId, DecisionRequest req) {
        ExtraMoneyRequest r = requestRepository.findById(requestId)
                .orElseThrow(() -> new ResourceNotFoundException("Request not found"));
        if (!r.getParentUser().getId().equals(parentUserId)) {
            throw new BadRequestException("Not authorized for this request");
        }
        if (!"PENDING".equals(r.getStatus())) {
            throw new BadRequestException("Request already processed");
        }
        r.setStatus(req.approved() ? "APPROVED" : "DECLINED");
        r.setParentNote(req.note());
        requestRepository.save(r);

        if (req.approved()) {
            incomeRepository.save(Income.builder()
                    .user(r.getStudentUser())
                    .source("Parent Extra Allowance")
                    .amount(r.getAmount())
                    .incomeDate(LocalDate.now())
                    .recurring(false)
                    .notes("Approved: " + r.getReason())
                    .build());
        }
        String statusText = req.approved() ? "approved" : "declined";
        notify(r.getStudentUser(), "Request " + statusText.toUpperCase(),
                r.getParentUser().getFullName() + " " + statusText + " your ₹" + r.getAmount() + " request.");
    }

    @Transactional
    public void updateStudentAllowance(Long parentUserId, Long studentId, BigDecimal allowance) {
        if (allowance == null || allowance.compareTo(BigDecimal.ZERO) < 0) {
            throw new BadRequestException("Allowance must be non-negative");
        }
        linkRepository.findByParentUserIdAndStudentUserId(parentUserId, studentId)
                .orElseThrow(() -> new BadRequestException("Student is not linked to your account"));
        User student = userRepository.findById(studentId).orElseThrow(() -> new ResourceNotFoundException("Student not found"));
        student.setMonthlyAllowance(allowance);
        userRepository.save(student);
        notify(student, "Monthly Allowance Updated", "Your parent updated your monthly allowance to ₹" + allowance + ".");
    }

    @Transactional
    public void markAllNotificationsRead(Long userId) {
        List<AppNotification> list = notificationRepository.findByUserIdOrderByCreatedAtDesc(userId);
        list.forEach(n -> n.setRead(true));
        notificationRepository.saveAll(list);
    }

    private void notify(User user, String title, String message) {
        notificationRepository.save(AppNotification.builder()
                .user(user)
                .title(title)
                .message(message)
                .build());
    }
}
