package com.spendwise.service;

import com.spendwise.entity.*;
import com.spendwise.exception.BadRequestException;
import com.spendwise.exception.ResourceNotFoundException;
import com.spendwise.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Savings accounts (bank, cash, wallet, UPI...) with deposits and spends. Every change adjusts the account
 * balance in the same transaction, so a balance can never go negative and edits or deletes are reversed exactly.
 * A spend can optionally be mirrored into the normal expenses list so dashboard totals stay consistent.
 */
@Service
@RequiredArgsConstructor
public class SavingsService {

    private static final Set<String> TYPES = Set.of("BANK", "CASH", "WALLET", "UPI", "FD", "OTHER");

    private final SavingsAccountRepository accountRepository;
    private final SavingsTransactionRepository transactionRepository;
    private final UserRepository userRepository;
    private final CategoryRepository categoryRepository;
    private final ExpenseRepository expenseRepository;

    public record AccountRequest(String name, String accountType, BigDecimal openingBalance, String notes) {}
    public record AccountDto(Long id, String name, String accountType, BigDecimal balance, String notes) {}
    public record TransactionRequest(Long accountId, String type, BigDecimal amount, String title, String place,
                                     LocalDate date, Boolean recordAsExpense, Long categoryId) {}
    public record TransactionDto(Long id, Long accountId, String accountName, String accountType, String type,
                                 BigDecimal amount, String title, String place, LocalDate date, boolean linkedExpense) {}
    public record SummaryDto(BigDecimal totalSavings, BigDecimal spentThisMonth, List<AccountDto> accounts) {}

    // ---------------------------------------------------------------- accounts

    @Transactional(readOnly = true)
    public SummaryDto summary(Long userId) {
        List<AccountDto> accounts = accountRepository.findByUserIdOrderByCreatedAtAsc(userId).stream().map(this::toDto).toList();
        BigDecimal total = accounts.stream().map(AccountDto::balance).reduce(BigDecimal.ZERO, BigDecimal::add);
        LocalDate now = LocalDate.now();
        BigDecimal spent = transactionRepository.sumWithdrawals(userId, now.withDayOfMonth(1), now.withDayOfMonth(now.lengthOfMonth()));
        return new SummaryDto(total, spent, accounts);
    }

    @Transactional
    public AccountDto createAccount(Long userId, AccountRequest req) {
        User user = userRepository.findById(userId).orElseThrow(() -> new ResourceNotFoundException("User not found"));
        String name = requireName(req.name());
        String type = normalizeType(req.accountType());
        BigDecimal opening = req.openingBalance() == null ? BigDecimal.ZERO : money(req.openingBalance());
        if (opening.signum() < 0) throw new BadRequestException("Opening balance cannot be negative");

        SavingsAccount account = accountRepository.save(SavingsAccount.builder()
                .user(user).name(name).accountType(type).balance(opening).notes(clean(req.notes(), 200)).build());
        if (opening.signum() > 0) {
            transactionRepository.save(SavingsTransaction.builder()
                    .account(account).user(user).txnType(SavingsTransaction.DEPOSIT).amount(opening)
                    .title("Opening balance").txnDate(LocalDate.now()).build());
        }
        return toDto(account);
    }

    @Transactional
    public AccountDto updateAccount(Long userId, Long accountId, AccountRequest req) {
        SavingsAccount account = ownedAccount(userId, accountId);
        account.setName(requireName(req.name()));
        account.setAccountType(normalizeType(req.accountType()));
        account.setNotes(clean(req.notes(), 200));
        return toDto(accountRepository.save(account));
    }

    @Transactional
    public void deleteAccount(Long userId, Long accountId) {
        SavingsAccount account = ownedAccount(userId, accountId);
        accountRepository.delete(account); // transactions are removed with it; mirrored expenses are kept
    }

    // ------------------------------------------------------------ transactions

    @Transactional(readOnly = true)
    public List<TransactionDto> transactions(Long userId, Long accountId, int limit) {
        PageRequest page = PageRequest.of(0, Math.min(Math.max(limit, 1), 200));
        List<SavingsTransaction> rows;
        if (accountId != null) {
            ownedAccount(userId, accountId);
            rows = transactionRepository.findByAccountIdOrderByTxnDateDescIdDesc(accountId, page);
        } else {
            rows = transactionRepository.findByUserIdOrderByTxnDateDescIdDesc(userId, page);
        }
        return rows.stream().map(this::toDto).toList();
    }

