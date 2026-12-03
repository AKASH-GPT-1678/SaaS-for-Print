package com.akashgpt.saasprint.service;

import com.akashgpt.saasprint.model.db.User;
import com.akashgpt.saasprint.repository.UserRepo;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class CurrentShop {
    private final UserRepo users;
    public CurrentShop(UserRepo users) { this.users = users; }
    public User get() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        User user = auth == null ? null : users.findByUsername(auth.getName());
        if (user == null) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Sign in to continue");
        return user;
    }
}
