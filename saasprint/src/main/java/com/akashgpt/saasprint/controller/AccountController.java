package com.akashgpt.saasprint.controller;

import com.akashgpt.saasprint.service.AccountService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.web.bind.annotation.*;
import java.util.Map;

@RestController
public class AccountController {
    private final AccountService accounts;
    public AccountController(AccountService accounts) { this.accounts = accounts; }
    public record ShopName(@NotBlank @Size(max = 80) String shopName) {}
    public record PasswordChange(@NotBlank String currentPassword, @NotBlank @Size(min = 8, max = 72) String newPassword) {}
    public record Forgot(@NotBlank @Email @Size(max = 254) String email) {}
    public record Reset(@NotBlank @Size(max = 100) String token, @NotBlank @Size(min = 8, max = 72) String newPassword) {}
    @GetMapping("/account") public AccountService.Profile get() { return accounts.profile(); }
    @PatchMapping("/account") public AccountService.Profile update(@Valid @RequestBody ShopName request) {
        return accounts.updateShopName(request.shopName());
    }
    @PostMapping("/account/change-password") public Map<String, String> change(@Valid @RequestBody PasswordChange request) {
        accounts.changePassword(request.currentPassword(), request.newPassword());
        return Map.of("message", "Password changed. Sign in again on your devices.");
    }
    @PostMapping("/auth/forgot-password") public Map<String, String> forgot(@Valid @RequestBody Forgot request) {
        accounts.forgot(request.email());
        return Map.of("message", "If an account exists for that email, a reset link will be sent. Check your inbox and spam folder.");
    }
    @PostMapping("/auth/reset-password") public Map<String, String> reset(@Valid @RequestBody Reset request) {
        accounts.reset(request.token(), request.newPassword());
        return Map.of("message", "Password reset. You can now sign in with your new password.");
    }
}
