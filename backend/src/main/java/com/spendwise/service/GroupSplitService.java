package com.spendwise.service;

import com.spendwise.entity.*;
import com.spendwise.exception.BadRequestException;
import com.spendwise.exception.ResourceNotFoundException;
import com.spendwise.repository.*;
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

@Service
@RequiredArgsConstructor
public class GroupSplitService {

    private final SplitGroupRepository groupRepository;
    private final SplitGroupMemberRepository memberRepository;
    private final GroupExpenseRepository groupExpenseRepository;
    private final GroupExpenseSplitRepository splitRepository;
    private final GroupSettlementRepository settlementRepository;
    private final UserRepository userRepository;

    public record MemberInput(String name, String upiId) {}
    public record CreateGroupRequest(String name, String description, List<MemberInput> members) {}
    public record SplitShareInput(Long memberId, BigDecimal value) {}
    public record AddGroupExpenseRequest(Long paidByMemberId, String title, BigDecimal amount, String splitType, LocalDate expenseDate, List<SplitShareInput> shares) {}
    public record SettleDebtRequest(Long fromMemberId, Long toMemberId, BigDecimal amount) {}

    public record GroupSummary(Long id, String name, String description, int memberCount, BigDecimal totalSpent) {}
    public record MemberDto(Long id, String name, String upiId, BigDecimal netBalance) {}
    public record SimplifiedDebtDto(Long fromMemberId, String fromName, Long toMemberId, String toName, String toUpiId, BigDecimal amount, String upiDeepLink) {}
    public record ActivityItemDto(String type, String description, BigDecimal amount, LocalDateTime timestamp) {}
    public record GroupDetailDto(Long id, String name, String description, List<MemberDto> members, List<SimplifiedDebtDto> simplifiedDebts, List<ActivityItemDto> activityFeed) {}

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
                if (m.name() != null && !m.name().isBlank()) {
                    memberRepository.save(SplitGroupMember.builder()
                            .group(group)
                            .memberName(m.name().trim())
                            .upiId(m.upiId())
                            .build());
                }
            }
        }
        return new GroupSummary(group.getId(), group.getName(), group.getDescription(),
                memberRepository.findByGroupIdOrderByIdAsc(group.getId()).size(), BigDecimal.ZERO);
    }

    @Transactional(readOnly = true)
    public List<GroupSummary> listGroups(Long userId) {
        return groupRepository.findByCreatedByIdOrderByCreatedAtDesc(userId).stream()
                .map(g -> {
                    int count = memberRepository.findByGroupIdOrderByIdAsc(g.getId()).size();
                    BigDecimal total = groupExpenseRepository.findByGroupIdOrderByExpenseDateDescIdDesc(g.getId())
                            .stream().map(GroupExpense::getAmount).reduce(BigDecimal.ZERO, BigDecimal::add);
                    return new GroupSummary(g.getId(), g.getName(), g.getDescription(), count, total);
                })
                .toList();
    }

    @Transactional
    public MemberDto addMember(Long userId, Long groupId, MemberInput input) {
        SplitGroup group = getOwnedGroup(userId, groupId);
        if (input.name() == null || input.name().isBlank()) throw new BadRequestException("Member name is required");
        SplitGroupMember saved = memberRepository.save(SplitGroupMember.builder()
                .group(group)
                .memberName(input.name().trim())
                .upiId(input.upiId())
                .build());
        return new MemberDto(saved.getId(), saved.getMemberName(), saved.getUpiId(), BigDecimal.ZERO);
    }

    @Transactional
    public void addExpense(Long userId, Long groupId, AddGroupExpenseRequest req) {
        SplitGroup group = getOwnedGroup(userId, groupId);
        List<SplitGroupMember> members = memberRepository.findByGroupIdOrderByIdAsc(groupId);
        if (members.isEmpty()) throw new BadRequestException("Group has no members");

        SplitGroupMember payer = members.stream()
                .filter(m -> m.getId().equals(req.paidByMemberId()))
                .findFirst()
                .orElseThrow(() -> new BadRequestException("Invalid payer member"));

        if (req.amount() == null || req.amount().compareTo(BigDecimal.ZERO) <= 0) {
            throw new BadRequestException("Amount must be positive");
        }

        String splitType = req.splitType() == null ? "EQUAL" : req.splitType().toUpperCase(Locale.ROOT);
        GroupExpense expense = groupExpenseRepository.save(GroupExpense.builder()
                .group(group)
                .paidByMember(payer)
                .title(req.title().trim())
                .amount(req.amount())
                .splitType(splitType)
                .expenseDate(req.expenseDate() != null ? req.expenseDate() : LocalDate.now())
                .build());

        Map<Long, BigDecimal> shares = computeShares(splitType, req.amount(), members, req.shares());
        for (Map.Entry<Long, BigDecimal> entry : shares.entrySet()) {
            SplitGroupMember m = members.stream().filter(x -> x.getId().equals(entry.getKey())).findFirst().orElseThrow();
            splitRepository.save(GroupExpenseSplit.builder()
                    .groupExpense(expense)
                    .member(m)
                    .amountOwed(entry.getValue())
                    .build());
        }
    }

    @Transactional
    public void settle(Long userId, Long groupId, SettleDebtRequest req) {
        SplitGroup group = getOwnedGroup(userId, groupId);
        List<SplitGroupMember> members = memberRepository.findByGroupIdOrderByIdAsc(groupId);
        SplitGroupMember from = members.stream().filter(m -> m.getId().equals(req.fromMemberId())).findFirst()
                .orElseThrow(() -> new BadRequestException("Invalid from member"));
        SplitGroupMember to = members.stream().filter(m -> m.getId().equals(req.toMemberId())).findFirst()
                .orElseThrow(() -> new BadRequestException("Invalid to member"));
        settlementRepository.save(GroupSettlement.builder()
                .group(group)
                .fromMember(from)
                .toMember(to)
                .amount(req.amount())
                .build());
    }

    @Transactional(readOnly = true)
    public GroupDetailDto getGroupDetail(Long userId, Long groupId) {
        SplitGroup group = getOwnedGroup(userId, groupId);
        List<SplitGroupMember> members = memberRepository.findByGroupIdOrderByIdAsc(groupId);
        List<GroupExpense> expenses = groupExpenseRepository.findByGroupIdOrderByExpenseDateDescIdDesc(groupId);
        List<GroupExpenseSplit> splits = splitRepository.findByGroupExpenseGroupId(groupId);
        List<GroupSettlement> settlements = settlementRepository.findByGroupIdOrderBySettledAtDesc(groupId);

        Map<Long, BigDecimal> net = new LinkedHashMap<>();
        Map<Long, SplitGroupMember> memberMap = new LinkedHashMap<>();
        for (SplitGroupMember m : members) {
            net.put(m.getId(), BigDecimal.ZERO);
            memberMap.put(m.getId(), m);
        }

        for (GroupExpense e : expenses) {
            net.merge(e.getPaidByMember().getId(), e.getAmount(), BigDecimal::add);
        }
        for (GroupExpenseSplit s : splits) {
            net.merge(s.getMember().getId(), s.getAmountOwed().negate(), BigDecimal::add);
        }
        for (GroupSettlement st : settlements) {
            net.merge(st.getFromMember().getId(), st.getAmount(), BigDecimal::add);
            net.merge(st.getToMember().getId(), st.getAmount().negate(), BigDecimal::add);
        }

        List<MemberDto> memberDtos = members.stream()
                .map(m -> new MemberDto(m.getId(), m.getMemberName(), m.getUpiId(), net.get(m.getId())))
                .toList();

        List<SimplifiedDebtDto> debts = simplifyDebts(net, memberMap, group.getName());

        List<ActivityItemDto> feed = new ArrayList<>();
        for (GroupExpense e : expenses) {
            feed.add(new ActivityItemDto("EXPENSE", e.getPaidByMember().getMemberName() + " paid for " + e.getTitle() + " (" + e.getSplitType() + ")", e.getAmount(), e.getCreatedAt()));
        }
        for (GroupSettlement st : settlements) {
            feed.add(new ActivityItemDto("SETTLEMENT", st.getFromMember().getMemberName() + " settled up with " + st.getToMember().getMemberName(), st.getAmount(), st.getSettledAt()));
        }
        feed.sort(Comparator.comparing(ActivityItemDto::timestamp).reversed());

        return new GroupDetailDto(group.getId(), group.getName(), group.getDescription(), memberDtos, debts, feed);
    }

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
                String toUpi = toM != null && toM.getUpiId() != null && !toM.getUpiId().isBlank()
                        ? toM.getUpiId()
                        : "spendwise@upi";
                String link = "upi://pay?pa=" + urlEncode(toUpi)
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

    private Map<Long, BigDecimal> computeShares(String splitType, BigDecimal total, List<SplitGroupMember> members, List<SplitShareInput> inputs) {
        Map<Long, BigDecimal> map = new LinkedHashMap<>();
        if ("EQUAL".equals(splitType) || inputs == null || inputs.isEmpty()) {
            BigDecimal each = total.divide(BigDecimal.valueOf(members.size()), 2, RoundingMode.HALF_UP);
            BigDecimal running = BigDecimal.ZERO;
            for (int i = 0; i < members.size(); i++) {
                BigDecimal share = (i == members.size() - 1) ? total.subtract(running) : each;
                map.put(members.get(i).getId(), share);
                running = running.add(share);
            }
            return map;
        }
        if ("PERCENTAGE".equals(splitType)) {
            for (SplitShareInput s : inputs) {
                BigDecimal amt = total.multiply(s.value()).divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
                map.put(s.memberId(), amt);
            }
            return map;
        }
        for (SplitShareInput s : inputs) {
            map.put(s.memberId(), s.value().setScale(2, RoundingMode.HALF_UP));
        }
        return map;
    }

    private SplitGroup getOwnedGroup(Long userId, Long groupId) {
        SplitGroup g = groupRepository.findById(groupId).orElseThrow(() -> new ResourceNotFoundException("Group not found"));
        if (!g.getCreatedBy().getId().equals(userId)) {
            throw new BadRequestException("Access denied to this group");
        }
        return g;
    }

    private static String urlEncode(String val) {
        return URLEncoder.encode(val, StandardCharsets.UTF_8);
    }
}
