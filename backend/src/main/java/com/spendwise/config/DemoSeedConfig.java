package com.spendwise.config;

import com.spendwise.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.crypto.password.PasswordEncoder;

@Slf4j
@Configuration
@RequiredArgsConstructor
public class DemoSeedConfig {

    @Bean
    public CommandLineRunner syncDemoCredentials(UserRepository userRepository, PasswordEncoder passwordEncoder) {
        return args -> userRepository.findByEmailIgnoreCase("demo@spendwise.com").ifPresent(demoUser -> {
            if (!passwordEncoder.matches("Demo@1234", demoUser.getPasswordHash())) {
                demoUser.setPasswordHash(passwordEncoder.encode("Demo@1234"));
                userRepository.save(demoUser);
                log.info("Synchronized seeded demo account password hash");
            }
        });
    }
}
