package com.smtv.dashboard.mold.repository;

/** Closed interface projection — SELECT aliases must match getters (codebase convention). */
public interface MoldStatusCount {
    String getStatus();
    long getCnt();
}
