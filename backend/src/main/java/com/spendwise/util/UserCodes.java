package com.spendwise.util;

import com.spendwise.repository.UserRepository;

import java.security.SecureRandom;
import java.util.Locale;

/** Generates and normalises the unique, shareable SpendWise ID (for example SWID-7K3M9Q). */
public final class UserCodes {

    public static final String PREFIX = "SWID-";
    private static final String ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I
    private static final SecureRandom RANDOM = new SecureRandom();

    private UserCodes() {}

    public static String generate(UserRepository repository) {
        for (int attempt = 0; attempt < 25; attempt++) {
            StringBuilder sb = new StringBuilder(PREFIX);
            for (int i = 0; i < 6; i++) {
                sb.append(ALPHABET.charAt(RANDOM.nextInt(ALPHABET.length())));
            }
            String code = sb.toString();
            if (!repository.existsByUserCode(code)) {
                return code;
            }
        }
        throw new IllegalStateException("Could not generate a unique user ID");
    }

    /** Accepts "swid-abc123", "ABC123" or " SWID-ABC123 " and returns "SWID-ABC123". */
    public static String normalize(String raw) {
        if (raw == null) return "";
        String code = raw.trim().toUpperCase(Locale.ROOT);
        if (code.isEmpty()) return "";
        return code.startsWith(PREFIX) ? code : PREFIX + code;
    }
}
