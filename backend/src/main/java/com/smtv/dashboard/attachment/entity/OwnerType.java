package com.smtv.dashboard.attachment.entity;

import com.smtv.dashboard.common.exception.InvalidEnumValueException;

/** The two record kinds documents can attach to. {@code segment} is the public REST path segment
 *  (under {@code /api/}); the constant name is the value stored in {@code record_attachments.owner_type}. */
public enum OwnerType {
    CLAIM("complaints"),
    BTCL("btcl"),
    IQC("iqc"),
    OQC("oqc"),
    IPQC("ipqc");

    private final String segment;

    OwnerType(String segment) { this.segment = segment; }

    public String segment() { return segment; }

    /** Resolve a public URL segment to the enum, throwing a typed 400 (not a 500) on an unknown value. */
    public static OwnerType fromSegment(String segment) {
        for (OwnerType t : values()) {
            if (t.segment.equals(segment)) return t;
        }
        throw new InvalidEnumValueException("ownerType", segment);
    }
}
