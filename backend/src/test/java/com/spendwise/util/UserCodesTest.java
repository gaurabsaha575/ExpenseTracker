package com.spendwise.util;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class UserCodesTest {

    @Test
    void normalizeAddsPrefixAndUppercases() {
        assertThat(UserCodes.normalize("  7k3m9q ")).isEqualTo("SWID-7K3M9Q");
        assertThat(UserCodes.normalize("swid-7k3m9q")).isEqualTo("SWID-7K3M9Q");
        assertThat(UserCodes.normalize("SWID-7K3M9Q")).isEqualTo("SWID-7K3M9Q");
    }

    @Test
    void normalizeHandlesEmptyInput() {
        assertThat(UserCodes.normalize(null)).isEmpty();
        assertThat(UserCodes.normalize("   ")).isEmpty();
    }
}
