package com.spendwise.service;

import com.spendwise.entity.*;
import com.spendwise.exception.BadRequestException;
import com.spendwise.exception.ResourceNotFoundException;
import com.spendwise.repository.*;
import com.spendwise.util.UserCodes;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;

/**
 * Shared expense groups. Friends are linked through their unique SpendWise ID, every member can see the
 * group, add expenses (anyone can pay) and settle up. Balances and the minimum set of transfers are
 * recalculated from scratch on every read, so the numbers always add up.
 */
@Service
@RequiredArgsConstructor
public class GroupSplitService {

    private static final BigDecimal TOLERANCE = new BigDecimal("0.01");

    private final SplitGroupRepository groupRepository;
    private final SplitGroupMemberRepository memberRepository;
    private final GroupExpenseRepository groupExpenseRepository;
    private final GroupExpenseSplitRepository splitRepository;
    private final GroupSettlementRepository settlementRepository;
    private final UserRepository userRepository;
    private final AppNotificationRepository notificationRepository;

    /** Either a SpendWise ID (userCode) for a registered friend, or a plain name for a guest without an account. */
    public record MemberInput(String name, String upiId, String userCode) {}
    public record CreateGroupRequest(String name, String description, List<MemberInput> members) {}
    public record SplitShareInput(Long memberId, BigDecimal value) {}
    public record AddGroupExpenseRequest(Long paidByMemberId, String title, BigDecimal amount, String splitType,
                                         LocalDate expenseDate, List<SplitShareInput> shares, List<Long> participantIds) {}
    public record SettleDebtRequest(Long fromMemberId, Long toMemberId, BigDecimal amount) {}

    public record UserLookupDto(String fullName, String userCode) {}
    public record GroupSummary(Long id, String name, String description, int memberCount, BigDecimal totalSpent, boolean owner) {}
    public record MemberDto(Long id, String name, String upiId, BigDecimal netBalance, String userCode, boolean linked, boolean you) {}
    public record SimplifiedDebtDto(Long fromMemberId, String fromName, Long toMemberId, String toName, String toUpiId, BigDecimal amount, String upiDeepLink) {}
    public record ActivityItemDto(String type, String description, BigDecimal amount, LocalDateTime timestamp, BigDecimal yourShare, boolean paidByYou) {}
    public record GroupDetailDto(Long id, String name, String description, List<MemberDto> members,
                                 List<SimplifiedDebtDto> simplifiedDebts, List<ActivityItemDto> activityFeed,
                                 Long currentMemberId, boolean owner, String ownerName,
                                 BigDecimal youOwe, BigDecimal youAreOwed) {}

    // ------------------------------------------------------------------ groups

    @Transactional(readOnly = true)
    public UserLookupDto lookupUser(String code) {
        String normalized = UserCodes.normalize(code);
        User u = userRepository.findByUserCodeIgnoreCase(normalized)
                .orElseThrow(() -> new ResourceNotFoundException("No SpendWise user found with ID " + normalized));
        return new UserLookupDto(u.getFullName(), u.getUserCode());
    }

    @Transactional
    public GroupSummary createGroup(Long userId, CreateGroupRequest req) {
        if (req.name() == null || req.name().isBlank()) throw new BadRequestException("Group name is required");
        User creator = userRepository.findById(userId).orElseThrow(() -> new ResourceNotFoundException("User not found"));

        SplitGroup group = groupRepository.save(SplitGroup.builder()
                .name(req.name().trim())
                .description(req.description())
                .createdBy(creator)
                .build());

        memberRepository.save(SplitGroupMember.builder()
                .group(group)
                .user(creator)
                .memberName(creator.getFullName())
                .upiId(creator.getUpiId())
                .build());

        if (req.members() != null) {
            for (MemberInput m : req.members()) {
                saveMember(group, creator, m);
            }
        }
        return new GroupSummary(group.getId(), group.getName(), group.getDescription(),
                memberRepository.findByGroupIdOrderByIdAsc(group.getId()).size(), BigDecimal.ZERO, true);
    }

