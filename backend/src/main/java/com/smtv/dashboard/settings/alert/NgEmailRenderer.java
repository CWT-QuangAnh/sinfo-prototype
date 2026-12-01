package com.smtv.dashboard.settings.alert;

import org.springframework.stereotype.Component;
import org.springframework.web.util.HtmlUtils;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.List;

/**
 * Renders the NG alert email — subject + Vietnamese HTML body. Vietnamese-only by product decision
 * (Japanese deferred — see the spec); strings are hardcoded literals, no MessageSource/template
 * engine for a single-language transactional email.
 */
@Component
public class NgEmailRenderer {

    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("yyyy-MM-dd");

    public String subject(int lotCount, LocalDate date) {
        return "[SMTV QC] Cảnh báo NG — " + lotCount + " lot (" + DATE.format(date) + ")";
    }

    public String html(List<NgAlertItem> items) {
        StringBuilder sb = new StringBuilder();
        sb.append("<html><body style=\"font-family:sans-serif;color:#222\">");
        sb.append("<p>Hệ thống QC Dashboard phát hiện <b>").append(items.size())
          .append("</b> lot có hàng NG:</p>");
        sb.append("<table border=\"1\" cellpadding=\"6\" cellspacing=\"0\" "
            + "style=\"border-collapse:collapse;font-size:14px\">");
        sb.append("<thead><tr style=\"background:#f2f2f2\">")
          .append("<th>STT</th><th>Loại</th><th>Mã linh kiện</th>")
          .append("<th>Tên</th><th>NCC / KH</th><th>Ngày kiểm tra</th></tr></thead><tbody>");
        int stt = 0;
        for (NgAlertItem it : items) {
            // STT is the row's position in THIS mail (what QC quotes over chat), not a database id.
            sb.append("<tr>")
              .append("<td>").append(++stt).append("</td>")
              .append("<td>").append(esc(it.vertical())).append("</td>")
              .append("<td>").append(esc(it.componentCode())).append("</td>")
              .append("<td>").append(esc(it.name())).append("</td>")
              .append("<td>").append(esc(it.partner())).append("</td>")
              .append("<td>").append(it.inspectionDate() == null ? "" : DATE.format(it.inspectionDate())).append("</td>")
              .append("</tr>");
        }
        sb.append("</tbody></table>");
        sb.append("<p style=\"color:#888;font-size:12px\">Email tự động từ QC Dashboard. "
            + "Vui lòng đăng nhập hệ thống để xem chi tiết.</p>");
        sb.append("</body></html>");
        return sb.toString();
    }

    /** Null-safe wrapper over Spring's HtmlUtils.htmlEscape for cell text sourced from Excel. */
    private static String esc(String s) {
        return s == null ? "" : HtmlUtils.htmlEscape(s);
    }
}
