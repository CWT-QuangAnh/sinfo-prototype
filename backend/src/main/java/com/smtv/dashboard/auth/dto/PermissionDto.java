package com.smtv.dashboard.auth.dto;

/** Một mã quyền trong catalog, kèm nhãn hai ngôn ngữ để UI khỏi phải trùng lặp i18n. */
public record PermissionDto(String code, String nameVi, String nameJa, String group, int sortOrder) {}
