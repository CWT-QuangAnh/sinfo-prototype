package com.smtv.dashboard.etl.poll;

/** Describes one watched source: a source key, the provider to fetch with, the folder to list,
 *  a filename glob to match, and the ingest function to dispatch changed files into.
 *  {@code dirInclude} is an optional list of regexes (null/empty = off): a listed file is only
 *  ingested when EVERY pattern matches at least one of its path segments — used by deeply-nested
 *  recursive sources rooted high enough to span multiple years (e.g. IQC measurement under
 *  {@code 22. Kiểm tra đầu vào}) to keep only files under both a {@code KẾT QUẢ KIỂM TRA NHẬP KHO} branch
 *  and a {@code THÁNG n} folder, dropping ĐO QV/PP/CÔNG ĐOẠN siblings and {@code FILE GỐC}.
 *  {@code fileInclude} is an optional filename regex (null/blank = off), matched whole-string and
 *  case-insensitively against the file NAME — a stricter filter than the glob can express (e.g. the
 *  OQC plan {@code ...Kế hoạch sản xuất tháng MM.YYYY.xls[xm]}, rejecting draft/"- Copy" workbooks). */
public record PolledFileSource(String sourceKey, String providerId, String folder, String glob,
                               java.util.List<String> dirInclude, String fileInclude, IngestFn ingestFn) {

    /** Convenience for sources with a directory filter but no filename regex (fileInclude = null). */
    public PolledFileSource(String sourceKey, String providerId, String folder, String glob,
                            java.util.List<String> dirInclude, IngestFn ingestFn) {
        this(sourceKey, providerId, folder, glob, dirInclude, null, ingestFn);
    }

    /** Convenience for sources with no directory filter and no filename regex. */
    public PolledFileSource(String sourceKey, String providerId, String folder, String glob, IngestFn ingestFn) {
        this(sourceKey, providerId, folder, glob, null, null, ingestFn);
    }
}