    @Transactional(readOnly = true)
    public List<GroupSummary> listGroups(Long userId) {
        return groupRepository.findAccessibleByUser(userId).stream()
                .map(g -> {
                    int count = memberRepository.findByGroupIdOrderByIdAsc(g.getId()).size();
                    BigDecimal total = groupExpenseRepository.findByGroupIdOrderByExpenseDateDescIdDesc(g.getId())
                            .stream().map(GroupExpense::getAmount).reduce(BigDecimal.ZERO, BigDecimal::add);
                    return new GroupSummary(g.getId(), g.getName(), g.getDescription(), count, total,
                            g.getCreatedBy().getId().equals(userId));
                })
                .toList();
    }

    /** Only the group owner adds people; each person added by SpendWise ID is notified. */
    @Transactional
    public MemberDto addMember(Long userId, Long groupId, MemberInput input) {
        SplitGroup group = getOwnedGroup(userId, groupId);
        User actor = userRepository.findById(userId).orElseThrow(() -> new ResourceNotFoundException("User not found"));
        SplitGroupMember saved = saveMember(group, actor, input);
        if (saved == null) throw new BadRequestException("Enter a SpendWise ID or a name");
        return toMemberDto(saved, BigDecimal.ZERO, userId);
    }

    private SplitGroupMember saveMember(SplitGroup group, User actor, MemberInput input) {
        if (input == null) return null;
        boolean hasCode = input.userCode() != null && !input.userCode().isBlank();

        if (hasCode) {
            String code = UserCodes.normalize(input.userCode());
            User friend = userRepository.findByUserCodeIgnoreCase(code)
                    .orElseThrow(() -> new ResourceNotFoundException("No SpendWise user found with ID " + code));
            if (memberRepository.existsByGroupIdAndUserId(group.getId(), friend.getId())) {
                throw new BadRequestException(friend.getFullName() + " is already in this group");
            }
            String upi = input.upiId() != null && !input.upiId().isBlank() ? input.upiId().trim() : friend.getUpiId();
            SplitGroupMember saved = memberRepository.save(SplitGroupMember.builder()
                    .group(group).user(friend).memberName(friend.getFullName()).upiId(upi).build());
            if (!friend.getId().equals(actor.getId())) {
                notify(friend, "Added to a group",
                        actor.getFullName() + " added you to \"" + group.getName() + "\". Open Group Splits to see shared expenses.");
            }
            return saved;
        }

        if (input.name() == null || input.name().isBlank()) return null;
        return memberRepository.save(SplitGroupMember.builder()
                .group(group)
                .memberName(input.name().trim())
                .upiId(input.upiId() != null && !input.upiId().isBlank() ? input.upiId().trim() : null)
                .build());
    }

    // ---------------------------------------------------------------- expenses

    @Transactional
    public void addExpense(Long userId, Long groupId, AddGroupExpenseRequest req) {
        SplitGroup group = getAccessibleGroup(userId, groupId);
        List<SplitGroupMember> members = memberRepository.findByGroupIdOrderByIdAsc(groupId);
        if (members.isEmpty()) throw new BadRequestException("Group has no members");

        if (req.title() == null || req.title().isBlank()) throw new BadRequestException("Title is required");
        if (req.amount() == null || req.amount().compareTo(BigDecimal.ZERO) <= 0) {
            throw new BadRequestException("Amount must be positive");
        }
        BigDecimal total = req.amount().setScale(2, RoundingMode.HALF_UP);

        SplitGroupMember payer = members.stream()
                .filter(m -> m.getId().equals(req.paidByMemberId()))
                .findFirst()
                .orElseThrow(() -> new BadRequestException("Invalid payer member"));

        String splitType = req.splitType() == null ? "EQUAL" : req.splitType().toUpperCase(Locale.ROOT);
        Map<Long, BigDecimal> shares = computeShares(splitType, total, members, req.shares(), req.participantIds());

        GroupExpense expense = groupExpenseRepository.save(GroupExpense.builder()
                .group(group)
                .paidByMember(payer)
                .title(req.title().trim())
                .amount(total)
                .splitType(splitType)
                .expenseDate(req.expenseDate() != null ? req.expenseDate() : LocalDate.now())
                .build());

        Map<Long, SplitGroupMember> byId = new HashMap<>();
        members.forEach(m -> byId.put(m.getId(), m));
        for (Map.Entry<Long, BigDecimal> entry : shares.entrySet()) {
            splitRepository.save(GroupExpenseSplit.builder()
                    .groupExpense(expense)
                    .member(byId.get(entry.getKey()))
                    .amountOwed(entry.getValue())
                    .build());
        }

        notifyExpense(userId, group, expense, payer, shares, byId);
    }

