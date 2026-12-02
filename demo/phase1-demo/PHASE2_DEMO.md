# Demo CWT-CQMS trong app Dashboard (Dashboard)

CWT-CQMS nằm ngay trong app `phase1-demo` (route `/p2/…`) với giao diện và dữ liệu mock của Dashboard. Nút **CWT-CQMS** (Wall, thanh trên các màn chi tiết) mở CWT-CQMS; ở CWT-CQMS nút này ghi **Dashboard** để quay lại.

```powershell
cd D:\Quang-Anh\1_Project\2026\Sinfonia\2_Phase2\phase1-demo; npx vite --port 5175 --strictPort
```

Chạy lệnh trong thư mục `phase1-demo`. Chạy từ thư mục khác thì Tailwind không sinh class và giao diện vỡ.

## Tài khoản (mật khẩu bất kỳ)

| Tài khoản | Vai trò CWT-CQMS |
|---|---|
| `operator` | Operator: đo phiếu được giao |
| `leader` | Leader: giao phiếu, ghi đối sách / 4M, duyệt bước 1 |
| `qc@demo.local` | Manager: duyệt bước 2 (gõ email — ô đăng nhập bắt tối thiểu 3 ký tự nên `qc` không vào được) |
| `admin` | Làm được mọi việc |
| `viewer` | Chỉ xem |

Đổi người dùng: nút **Đăng xuất** trên thanh trên của CWT-CQMS. Đăng nhập lại sẽ quay về CWT-CQMS.

## Dữ liệu

- **CWT-CQMS chỉ dùng 4 mã thật** (★) từ file khách (`scripts/extract_phase2_real.py` → `src/phase2/data/real.json`, `public/p2/…`):
  - IQC **H07A13000011**, **K17A13097020** (NCC SUNPLA)
  - OQC **D16A18097011** MCA 15TL (Brother)
  - IPQC **H09A18000004** chèn pin 15TL
- 4 mã này cũng nằm trong mock Dashboard nên có lô lịch sử sinh theo ngày thật (IQC ~5 lô/ngày, OQC ~22 lô/ngày, chèn pin 15TL ~2–3 lô/ngày). Tạo phiếu, Trang chủ, SPC, AQL của CWT-CQMS chỉ tính các mã này.
- Dashboard giữ nguyên dữ liệu mẫu cho màn gốc (16 linh kiện IQC mẫu, 5 NCC mẫu, 6 máy IPQC). Riêng OQC: 10 mã CL- mẫu đã bỏ, lô OQC của Dashboard giờ đều là MCA 15TL.
- Phiếu kiểm tra, đối sách, 4M và AQL nằm trong bộ nhớ trình duyệt; tải lại trang (F5) là về dữ liệu dựng sẵn.
- Phiếu được Manager duyệt xong thành một lô của tháng hiện tại trong danh sách IQC / OQC / IPQC và Wall của Dashboard (`src/phase2/bridge.ts`).

## Phiếu demo dựng sẵn

