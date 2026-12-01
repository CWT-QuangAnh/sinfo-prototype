package com.smtv.dashboard.etl.poll;

/** Grouping key: sources sharing a provider + folder are listed once per poll cycle, and the LOCAL
 *  incremental-poll watermark is tracked per this key. */
record ProviderFolder(String providerId, String folder) {}