    private void notifyExpense(Long actorId, SplitGroup group, GroupExpense expense, SplitGroupMember payer,
                               Map<Long, BigDecimal> shares, Map<Long, SplitGroupMember> byId) {
        String actorName = byId.values().stream()
                .filter(m -> m.getUser() != null && m.getUser().getId().equals(actorId))
                .map(SplitGroupMember::getMemberName).findFirst().orElse("A member");
        Set<Long> notified = new HashSet<>();
        notified.add(actorId);

        for (Map.Entry<Long, BigDecimal> e : shares.entrySet()) {
            SplitGroupMember m = byId.get(e.getKey());
            if (m.getUser() == null || !notified.add(m.getUser().getId())) continue;
            String msg = m.getId().equals(payer.getId())
                    ? actorName + " added \"" + expense.getTitle() + "\" (" + money(expense.getAmount()) + ") in \"" + group.getName()
                      + "\". You paid it; your own share is " + money(e.getValue()) + "."
                    : actorName + " added \"" + expense.getTitle() + "\" in \"" + group.getName() + "\". Your share is "
                      + money(e.getValue()) + " to be paid to " + payer.getMemberName() + ".";
            notify(m.getUser(), "New group expense", msg);
        }
        if (payer.getUser() != null && notified.add(payer.getUser().getId())) {
            notify(payer.getUser(), "You paid for a group expense",
                    actorName + " recorded that you paid " + money(expense.getAmount()) + " for \"" + expense.getTitle()
                            + "\" in \"" + group.getName() + "\".");
        }
    }

