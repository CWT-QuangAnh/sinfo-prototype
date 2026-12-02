# Kịch bản demo: đo bằng thiết bị thật, từ phiếu kiểm tra tới Dashboard

Kịch bản này dùng thước Mitutoyo U-WAVE Bluetooth thật để đo một phiếu IQC trên CWT-CQMS. Phiếu đi qua đủ 3 bước duyệt (Operator → Leader → Manager), cộng vào tuổi thọ khuôn, rồi thành một lô trên Dashboard.

Thời lượng: khoảng 10 phút.

Đã chạy thử trọn luồng ngày 01/12/2026. Bước bấm DATA trên thước thật cũng đã thử: thước gõ đúng số vào ô.

## 1. Chuẩn bị (trước giờ demo)

1. **Thiết bị**: bật thước U-WAVE. Trong Windows → Settings → Bluetooth & devices, thước hiện tên `0610038597` và ở trạng thái đã kết nối.
2. **Chạy app** trên chính máy đã ghép cặp thước.
   - Lần đầu, với bản lấy từ git (`demo/phase1-demo` trong repo sfmt26t02), chạy một lần trong thư mục `phase1-demo`:

     ```powershell
     Copy-Item .env.example .env; npm ci
     ```

     File `.env` bật dữ liệu mock (`VITE_MOCK=1`).
   - Mỗi lần demo:

     ```powershell
     cd D:\Quang-Anh\1_Project\2026\Sinfonia\2_Phase2\phase1-demo; npx vite --port 5175 --strictPort
     ```

     Với bản lấy từ git, `cd` vào `demo\phase1-demo` của repo thay cho đường dẫn trên.

   Lệnh phải chạy trong thư mục `phase1-demo`, nếu không giao diện bị vỡ. Trạng thái "Đã kết nối" của thước do dev server hỏi Windows, nên chỉ có khi chạy bằng lệnh này.
3. Mở `http://localhost:5175` bằng Chrome hoặc Edge. Trình duyệt trong app Claude cũng dùng được, vì thước gõ số như bàn phím.
4. Nếu app c-QMS bản product đang mở và nối với thước, đóng app đó lại.
5. **Không bấm F5 trong lúc demo.** Dữ liệu phiếu nằm trong bộ nhớ trình duyệt, F5 sẽ đưa mọi phiếu về trạng thái ban đầu. Ngược lại, muốn chạy lại demo từ đầu thì bấm F5.

## 2. Tài khoản (mật khẩu bất kỳ)

| Vai trò | Đăng nhập |
|---|---|
| Operator (người đo) | `operator` |
| Leader (duyệt bước 1) | `leader` |
| Manager (duyệt bước 2) | `qc@demo.local` |

Đổi người dùng bằng nút **Đăng xuất** trên thanh trên. Đăng nhập lại sẽ quay về CWT-CQMS.

## 3. Kịch bản

### Bước 1: Thiết bị đo (Operator)

1. Đăng nhập `operator` → nút **CWT-CQMS** → tab **Thiết bị đo**.
2. Dòng đầu bảng là `UWAVE-BT-0610038597` (Mitutoyo U-WAVE), có chip **thiết bị thật** và chip **Đã kết nối** (chấm xanh).
3. Chip trên thanh trên ghi `0610038597 · Đã kết nối`. Chip này hiện ở mọi màn của CWT-CQMS.
4. Nói với khách: tắt thước thì sau vài giây chip chuyển về "Chưa kết nối". Có thể tắt thử để minh hoạ.

### Bước 2: Đo phiếu bằng thước (Operator)

1. Tab **Phiếu kiểm tra** → mở `PKT-K17A13097020-261201-05` (phiếu 6; mã số theo ngày chạy demo). Phiếu ở trạng thái **Đang đo**.
2. Các cột đã có số, trừ 2 cột đo bằng thước cặp:
   - **#1 Chiều rộng 11.5 ±0.1**
   - **#5 Chiều rộng 2.4 ±0.1**

   Tiêu đề 2 cột này ghi `VC · ● 0610038597`: VC là thước cặp, chấm xanh nghĩa là thước đang kết nối.
3. **Bấm chuột vào ô #1, mẫu 1.** Bước này bắt buộc: thước gõ số vào nơi đang được chọn trên màn hình.
4. Đo chi tiết, bấm **DATA** trên thước:
   - Số vào ô với dấu **D** (thiết bị) và con trỏ tự nhảy xuống mẫu kế tiếp.
   - Chip trên thanh trên hiện số vừa nhận.
