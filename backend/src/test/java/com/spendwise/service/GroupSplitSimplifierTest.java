package com.spendwise.service;

import com.spendwise.entity.SplitGroupMember;
import com.spendwise.service.GroupSplitService.SimplifiedDebtDto;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class GroupSplitSimplifierTest {

    @Test
    void simplifiesThreeWayDebtsWithUpiLinks() {
        SplitGroupMember alice = SplitGroupMember.builder().id(1L).memberName("Alice").upiId("alice@upi").build();
        SplitGroupMember bob = SplitGroupMember.builder().id(2L).memberName("Bob").upiId("bob@upi").build();
        SplitGroupMember charlie = SplitGroupMember.builder().id(3L).memberName("Charlie").upiId("charlie@upi").build();

        Map<Long, SplitGroupMember> members = Map.of(1L, alice, 2L, bob, 3L, charlie);
        Map<Long, BigDecimal> net = new LinkedHashMap<>();
        net.put(1L, new BigDecimal("600.00"));
        net.put(2L, new BigDecimal("-400.00"));
        net.put(3L, new BigDecimal("-200.00"));

        List<SimplifiedDebtDto> debts = GroupSplitService.simplifyDebts(net, members, "Hostel");

        assertThat(debts).hasSize(2);
        assertThat(debts.get(0).fromName()).isEqualTo("Bob");
        assertThat(debts.get(0).toName()).isEqualTo("Alice");
        assertThat(debts.get(0).amount()).isEqualByComparingTo("400.00");
        assertThat(debts.get(0).upiDeepLink()).startsWith("upi://pay?pa=alice%40upi");
        assertThat(debts.get(1).fromName()).isEqualTo("Charlie");
        assertThat(debts.get(1).amount()).isEqualByComparingTo("200.00");
    }
}
