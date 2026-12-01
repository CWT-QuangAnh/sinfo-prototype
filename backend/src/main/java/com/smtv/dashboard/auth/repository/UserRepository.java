package com.smtv.dashboard.auth.repository;

import com.smtv.dashboard.auth.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long> {
    @Query("SELECT u FROM User u WHERE LOWER(u.username) = LOWER(:username)")
    Optional<User> findByUsernameIgnoreCase(String username);

    /**
     * Resolves a login by either username or email. The UI now collects an email
     * (mockup/login.html), but the seeded {@code admin} account still authenticates by username,
     * so login must accept both. Usernames never
     * contain '@' while emails always do, so the two namespaces cannot collide and this stays a
     * single-result lookup.
     */
    @Query("SELECT u FROM User u WHERE LOWER(u.username) = LOWER(:identifier) OR LOWER(u.email) = LOWER(:identifier)")
    Optional<User> findByUsernameOrEmailIgnoreCase(String identifier);

    boolean existsByUsernameIgnoreCase(String username);
    boolean existsByEmailIgnoreCase(String email);
}
