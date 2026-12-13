package com.spendwise.config;

import com.spendwise.entity.User;
import com.spendwise.repository.UserRepository;
import com.spendwise.util.UserCodes;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/** Gives every existing user a unique SpendWise ID the first time the app starts after the upgrade. */
@Slf4j
@Component
@Order(Ordered.LOWEST_PRECEDENCE)
@RequiredArgsConstructor
public class UserCodeBackfillRunner implements ApplicationRunner {

    private final UserRepository userRepository;

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        List<User> missing = userRepository.findByUserCodeIsNull();
        for (User user : missing) {
            user.setUserCode(UserCodes.generate(userRepository));
            userRepository.saveAndFlush(user);
        }
        if (!missing.isEmpty()) {
            log.info("Assigned SpendWise IDs to {} existing users", missing.size());
        }
    }
}