    @Transactional
    public TransactionDto addTransaction(Long userId, TransactionRequest req) {
        User user = userRepository.findById(userId).orElseThrow(() -> new ResourceNotFoundException("User not found"));
        SavingsAccount account = ownedAccount(userId, req.accountId());
        String type = normalizeTxnType(req.type());
        BigDecimal amount = requireAmount(req.amount());
        String title = requireTitle(req.title());
        LocalDate date = req.date() != null ? req.date() : LocalDate.now();

        applyToBalance(account, type, amount);
        SavingsTransaction txn = SavingsTransaction.builder()
                .account(account).user(user).txnType(type).amount(amount).title(title)
                .place(clean(req.place(), 100)).txnDate(date).build();

        if (SavingsTransaction.WITHDRAWAL.equals(type) && Boolean.TRUE.equals(req.recordAsExpense())) {
            txn.setExpenseId(createExpense(user, account, req.categoryId(), title, req.place(), amount, date));
        }
        accountRepository.save(account);
        return toDto(transactionRepository.save(txn));
    }

    @Transactional
    public TransactionDto updateTransaction(Long userId, Long txnId, TransactionRequest req) {
        SavingsTransaction txn = ownedTransaction(userId, txnId);
        User user = txn.getUser();
        BigDecimal amount = requireAmount(req.amount());
        String title = requireTitle(req.title());
        LocalDate date = req.date() != null ? req.date() : txn.getTxnDate();

        SavingsAccount oldAccount = txn.getAccount();
        SavingsAccount newAccount = req.accountId() == null || req.accountId().equals(oldAccount.getId())
                ? oldAccount : ownedAccount(userId, req.accountId());

        revertFromBalance(oldAccount, txn.getTxnType(), txn.getAmount());
        applyToBalance(newAccount, txn.getTxnType(), amount);
        accountRepository.save(oldAccount);
        if (newAccount != oldAccount) accountRepository.save(newAccount);

        txn.setAccount(newAccount);
        txn.setAmount(amount);
        txn.setTitle(title);
        txn.setPlace(clean(req.place(), 100));
        txn.setTxnDate(date);

        if (SavingsTransaction.WITHDRAWAL.equals(txn.getTxnType())) {
            boolean wantExpense = Boolean.TRUE.equals(req.recordAsExpense());
            if (txn.getExpenseId() != null && !wantExpense) {
                expenseRepository.findById(txn.getExpenseId()).ifPresent(expenseRepository::delete);
                txn.setExpenseId(null);
            } else if (txn.getExpenseId() != null) {
                expenseRepository.findById(txn.getExpenseId()).ifPresent(e -> {
                    e.setAmount(amount);
                    e.setTitle(title);
                    e.setExpenseDate(date);
                    expenseRepository.save(e);
                });
            } else if (wantExpense) {
                txn.setExpenseId(createExpense(user, newAccount, req.categoryId(), title, req.place(), amount, date));
            }
        }
        return toDto(transactionRepository.save(txn));
    }

    @Transactional
    public void deleteTransaction(Long userId, Long txnId) {
        SavingsTransaction txn = ownedTransaction(userId, txnId);
        SavingsAccount account = txn.getAccount();
        revertFromBalance(account, txn.getTxnType(), txn.getAmount());
        accountRepository.save(account);
        if (txn.getExpenseId() != null) {
            expenseRepository.findById(txn.getExpenseId()).ifPresent(expenseRepository::delete);
        }
        transactionRepository.delete(txn);
    }

    // ----------------------------------------------------------------- helpers

    private void applyToBalance(SavingsAccount account, String type, BigDecimal amount) {
        if (SavingsTransaction.WITHDRAWAL.equals(type)) {
            if (account.getBalance().compareTo(amount) < 0) {
                throw new BadRequestException("Not enough balance in " + account.getName() + " (\u20B9"
                        + account.getBalance().toPlainString() + " available)");
            }
            account.setBalance(account.getBalance().subtract(amount));
        } else {
            account.setBalance(account.getBalance().add(amount));
        }
    }