5. Bấm DATA 5 lần cho cột #1. Con trỏ tự sang cột #5, bấm thêm 5 lần.
6. Phiếu đánh giá từng ô theo quy tắc F01-Q-QC-PR-005:
   - ○ trong 80% dung sai.
   - △ ngoài 80% dung sai.
   - ✕ ngoài dung sai.

   Ô nhập tay mang dấu **M**.
7. Cột **Mẫu · CAV** ghi CAV của từng mẫu (`CAV 5` … `CAV 8`). Dải **Mẫu theo CAV** đếm số mẫu mỗi CAV.
8. Bấm **Hoàn thành đo (95/95)**. Thông báo hiện "Đã gửi Leader duyệt".

### Bước 3: Leader duyệt

1. Đăng xuất → đăng nhập `leader` → mở lại phiếu 6. Trạng thái: **Chờ Leader duyệt**.
2. Bấm **Phê duyệt**. Thông báo "Đã duyệt — chuyển Manager".
   - Phiếu có ô NG hoặc △ thì Leader phải ghi đối sách ở **Đối sách & 4M** trước khi duyệt.

### Bước 4: Manager duyệt

1. Đăng xuất → đăng nhập `qc@demo.local` → mở lại phiếu 6. Trạng thái: **Chờ Manager duyệt**.
2. Bấm **Phê duyệt**. Thông báo "Đã duyệt xong — phiếu đã chuyển sang Dashboard".
3. Phiếu hiện hai banner:
   - **Đã cộng vào tuổi thọ khuôn K17A13097020-M2**: 3,000 pcs ÷ 4 CAV = +750 shot, ví dụ 95.5% → 96.3%.
   - **Phiếu đã duyệt xong và đã chuyển sang Dashboard**.

### Bước 5: Xem lô trên Dashboard

1. Bấm **Mở lô ở Dashboard**. Màn "Bảng báo cáo nhập kho" của Dashboard mở ra, số phiếu `PKT-K17A13097020-261201-05`.
2. Màn hiện đúng các số vừa đo bằng thước. Người kiểm tra là Lê Thu Hà, phê duyệt là Trần Thị Hạnh.
3. Lô này cũng có trong danh sách IQC và màn Wall của Dashboard (tháng hiện tại).

## 4. Khi có sự cố

| Hiện tượng | Cách xử lý |
|---|---|
| Bấm DATA mà số không vào ô | Chưa chọn ô trên phiếu, nên số đi vào cửa sổ khác (ví dụ ô chat). Bấm vào ô rồi bấm DATA lại. Nếu số đã lọt vào ô khác, xoá ô đó. |
| Chip ghi "Chưa kết nối" | Bật thước hoặc đưa thước lại gần máy, chờ vài giây. Kiểm tra Windows Bluetooth. App phải chạy bằng `npx vite` trên chính máy này. |
| Thước hỏng giữa buổi demo | Chọn ô, bấm **F9**: hệ thống sinh một số trong dung sai (giả lập). **Shift + F9** sinh số NG để demo đối sách. |
| Không đăng nhập được Manager | Dùng `qc@demo.local`, không dùng `qc`. Có thể dùng `admin`, tài khoản này duyệt được mọi bước. |
| Lỡ bấm F5 | Mọi phiếu về trạng thái ban đầu. Làm lại từ Bước 2. |
| Nút "Kết nối thiết bị" báo lỗi trong app Claude | Bình thường: trình duyệt trong app Claude không có hộp thoại chọn Bluetooth. Không cần nút này, vì thước đã kết nối qua Windows. |

## 5. Ghi chú kỹ thuật

- Thước ghép cặp với Windows như một bàn phím Bluetooth. Bấm DATA thì thước "gõ" số và Enter, ví dụ `0.01⏎`.
- Màn đo nhận ra số do thiết bị gõ nhờ tốc độ: dưới 60 ms giữa hai phím. Số đó được ghi vào ô đang chọn với dấu D. Người gõ tay chậm hơn nên vẫn là M.
- Trạng thái kết nối: dev server chạy PowerShell, đọc thuộc tính IsConnected của thiết bị Bluetooth (MAC `CC:B5:4C:D6:44:F4`), mỗi 3 giây. Endpoint là `/__p2/bt-status`, trong `vite.config.ts`.
- Cách đọc qua Web Bluetooth (code theo c-QMS prod, trong `src/phase2/deviceReader.ts`) vẫn giữ làm cách phụ cho Chrome / Edge.
- Code liên quan:
  - `src/phase2/deviceLink.ts`, `src/phase2/components/DeviceLink.tsx`
  - `src/phase2/pages/measure/MeasureGrid.tsx`
  - `src/phase2/devices.ts`: thiết bị thật `UWAVE-BT-0610038597`; mã dụng cụ VC ↔ loại thước cặp.
  - `src/phase2/store.ts`: phiếu demo 6.