    /**
     * Shares always add up to exactly the total: rounding differences go to the largest share, and
     * percentage / exact inputs that do not add up are rejected with a clear message.
     */
    private Map<Long, BigDecimal> computeShares(String type, BigDecimal total, List<SplitGroupMember> members,
                                                List<SplitShareInput> inputs, List<Long> participantIds) {
        Set<Long> memberIds = new LinkedHashSet<>();
        members.forEach(m -> memberIds.add(m.getId()));
        Map<Long, BigDecimal> shares = new LinkedHashMap<>();

        switch (type) {
            case "EQUAL" -> {
                List<Long> targets = (participantIds == null || participantIds.isEmpty())
                        ? new ArrayList<>(memberIds)
                        : participantIds.stream().distinct().toList();
                if (!memberIds.containsAll(targets)) throw new BadRequestException("Some selected people are not in this group");
                BigDecimal each = total.divide(BigDecimal.valueOf(targets.size()), 2, RoundingMode.DOWN);
                targets.forEach(id -> shares.put(id, each));
            }
            case "PERCENTAGE", "EXACT", "SHARES" -> {
                if (inputs == null || inputs.isEmpty()) throw new BadRequestException("Enter a value for each person");
                BigDecimal sum = BigDecimal.ZERO;
                for (SplitShareInput in : inputs) {
                    if (in.memberId() == null || !memberIds.contains(in.memberId())) throw new BadRequestException("Invalid group member in split");
                    if (in.value() == null || in.value().signum() < 0) throw new BadRequestException("Split values cannot be negative");
                    if (in.value().signum() > 0) sum = sum.add(in.value());
                }
                if ("PERCENTAGE".equals(type) && sum.subtract(BigDecimal.valueOf(100)).abs().compareTo(TOLERANCE) > 0) {
                    throw new BadRequestException("Percentages must add up to 100 (currently " + sum.stripTrailingZeros().toPlainString() + ")");
                }
                if ("EXACT".equals(type) && sum.subtract(total).abs().compareTo(TOLERANCE) > 0) {
                    throw new BadRequestException("Amounts must add up to " + money(total) + " (currently " + money(sum) + ")");
                }
                if ("SHARES".equals(type) && sum.signum() <= 0) throw new BadRequestException("Enter at least one share");

                for (SplitShareInput in : inputs) {
                    if (in.value().signum() == 0) continue;
                    BigDecimal amt = switch (type) {
                        case "PERCENTAGE" -> total.multiply(in.value()).divide(BigDecimal.valueOf(100), 2, RoundingMode.DOWN);
                        case "SHARES" -> total.multiply(in.value()).divide(sum, 2, RoundingMode.DOWN);
                        default -> in.value().setScale(2, RoundingMode.DOWN);
                    };
                    shares.merge(in.memberId(), amt, BigDecimal::add);
                }
            }
            default -> throw new BadRequestException("Unsupported split type: " + type);
        }

        // Rounding fix: give the leftover cents to the largest share so the total is exact.
        BigDecimal assigned = shares.values().stream().reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal diff = total.subtract(assigned);
        if (diff.signum() != 0 && !shares.isEmpty()) {
            Long largest = Collections.max(shares.entrySet(), Map.Entry.comparingByValue()).getKey();
            shares.merge(largest, diff, BigDecimal::add);
        }
        shares.values().removeIf(v -> v.signum() <= 0);
        return shares;
    }

    // -------------------------------------------------------------- settlement

    @Transactional
    public void settle(Long userId, Long groupId, SettleDebtRequest req) {
        SplitGroup group = getAccessibleGroup(userId, groupId);
        List<SplitGroupMember> members = memberRepository.findByGroupIdOrderByIdAsc(groupId);
        SplitGroupMember from = members.stream().filter(m -> m.getId().equals(req.fromMemberId())).findFirst()
                .orElseThrow(() -> new BadRequestException("Invalid from member"));
        SplitGroupMember to = members.stream().filter(m -> m.getId().equals(req.toMemberId())).findFirst()
                .orElseThrow(() -> new BadRequestException("Invalid to member"));
        if (from.getId().equals(to.getId())) throw new BadRequestException("Cannot settle with yourself");
        if (req.amount() == null || req.amount().signum() <= 0) throw new BadRequestException("Amount must be positive");

        boolean isOwner = group.getCreatedBy().getId().equals(userId);
        boolean involved = (from.getUser() != null && from.getUser().getId().equals(userId))
                || (to.getUser() != null && to.getUser().getId().equals(userId));
        if (!isOwner && !involved) throw new BadRequestException("Only the people involved can record this payment");

        settlementRepository.save(GroupSettlement.builder()
                .group(group).fromMember(from).toMember(to).amount(req.amount().setScale(2, RoundingMode.HALF_UP)).build());

        for (SplitGroupMember other : List.of(from, to)) {
            if (other.getUser() != null && !other.getUser().getId().equals(userId)) {
                notify(other.getUser(), "Payment recorded",
                        from.getMemberName() + " paid " + money(req.amount()) + " to " + to.getMemberName() + " in \"" + group.getName() + "\".");
            }
        }
    }

    // ------------------------------------------------------------------ detail