    private void revertFromBalance(SavingsAccount account, String type, BigDecimal amount) {
        if (SavingsTransaction.WITHDRAWAL.equals(type)) {
            account.setBalance(account.getBalance().add(amount));
        } else {
            if (account.getBalance().compareTo(amount) < 0) {
                throw new BadRequestException("This change would make " + account.getName() + " negative");
            }
            account.setBalance(account.getBalance().subtract(amount));
        }
    }

    private Long createExpense(User user, SavingsAccount account, Long categoryId, String title, String place,
                               BigDecimal amount, LocalDate date) {
        List<Category> accessible = categoryRepository.findAllAccessibleByUserId(user.getId());
        Category category = categoryId == null ? null
                : accessible.stream().filter(c -> c.getId().equals(categoryId)).findFirst().orElse(null);
        if (category == null) {
            category = accessible.stream().filter(c -> "Others".equalsIgnoreCase(c.getName())).findFirst()
                    .orElse(accessible.isEmpty() ? null : accessible.get(0));
        }
        if (category == null) return null;

        PaymentMethod method = switch (account.getAccountType()) {
            case "BANK", "FD" -> PaymentMethod.BANK_TRANSFER;
            case "UPI", "WALLET" -> PaymentMethod.UPI;
            default -> PaymentMethod.CASH;
        };
        String notes = "Paid from savings: " + account.getName() + (place != null && !place.isBlank() ? " at " + place.trim() : "");
        Expense saved = expenseRepository.save(Expense.builder()
                .user(user).category(category).title(title).amount(amount).expenseDate(date)
                .paymentMethod(method).notes(clean(notes, 500)).build());
        return saved.getId();
    }

    private SavingsAccount ownedAccount(Long userId, Long accountId) {
        if (accountId == null) throw new BadRequestException("Choose an account");
        return accountRepository.findByIdAndUserId(accountId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Savings account not found"));
    }

    private SavingsTransaction ownedTransaction(Long userId, Long txnId) {
        return transactionRepository.findByIdAndUserId(txnId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Transaction not found"));
    }

    private AccountDto toDto(SavingsAccount a) {
        return new AccountDto(a.getId(), a.getName(), a.getAccountType(), a.getBalance(), a.getNotes());
    }

    private TransactionDto toDto(SavingsTransaction t) {
        return new TransactionDto(t.getId(), t.getAccount().getId(), t.getAccount().getName(), t.getAccount().getAccountType(),
                t.getTxnType(), t.getAmount(), t.getTitle(), t.getPlace(), t.getTxnDate(), t.getExpenseId() != null);
    }

    private static BigDecimal money(BigDecimal v) {
        return v.setScale(2, RoundingMode.HALF_UP);
    }

    private static BigDecimal requireAmount(BigDecimal v) {
        if (v == null || v.signum() <= 0) throw new BadRequestException("Amount must be greater than zero");
        return money(v);
    }

    private static String requireName(String name) {
        if (name == null || name.isBlank()) throw new BadRequestException("Account name is required");
        return clean(name, 80);
    }

    private static String requireTitle(String title) {
        if (title == null || title.isBlank()) throw new BadRequestException("Please say what this is for");
        return clean(title, 150);
    }

    private static String normalizeType(String type) {
        String t = type == null ? "" : type.trim().toUpperCase(Locale.ROOT);
        if (!TYPES.contains(t)) throw new BadRequestException("Unsupported account type");
        return t;
    }

    private static String normalizeTxnType(String type) {
        String t = type == null ? "" : type.trim().toUpperCase(Locale.ROOT);
        if (!SavingsTransaction.DEPOSIT.equals(t) && !SavingsTransaction.WITHDRAWAL.equals(t)) {
            throw new BadRequestException("Type must be DEPOSIT or WITHDRAWAL");
        }
        return t;
    }

    private static String clean(String v, int max) {
        if (v == null || v.isBlank()) return null;
        String s = v.trim();
        return s.length() > max ? s.substring(0, max) : s;
    }
}