1. **IQC H07A13000011**: đang đo, đã nhập file số đo NCC thật. Bảng *Số đo NCC ⇄ nội bộ đo* nằm dưới lưới đo; dưới bảng là biểu đồ so theo mẫu (NCC chấm cam, nội bộ ô vuông xanh, LSL / USL, trung bình mỗi bên). Biểu đồ mặc định mở hạng mục lệch nhiều nhất (#9 Đường kính trong, −29%); bấm dòng khác để đổi, lăn chuột để zoom.
2. **IQC K17A13097020**: chờ đo, giao cho `operator`. Icon sổ cạnh số balloon mở **hướng dẫn đo** có ảnh thật.
3. **OQC Brother MCA 15TL**: số đo thật của lô 260929, chờ Manager duyệt. Màn đo có bản vẽ thật; bấm balloon để chọn hạng mục.
4. **IPQC chèn pin 15TL**: chờ đo, form thật.
5. **IQC K17A13097020** (lô hôm qua): có 1 ô NG, chờ Leader duyệt. Leader phải ghi đối sách trước khi bấm Phê duyệt.
6. **IQC K17A13097020 — demo thiết bị thật** (`/p2/sheets/6`, `operator`): đang đo, mọi cột đã có số trừ 2 cột đo bằng thước cặp **#1** (11.5 ±0.1) và **#5** (2.4 ±0.1), 5 mẫu mỗi cột. Tiêu đề 2 cột này ghi "VC · ● 0610038597" (chấm xanh khi thiết bị đã kết nối). Chọn ô đầu cột #1 → bấm DATA 5 lần → sang #5.

## Luồng gợi ý

0. **Trang chủ** (theo màn Trang chủ c-QMS, số liệu lấy từ lô Dashboard + phiếu CWT-CQMS):
   - Tab **Dashboard**: lọc loại kiểm tra và kỳ (tuần / tháng / khoảng ngày, mặc định tháng hiện tại).
     - Theo phiếu: số phiếu, tỉ lệ NG so kỳ trước, xu hướng NG, phiếu có NG, NG theo NCC / line / máy, theo ca, theo mã hàng. Mục tiêu NG = 100 − % OK mục tiêu trong Cài đặt Dashboard.
     - Theo hạng mục: cảnh báo SPC 7 ngày, hạng mục Cpk thấp, hạng mục có NG, tỉ lệ đo tự động (thiết bị / nhập tay / qua Excel của Dashboard). Bấm ô Cpk thấp / có NG để xem danh sách, bấm dòng để mở SPC.
   - Tab **Theo dõi phiếu**: phiếu đang mở theo vai trò và phiếu chờ duyệt. `operator` vào thẳng tab này.
1. `operator` → phiếu 2 → **Bắt đầu đo**.
   - Thiết bị thật U-WAVE đã kết nối (mục 9): bấm **DATA** trên thiết bị.
   - **F9**: dụng cụ gửi số trong spec (giả lập).
   - **Shift + F9**: gửi giá trị NG.
   - Phán định theo quy tắc F01-Q-QC-PR-005: ○ trong 80% dung sai, △ ngoài 80%, ✕ ngoài dung sai.
2. `leader` → phiếu 5 → **Đối sách & 4M** → ghi đối sách → **Phê duyệt**.
3. `qc@demo.local` → phiếu 3 → **Phê duyệt** → **Mở lô ở Dashboard**: màn OQC Dashboard hiện đúng số đo của phiếu.
4. **Tạo phiếu kiểm tra** (IQC):
   - Số mẫu tự gợi ý theo bảng AQL SMTV và lịch sử lô của Dashboard, tách 2 ô: **kích thước** và **ngoại quan** (sửa được). **Số lần kiểm tra ghi trên phiếu = số lớn hơn** (vd Nới lỏng, lô 30.000: kích thước 5 · ngoại quan 20 → phiếu ghi 20). Lưới đo: hạng mục kích thước đúng số mẫu kích thước, hạng mục ngoại quan bấm OK/NG từng mẫu theo số mẫu ngoại quan; ô thừa bị khoá. Số này cũng ghi vào ô "Số lượng mẫu" khi xuất Excel checksheet.
   - Mục *Số đo của NCC*: chọn file `docs\Format ncc\…\SUNPLA\17.10\H07A13000011 Ngày dd.mm.2026.xlsx`.
5. **SPC**: chọn H07A13000011 với khoảng *400 lô* để thấy mốc thay đổi thiết kế VS260901. Có X̄-R / X̄-S và Cpk theo lô.
   - Khối **TB NCC ⇄ TB nội bộ theo lô** (mã IQC có file NCC): 20 ngày sản xuất có file DIMENSION DATA thật của SUNPLA (07–10/2026), ghép với lô nội bộ cùng ngày. Ví dụ http://localhost:5175/p2/spc?type=IQC&p=iqc-17&i=2 (#9 Đường kính trong): NCC báo cao hơn nội bộ khoảng 28% dung sai ở mọi lô.
   - Lưu ý: số NCC là thật, số nội bộ là mock Dashboard (sinh quanh tâm dung sai), nên độ lệch chỉ để minh hoạ.
6. **Luồng OQC** — chỉ có 1 form: "OQC - Phiếu kiểm tra xuất hàng MCA 15TL (Brother).xlsx".
   1. **Mã hàng** → D16A18097011 → tab **Checksheet form**: form 25 hạng mục, ô ghi số AK…BA; **Import checksheet của khách (AI)** đọc lại file này.
   2. **Phiếu kiểm tra**: phiếu OQC đo đúng 25 hạng mục của form.
   3. **Data xuất hàng**: nút trên màn đo phiếu OQC (từ khi đã bắt đầu đo) → xem chính file form đã điền số đo + thông tin lô → **Xuất Excel** ra đúng file đó, **Xuất PDF** mở trang in file đó (A4 ngang, chọn "Lưu dưới dạng PDF"). Không còn tab Data xuất hàng riêng.
7. **Mã hàng** (như Master data → Mã hàng của c-QMS): danh sách 4 mã thật. Mở một mã:
   - **+ Thêm mã hàng từ checksheet Excel** (`qc@demo.local` / `admin`, nút trên danh sách): chọn file checksheet (.xlsx / .xlsm) → AI đọc thông tin mã (mã bản vẽ, tên, NCC / khách, số form) và bảng hạng mục (quy cách → LSL / USL, dụng cụ, ô ghi số) → xem lại, sửa, thêm / xoá / đổi thứ tự hạng mục → **Tạo mã hàng & checksheet form** (v1). Mã mới có chip "mới", AQL bắt đầu ở mức Kỹ (A), chưa có lịch sử Dashboard.
     - AI chỉ nhận ra 2 mẫu: Báo cáo nhập kho IQC (SUNPLA) và Phiếu xuất hàng Brother MCA. File khác: khai báo hạng mục tay.
     - Thử nhanh: dùng lại file `public/p2/templates/cf-sunpla-k17a13097020.xlsm` và đổi mã (mã trùng sẽ bị chặn).
     - Sau đó: **Tạo phiếu** cho mã mới → đo theo đúng hạng mục → **Xuất Excel checksheet** ghi vào chính file vừa chọn.
   - **Checksheet form**: file Excel thật của khách + bảng hạng mục → ô ghi số (bấm dòng để tô ô trên sheet). **Import checksheet của khách (AI)**: đọc file Excel khác, hiện hạng mục / ô / độ tin cậy và số hạng mục khớp form đang dùng. `qc@demo.local` / `admin`: **Dùng file này: sửa hạng mục → phiên bản mới** mở trình sửa với kết quả AI (hạng mục cũ không có ô ghi số được giữ lại ở cuối).
   - **Hạng mục kiểm tra**: quy cách, LSL / USL, dụng cụ, ô Excel, link hướng dẫn đo (K17A13097020). `qc@demo.local` / `admin`: **Sửa hạng mục** (thêm / sửa / xoá / đổi thứ tự; gõ quy cách như `Ф12.5 ±0.05`, `0.3 MAX` tự tách danh nghĩa / LSL / USL) + ghi chú thay đổi → **Lưu phiên bản mới** (v2, v3…).
     - Phiếu đã tạo giữ hạng mục của phiên bản cũ (màn đo hiện "Form … · vN"); phiếu tạo sau dùng phiên bản mới. Bảng **Lịch sử phiên bản**: ai sửa, lúc nào, ghi chú, số hạng mục, số phiếu dùng phiên bản đó.
     - Mã mới / phiên bản mới chỉ giữ trong trình duyệt, F5 là mất.
   - **Bản vẽ & hướng dẫn đo** (mọi mã):
     - Bản vẽ: MCA 15TL có bản vẽ thật + balloon; mã khác trống. `qc@demo.local` / `admin`: **Tải bản vẽ lên** (ảnh PNG / JPG; PDF thì xuất trang ra ảnh) → **Đặt balloon**: chọn hạng mục bên phải, bấm lên bản vẽ (tự chuyển sang hạng mục kế tiếp); **Gỡ balloon** trên từng hạng mục.
     - Hướng dẫn đo: K17A13097020 có 15 hướng dẫn thật; mã / hạng mục khác: **+ Thêm hướng dẫn** (dụng cụ, điều kiện đo, cách đo, ảnh).
     - Màn đo đọc lại đúng bản vẽ, balloon, hướng dẫn này (icon sổ trên tiêu đề cột hạng mục, mọi loại IQC / IPQC / OQC).
     - Phần tải lên / sửa giữ trong trình duyệt, F5 là mất.
   - Ở màn đo phiếu IQC, **Xuất Excel checksheet** ghi số vào đúng file mẫu.
8. **Quy tắc AQL**: bảng SMTV sửa được, lưu đồ chuyển mức, mức kiểm lô tới của từng mã.
9. **Thiết bị đo** (bố cục như màn Thiết bị đo của c-QMS): danh sách ban đầu từ file "List dụng cụ đo SMTV" (67 thiết bị).
   - 4 ô thống kê: Tổng thiết bị · Sắp đến hạn hiệu chuẩn (≤ 30 ngày) · Đã qua hạn · Theo phương thức kết nối (bấm chip RS232 / Shared file / U-Wave / Bluetooth / Nhập tay để lọc).
   - Bộ lọc: tìm mã / tên / model, Loại, Kết nối, Trạng thái, Nơi sử dụng, Đặt lại. Bảng 12 cột như c-QMS (bấm tiêu đề để sắp xếp, 20 dòng / trang); thao tác dòng: **Kiểm tra kết nối** (popup, giả lập), Sửa, Xoá.
   - `qc@demo.local` (Manager) hoặc `admin` → **+ Thêm thiết bị** hoặc bấm tên thiết bị: Hồ sơ thiết bị + Kết nối (mỗi cách kết nối có trường riêng) + Kiểm tra kết nối.
   - Tab **Loại thiết bị**: Mã loại · Tên loại · Đơn vị mặc định · Chu kỳ hiệu chuẩn · Số thiết bị (bấm → tab Thiết bị lọc theo loại) · Ghi chú · Cập nhật. Loại còn thiết bị thì không xoá được.
   - Loại, cách kết nối, trạng thái, ngày hiệu chuẩn của 67 thiết bị ban đầu là giả lập (file SMTV không có).
   - **Thiết bị thật** `UWAVE-BT-0610038597` (Mitutoyo U-WAVE Bluetooth, chip "thiết bị thật", dòng đầu bảng): kết nối thật qua Web Bluetooth (code theo c-QMS prod).
     - Tên Bluetooth Windows báo: `0610038597`, MAC `CC:B5:4C:D6:44:F4`, service đo `7eafd361-f150-4785-b307-47d34ed52c3c`.
     - **Trạng thái** "Đã kết nối / Chưa kết nối" lấy từ Windows (dev server chạy PowerShell, endpoint `/__p2/bt-status`, hỏi lại mỗi 3 giây): chip trên thanh trên mọi màn CWT-CQMS, thanh thiết bị ở màn đo, cột Trạng thái của danh sách. Chỉ chạy khi demo bằng `npx vite` trên chính máy đã ghép cặp thiết bị.
     - **Cách chính (mọi trình duyệt):** thiết bị ghép cặp với Windows như bàn phím. Ở màn đo chọn ô → bấm **DATA** → số vào ô (đánh dấu D) và nhảy sang ô kế tiếp. Màn đo nhận ra chuỗi số "gõ máy" (< 35 ms giữa hai phím); người gõ tay vẫn là M.
     - **Cách phụ:** nút **Kết nối thiết bị / Đọc qua Web Bluetooth** — chỉ Chrome / Edge (trình duyệt trong app Claude không có hộp thoại chọn thiết bị). Thiết bị đang nối với Windows có thể không hiện trong hộp thoại; khi đó dùng cách chính.
     - Bảng kết nối hiện gói dữ liệu thô vừa nhận (hex) khi đọc qua Web Bluetooth.
10. Chuyển **VI / JA** trên thanh trên.
11. **Trợ lý AI**: nút nổi góc dưới phải mọi màn CWT-CQMS. Gợi ý câu hỏi theo màn đang mở (vd màn đo: đo từ dụng cụ, duyệt NG, so NCC, Data xuất hàng). Trả lời bằng kho câu trả lời mẫu (11 chủ đề, VI / JA, `src/phase2/assistant.ts`) kèm nút mở màn liên quan; bản triển khai chạy AI local on-premise.

Nút **+ Tạo phiếu kiểm tra** nằm ở bên phải thanh lọc của màn Phiếu kiểm tra (mọi vai trò trừ `viewer`).