    @Transactional(readOnly = true)
    public GroupDetailDto getGroupDetail(Long userId, Long groupId) {
        SplitGroup group = getAccessibleGroup(userId, groupId);
        List<SplitGroupMember> members = memberRepository.findByGroupIdOrderByIdAsc(groupId);
        List<GroupExpense> expenses = groupExpenseRepository.findByGroupIdOrderByExpenseDateDescIdDesc(groupId);
        List<GroupExpenseSplit> splits = splitRepository.findByGroupExpenseGroupId(groupId);
        List<GroupSettlement> settlements = settlementRepository.findByGroupIdOrderBySettledAtDesc(groupId);

        Map<Long, BigDecimal> net = new LinkedHashMap<>();
        Map<Long, SplitGroupMember> memberMap = new LinkedHashMap<>();
        Long currentMemberId = null;
        for (SplitGroupMember m : members) {
            net.put(m.getId(), BigDecimal.ZERO);
            memberMap.put(m.getId(), m);
            if (m.getUser() != null && m.getUser().getId().equals(userId)) currentMemberId = m.getId();
        }

        for (GroupExpense e : expenses) net.merge(e.getPaidByMember().getId(), e.getAmount(), BigDecimal::add);
        for (GroupExpenseSplit s : splits) net.merge(s.getMember().getId(), s.getAmountOwed().negate(), BigDecimal::add);
        for (GroupSettlement st : settlements) {
            net.merge(st.getFromMember().getId(), st.getAmount(), BigDecimal::add);
            net.merge(st.getToMember().getId(), st.getAmount().negate(), BigDecimal::add);
        }

        List<MemberDto> memberDtos = members.stream()
                .map(m -> toMemberDto(m, net.get(m.getId()), userId))
                .toList();
        List<SimplifiedDebtDto> debts = simplifyDebts(net, memberMap, group.getName());

        BigDecimal youOwe = BigDecimal.ZERO, youAreOwed = BigDecimal.ZERO;
        for (SimplifiedDebtDto d : debts) {
            if (d.fromMemberId().equals(currentMemberId)) youOwe = youOwe.add(d.amount());
            if (d.toMemberId().equals(currentMemberId)) youAreOwed = youAreOwed.add(d.amount());
        }

        Map<Long, BigDecimal> myShareByExpense = new HashMap<>();
        for (GroupExpenseSplit s : splits) {
            if (s.getMember().getId().equals(currentMemberId)) {
                myShareByExpense.merge(s.getGroupExpense().getId(), s.getAmountOwed(), BigDecimal::add);
            }
        }

        List<ActivityItemDto> feed = new ArrayList<>();
        for (GroupExpense e : expenses) {
            boolean paidByYou = e.getPaidByMember().getId().equals(currentMemberId);
            feed.add(new ActivityItemDto("EXPENSE",
                    (paidByYou ? "You" : e.getPaidByMember().getMemberName()) + " paid for " + e.getTitle() + " (" + e.getSplitType() + ")",
                    e.getAmount(), e.getCreatedAt(), myShareByExpense.getOrDefault(e.getId(), BigDecimal.ZERO), paidByYou));
        }
        for (GroupSettlement st : settlements) {
            feed.add(new ActivityItemDto("SETTLEMENT",
                    st.getFromMember().getMemberName() + " paid " + st.getToMember().getMemberName(),
                    st.getAmount(), st.getSettledAt(), null, false));
        }
        feed.sort(Comparator.comparing(ActivityItemDto::timestamp).reversed());

        return new GroupDetailDto(group.getId(), group.getName(), group.getDescription(), memberDtos, debts, feed,
                currentMemberId, group.getCreatedBy().getId().equals(userId), group.getCreatedBy().getFullName(),
                youOwe, youAreOwed);
    }

    private MemberDto toMemberDto(SplitGroupMember m, BigDecimal net, Long currentUserId) {
        User u = m.getUser();
        return new MemberDto(m.getId(), m.getMemberName(), m.getUpiId(), net,
                u != null ? u.getUserCode() : null, u != null, u != null && u.getId().equals(currentUserId));
    }

