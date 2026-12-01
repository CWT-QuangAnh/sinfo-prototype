package com.smtv.dashboard.claim.repository;

/** Closed interface projection — SELECT aliases must match getters (codebase convention). */
public interface ClaimCategoryCount {
    String getCategory();
    long getCnt();
}
