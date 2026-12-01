package com.smtv.dashboard.dkmt.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;

import java.time.Instant;

/** Phán định "Ngưng tụ" mới nhất cho một nhà máy, do KIZA gửi qua MQTT (khối "Factory").
 *  {@code verdict} giữ NGUYÊN VĂN chuỗi KIZA gửi; quy đổi OK/NG làm ở tầng đọc. */
@Entity
@Table(name = "dkmt_condensation")
public class DkmtCondensation {

    /** Khoá khối trong payload — hiện KIZA chỉ gửi "Factory". */
    @Id
    @Column(name = "factory_key", length = 50) private String factoryKey;

    @Column(nullable = false, length = 200) private String verdict;

    @Column(name = "updated_at", nullable = false) private Instant updatedAt;

    protected DkmtCondensation() { }

    public DkmtCondensation(String factoryKey, String verdict) {
        this.factoryKey = factoryKey;
        this.verdict = verdict;
    }

    @PrePersist @PreUpdate void stampUpdatedAt() { updatedAt = Instant.now(); }

    public String getFactoryKey() { return factoryKey; }
    public String getVerdict() { return verdict; }
    public Instant getUpdatedAt() { return updatedAt; }

    public void setVerdict(String v) { this.verdict = v; }

    /** Cho phép tầng ghi (writer) stamp {@code updatedAt} tường minh trên đường UPDATE — xem
     *  {@link com.smtv.dashboard.dkmt.mqtt.DkmtTelemetryWriter}: nếu verdict mới GIỐNG verdict cũ
     *  (KIZA gửi "OK" mọi tin ở trạng thái ổn định), setVerdict() một mình không làm entity "bẩn",
     *  Hibernate không phát UPDATE, và @PreUpdate KHÔNG chạy — updatedAt sẽ đứng im ở tin OK đầu
     *  tiên mãi mãi dù luồng dữ liệu vẫn sống. */
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