    /** Minimum number of transfers that settles every balance. */
    public static List<SimplifiedDebtDto> simplifyDebts(Map<Long, BigDecimal> netBalances, Map<Long, SplitGroupMember> memberMap, String groupName) {
        List<Map.Entry<Long, BigDecimal>> debtors = new ArrayList<>();
        List<Map.Entry<Long, BigDecimal>> creditors = new ArrayList<>();

        for (Map.Entry<Long, BigDecimal> e : netBalances.entrySet()) {
            BigDecimal val = e.getValue().setScale(2, RoundingMode.HALF_UP);
            if (val.compareTo(BigDecimal.valueOf(-0.01)) < 0) {
                debtors.add(new AbstractMap.SimpleEntry<>(e.getKey(), val.negate()));
            } else if (val.compareTo(BigDecimal.valueOf(0.01)) > 0) {
                creditors.add(new AbstractMap.SimpleEntry<>(e.getKey(), val));
            }
        }

        debtors.sort((a, b) -> b.getValue().compareTo(a.getValue()));
        creditors.sort((a, b) -> b.getValue().compareTo(a.getValue()));

        List<SimplifiedDebtDto> result = new ArrayList<>();
        int i = 0, j = 0;
        while (i < debtors.size() && j < creditors.size()) {
            var d = debtors.get(i);
            var c = creditors.get(j);
            BigDecimal pay = d.getValue().min(c.getValue()).setScale(2, RoundingMode.HALF_UP);

            if (pay.compareTo(BigDecimal.ZERO) > 0) {
                SplitGroupMember fromM = memberMap.get(d.getKey());
                SplitGroupMember toM = memberMap.get(c.getKey());
                String toName = toM != null ? toM.getMemberName() : "Member";
                String toUpi = null;
                if (toM != null && toM.getUpiId() != null && !toM.getUpiId().isBlank()) {
                    toUpi = toM.getUpiId();
                } else if (toM != null && toM.getUser() != null && toM.getUser().getUpiId() != null
                        && !toM.getUser().getUpiId().isBlank()) {
                    toUpi = toM.getUser().getUpiId();
                }
                String link = toUpi == null ? null : "upi://pay?pa=" + urlEncode(toUpi)
                        + "&pn=" + urlEncode(toName)
                        + "&am=" + pay.toPlainString()
                        + "&cu=INR&tn=" + urlEncode("SpendWise " + groupName);

                result.add(new SimplifiedDebtDto(
                        d.getKey(),
                        fromM != null ? fromM.getMemberName() : "Member",
                        c.getKey(),
                        toName,
                        toUpi,
                        pay,
                        link
                ));
            }

            d.setValue(d.getValue().subtract(pay));
            c.setValue(c.getValue().subtract(pay));
            if (d.getValue().compareTo(BigDecimal.valueOf(0.01)) <= 0) i++;
            if (c.getValue().compareTo(BigDecimal.valueOf(0.01)) <= 0) j++;
        }
        return result;
    }

    // ----------------------------------------------------------------- helpers

    private SplitGroup getAccessibleGroup(Long userId, Long groupId) {
        SplitGroup g = groupRepository.findById(groupId).orElseThrow(() -> new ResourceNotFoundException("Group not found"));
        boolean owner = g.getCreatedBy().getId().equals(userId);
        if (!owner && !memberRepository.existsByGroupIdAndUserId(groupId, userId)) {
            throw new BadRequestException("Access denied to this group");
        }
        return g;
    }

    private SplitGroup getOwnedGroup(Long userId, Long groupId) {
        SplitGroup g = groupRepository.findById(groupId).orElseThrow(() -> new ResourceNotFoundException("Group not found"));
        if (!g.getCreatedBy().getId().equals(userId)) {
            throw new BadRequestException("Only the group owner can add people");
        }
        return g;
    }

    private void notify(User user, String title, String message) {
        notificationRepository.save(AppNotification.builder()
                .user(user)
                .title(title)
                .message(message.length() > 400 ? message.substring(0, 400) : message)
                .build());
    }

    private static String money(BigDecimal v) {
        return "\u20B9" + v.setScale(2, RoundingMode.HALF_UP).toPlainString();
    }

    private static String urlEncode(String val) {
        return URLEncoder.encode(val, StandardCharsets.UTF_8);
    }
}
