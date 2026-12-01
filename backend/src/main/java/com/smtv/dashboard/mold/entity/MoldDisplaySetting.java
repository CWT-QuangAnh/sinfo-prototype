package com.smtv.dashboard.mold.entity;

import com.smtv.dashboard.mold.settings.MoldTilePriority;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

import java.time.Instant;

/**
 * Single-row ({@code id = 1}) store of how the wall's "Tuổi thọ khuôn" tile orders its rows,
 * mapping the V78 {@code mold_display_setting} table. Display-only: it never changes which molds
 * exist or their status, just which bucket the tile shows first and whether the "Hết hạn" KPI card
 * is drawn.
 */
@Entity
@Table(name = "mold_display_setting")
public class MoldDisplaySetting {

    @Id
    private Short id = 1;

    @Enumerated(EnumType.STRING)
    @Column(name = "tile_priority", nullable = false, length = 8)
    private MoldTilePriority tilePriority = MoldTilePriority.WARN;

    @Column(name = "show_expired_card", nullable = false)
    private boolean showExpiredCard = true;

    @Column(name = "updated_at")
    private Instant updatedAt;

    @Column(name = "updated_by")
    private Long updatedBy;

    @Version
    private Integer version = 0;

    public Short getId() { return id; }
    public MoldTilePriority getTilePriority() { return tilePriority; }
    public void setTilePriority(MoldTilePriority tilePriority) { this.tilePriority = tilePriority; }
    public boolean isShowExpiredCard() { return showExpiredCard; }
    public void setShowExpiredCard(boolean showExpiredCard) { this.showExpiredCard = showExpiredCard; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
    public Long getUpdatedBy() { return updatedBy; }
    public void setUpdatedBy(Long updatedBy) { this.updatedBy = updatedBy; }
    public Integer getVersion() { return version; }
}
