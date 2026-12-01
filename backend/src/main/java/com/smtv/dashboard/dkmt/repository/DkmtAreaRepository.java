package com.smtv.dashboard.dkmt.repository;

import com.smtv.dashboard.dkmt.entity.DkmtArea;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;

public interface DkmtAreaRepository extends JpaRepository<DkmtArea, Long> {

    /** Wall order: ascending display order, id as a stable tie-breaker. */
    List<DkmtArea> findAllByOrderByDisplayOrderAscIdAsc();

    Optional<DkmtArea> findBySensorCode(String sensorCode);

    Optional<DkmtArea> findByMqttKey(String mqttKey);

    /** Xoá trắng mqtt_key trên MỌI dòng — {@link com.smtv.dashboard.dkmt.provision.DkmtDeviceProvisioner}
     *  gọi trước vòng lặp gán lại, để một cặp thiết bị hoán đổi mqtt-key cho nhau (hoặc một dòng
     *  copy-paste quên đổi mqtt-key) không còn phụ thuộc thứ tự gán: null hoá hết rồi mới gán lại
     *  thì hàng nào cũng rời {@code uk_dkmt_area_mqtt_key} trước khi hàng khác nhận giá trị đó, nên
     *  không thể đụng unique violation nữa dù thứ tự gán là gì. */
    @Modifying(clearAutomatically = true)
    @Query("update DkmtArea a set a.mqttKey = null")
    void clearAllMqttKeys();
}
