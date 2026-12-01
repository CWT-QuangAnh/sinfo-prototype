# Triển khai SMTV QC Dashboard trên Windows (không dùng Docker)

Hướng dẫn cài đặt và chạy hệ thống **thực tế (production)** trên một máy chủ Windows,
chạy native — **không** dùng Docker. Dành cho đội IT nhà máy.

> Tài liệu chạy dev (có Docker) là `docs/dev-setup.md`. Tài liệu này thay thế nó cho môi trường thật.

---

## 1. Kiến trúc khi chạy thật

Hệ thống gồm **3 thành phần** chạy trên cùng một máy Windows (hoặc tách máy nếu muốn):

```
   Trình duyệt / màn hình kiosk
              │  http://<server>:80
              ▼
   ┌─────────────────────────┐
   │  nginx for Windows :80   │  ← phục vụ file tĩnh React (dist/)
   │                          │  ← reverse-proxy /api → :8080
   └───────────┬─────────────┘
               │  /api → http://127.0.0.1:8080
               ▼
   ┌─────────────────────────┐
   │  Backend Spring Boot     │  ← chạy bằng Java 21, đóng gói 1 file .jar
   │  (qc-dashboard.jar) :8080│  ← chạy như Windows Service (NSSM)
   └───────────┬─────────────┘
               │  JDBC :5432
               ▼
   ┌─────────────────────────────┐
   │  PostgreSQL 16/17 (native)  │  ← cài bằng bộ cài EDB, chạy như Windows Service
   └─────────────────────────────┘
               ▲
               │  ETL đọc file Excel
   \\fileserver\QC\...   (các thư mục chia sẻ trên mạng nhà máy)
```

- **Backend** đọc cấu hình DB và các bí mật **từ biến môi trường** (file `application.yml`
  mặc định đã an toàn cho production: tắt Swagger, ẩn stacktrace).
- **ETL** tự động quét các thư mục Excel chia sẻ (`\\fileserver\...`) theo chu kỳ và nạp vào DB.
- Frontend gọi API qua đường dẫn tương đối `/api`, nên **bắt buộc** phải có nginx proxy `/api` về backend.

---

## 2. Chuẩn bị môi trường (cài từng phần)

Tổng quan phần mềm:

| Phần mềm | Phiên bản | Mục đích | Cần khi |
|----------|-----------|----------|---------|
| **JDK 21** (Temurin) | 21 LTS | Chạy backend (`pom.xml` chốt Java 21) | Chạy + build |
| **PostgreSQL** | **16.x hoặc 17.x** | Cơ sở dữ liệu | Chạy |
| **nginx for Windows** | bản stable | Phục vụ web tĩnh + reverse proxy `/api` | Chạy |
| **NSSM** | 2.24+ | Biến backend/nginx thành Windows Service tự khởi động | Chạy |
| **Node.js** | 18 hoặc 20 LTS | **Chỉ để build frontend** | Build |
| **Git** | mới nhất | Lấy mã nguồn (Maven wrapper `mvnw` đã kèm repo) | Build |

> **Phân biệt máy build và máy chạy:** Node.js, Git, JDK chỉ cần lúc **build**. Nếu đã build sẵn
> `qc-dashboard.jar` + thư mục `dist/` trên máy dev rồi copy sang, thì **máy chủ chỉ cần: JDK 21 +
> PostgreSQL 16/17 + nginx + NSSM**. Các mục 2.1–2.6 dưới đây ghi đầy đủ cho trường hợp cài tất cả trên
> một máy.

### 2.1 — JDK 21 (Eclipse Temurin)

1. Tải bộ cài MSI tại https://adoptium.net → chọn **Temurin 21 (LTS)**, **Windows**, **x64**, gói **`.msi`**.
2. Chạy MSI. Ở bước **Custom Setup**, mở rộng và bật:
   - **Set JAVA_HOME variable** → *Will be installed*
   - **Add to PATH** → *Will be installed*
3. Hoàn tất, **mở cửa sổ PowerShell mới** và kiểm tra:
   ```powershell
   java -version
   REM Mong đợi: openjdk version "21.x.x" ... Temurin
   echo $env:JAVA_HOME
   REM Mong đợi: C:\Program Files\Eclipse Adoptium\jdk-21.x.x-hotspot
   ```
4. **Ghi lại đường dẫn `java.exe`** (dạng `…\jdk-21.x.x-hotspot\bin\java.exe`) — NSSM cần ở §6.

### 2.2 — PostgreSQL (16 hoặc 17)

> **Dùng được cả PG16 lẫn PG17.** Backend chạy Flyway 11.x nên áp migration sạch trên cả hai,
> không còn cảnh báo version. Dưới đây ví dụ theo **PG16**; nếu cài **PG17** chỉ cần thay số `16`
> thành `17` trong các đường dẫn / tên service.

1. Tải bộ cài **EDB** tại https://www.postgresql.org/download/windows → chọn **16.x** hoặc **17.x**.
2. Chạy installer, lần lượt:
   - **Installation Directory:** để mặc định (`C:\Program Files\PostgreSQL\16` — hoặc `\17`).
   - **Select Components:** giữ **PostgreSQL Server**, **pgAdmin 4**, **Command Line Tools**. Có thể bỏ **Stack Builder**.
   - **Data Directory:** mặc định (`…\16\data`), hoặc trỏ ổ dữ liệu riêng nếu muốn.
   - **Password:** đặt mật khẩu cho superuser `postgres` → **ghi lại cẩn thận**.
   - **Port:** `5432` (mặc định).
   - **Locale:** *Default locale*.
3. Cài xong, installer tạo sẵn Windows Service **`postgresql-x64-16`** (hoặc `…-17`) ở chế độ **tự khởi động**. Kiểm tra trong `services.msc` (trạng thái *Running*).
4. **Thêm thư mục `bin` của PostgreSQL vào PATH hệ thống** để dùng `psql` / `pg_dump` ở mọi nơi:
   - *Settings → System → About → Advanced system settings → Environment Variables → Path (System) → New →*
     `C:\Program Files\PostgreSQL\16\bin` (hoặc `\17\bin`)
   - Mở PowerShell mới, kiểm tra:
     ```powershell
     psql --version
     REM Mong đợi: psql (PostgreSQL) 16.x (hoặc 17.x)
     ```

Việc tạo database `smtv_qc` + user `smtv` làm ở **§3** (sau khi đã cài xong).

### 2.3 — Node.js (chỉ máy build)

1. Tải MSI **LTS (20.x hoặc 18.x)** tại https://nodejs.org.
2. Cài với tùy chọn mặc định (đã tự thêm vào PATH). Kiểm tra:
   ```powershell
   node -v    REM ví dụ v20.x.x
   npm -v
   ```
3. Bỏ qua bước này nếu bạn build frontend trên máy khác rồi copy `dist/` sang.

### 2.4 — nginx for Windows

1. Tải bản **stable** (file `.zip`) tại https://nginx.org/en/download.html.
2. **Giải nén** vào `C:\nginx\` (đường dẫn không nên có dấu cách/tiếng Việt). nginx không có installer — chỉ là bộ file.
3. Chạy thử nhanh để xác nhận chạy được:
   ```powershell
   cd C:\nginx
   .\nginx.exe                 REM khởi động (chạy nền)
   curl http://127.0.0.1       REM thấy trang "Welcome to nginx!"
   .\nginx.exe -s stop         REM dừng lại
   ```
   Cấu hình thật + cài thành service làm ở **§7**.

### 2.5 — NSSM (trình tạo Windows Service)

1. Tải tại https://nssm.cc/download (gói `.zip`).
2. Giải nén, copy file **`win64\nssm.exe`** ra `C:\nssm\nssm.exe` cho dễ gọi.
3. **Thêm `C:\nssm` vào PATH hệ thống** để gõ `nssm` gọn ở mọi nơi (thay vì đường dẫn đầy đủ):
   - *Settings → System → About → Advanced system settings → Environment Variables → Path (System) → New →*
     `C:\nssm`
   - Mở **PowerShell mới** (PATH chỉ nạp lại ở cửa sổ mới), kiểm tra:
     ```powershell
     nssm version
     ```
   - Nếu chưa thêm PATH, mọi lệnh `nssm ...` phải gõ đầy đủ `C:\nssm\nssm.exe ...`.

### 2.6 — Lấy mã nguồn (máy build)

```powershell
git clone <URL_REPO> C:\src\mowia
```
Repo đã kèm Maven wrapper (`backend\mvnw.cmd`) nên **không cần cài Maven riêng**.

---

## 3. Bước 1 — Tạo database và user

PostgreSQL đã cài & chạy ở §2.2. Giờ tạo database `smtv_qc` và user `smtv` riêng cho ứng dụng.

1. Mở **SQL Shell (psql)** (Start menu → *SQL Shell (psql)*). Nhấn Enter qua các câu hỏi Server/
   Database/Port/Username để nhận mặc định, rồi nhập **mật khẩu superuser `postgres`** (đặt ở §2.2).
2. Tại dấu nhắc `postgres=#`, dán các lệnh (đổi mật khẩu mạnh cho user `smtv`):
   ```sql
   CREATE USER smtv WITH PASSWORD 'b6R891xsBS2LCDr4';
   CREATE DATABASE smtv_qc OWNER smtv ENCODING 'UTF8';
   GRANT ALL PRIVILEGES ON DATABASE smtv_qc TO smtv;
   ```
   > Thay cho psql, có thể dùng **pgAdmin 4** (giao diện): chuột phải *Login/Group Roles → Create →
   > Login/Group Role* để tạo user, rồi *Databases → Create → Database* để tạo `smtv_qc`.
3. **Kiểm tra user mới đăng nhập được** (xác nhận trước khi cấu hình backend):
   ```powershell
   psql -h 127.0.0.1 -U smtv -d smtv_qc -c "select current_user, current_database();"
   REM Nhập mật khẩu user smtv → phải in ra: smtv | smtv_qc
   ```

> **Không cần tạo bảng.** Flyway sẽ tự tạo toàn bộ schema khi backend khởi động lần đầu
> (`baseline-on-migrate: true`).

> **Lưu ý phiên bản:** dùng **PG16 hoặc PG17** đều được. Backend override Flyway lên 11.8.2
> (`flyway-database-postgresql`), áp đủ migration trên cả hai mà **không còn cảnh báo version**.
> Tránh PG18+ cho tới khi được kiểm chứng.

---

## 4. Bước 2 — Build hai sản phẩm (backend jar + frontend dist)

Có thể build ngay trên máy chủ, hoặc build trên máy dev rồi copy kết quả sang. Chạy ở thư mục gốc repo.

**Backend → file `.jar`:**

```powershell
cd backend
.\mvnw.cmd clean package
# Kết quả: backend\target\qc-dashboard-0.1.0-SNAPSHOT.jar
```

> **Build trên máy dev macOS (MacBook):** dùng wrapper `./mvnw` thay cho `mvnw.cmd`:
>
> ```bash
> cd backend
> ./mvnw clean package
> # Kết quả: backend/target/qc-dashboard-0.1.0-SNAPSHOT.jar
> ```
>
> - Báo `permission denied` → chạy `chmod +x mvnw` một lần.
> - Cần JDK 21 (`java -version`). Máy có nhiều JDK thì chỉ định rõ:
>   `JAVA_HOME=$(/usr/libexec/java_home -v 21) ./mvnw clean package`
> - File `.jar` build trên macOS chạy được trên Windows, chỉ cần copy sang máy chủ.

> **Thay đổi từ bản có ĐKMT MQTT (Giai đoạn 1):** lệnh build **không đổi**, không cần cài thêm công
> cụ nào. Chỉ khác: `pom.xml` thêm dependency `io.moquette:moquette-broker` (broker MQTT nhúng), nên
> **lần build đầu tiên phải có mạng** để Maven tải artifact mới về `~\.m2`; file `.jar` cũng to thêm
> vài MB. Broker **mặc định tắt** (`DKMT_MQTT_ENABLED` không set) nên jar mới chạy y hệt jar cũ —
> không mở cổng, không tạo thread. Build offline (`-o`) vẫn được sau khi `~\.m2` đã có đủ artifact.

**Frontend → thư mục tĩnh `dist/`:**

```powershell
cd frontend
npm ci
npm run build
# Kết quả: frontend\dist\  (index.html + assets/)
```

Tạo thư mục triển khai cố định, ví dụ `C:\smtv\`, rồi copy vào:

```
C:\smtv\app\qc-dashboard.jar      ← copy & đổi tên từ target\qc-dashboard-0.1.0-SNAPSHOT.jar
C:\smtv\web\                      ← copy toàn bộ nội dung frontend\dist\ vào đây
C:\smtv\attachments\             ← thư mục lưu file đính kèm (tạo rỗng)
C:\smtv\logs\                    ← thư mục log (tạo rỗng)
```

---

## 5. Bước 3 — Cấu hình backend bằng biến môi trường

Backend lấy **toàn bộ** thông tin DB và bí mật từ biến môi trường. Tạo file
`C:\smtv\app\env.cmd` để gom các biến này (NSSM sẽ nạp ở bước sau). Có thể copy
từ mẫu đầy đủ [`docs/env.cmd.example`](env.cmd.example) (gom cả §5 và §8) rồi
điền giá trị. Tối thiểu:

```bat
@echo off
rem ===== Profile =====
set SPRING_PROFILES_ACTIVE=prod

rem ===== Kết nối database =====
set SPRING_DATASOURCE_URL=jdbc:postgresql://127.0.0.1:5432/smtv_qc
set SPRING_DATASOURCE_USERNAME=smtv
set SPRING_DATASOURCE_PASSWORD=b6R891xsBS2LCDr4

rem ===== Bí mật JWT (BẮT BUỘC đổi — chuỗi ngẫu nhiên >= 32 ký tự) =====
set JWT_SECRET=QWERTYUIOPASDFGHJKLZXCVBNM1234567890abcdefABCDEFGH

rem ===== Cookie =====
rem Mặc định cookie refresh là Secure (chỉ gửi qua HTTPS).
rem Nếu chạy HTTP trong LAN nhà máy (không TLS) PHẢI đặt false, nếu không sẽ KHÔNG đăng nhập được.
set COOKIE_SECURE=false

rem ===== Thư mục lưu file đính kèm (đường dẫn tuyệt đối) =====
set SMTV_ATTACHMENTS_DIR=C:\smtv\attachments
```

**Các biến quan trọng cần biết:**

| Biến | Mặc định | Ghi chú |
|------|----------|---------|
| `SPRING_DATASOURCE_URL/USERNAME/PASSWORD` | *(không có)* | **Bắt buộc** — backend không có sẵn cấu hình DB trong production. |
| `JWT_SECRET` | chuỗi dev | **Bắt buộc đổi.** Tối thiểu 256-bit (≥ 32 ký tự). Đổi sẽ vô hiệu mọi phiên đang đăng nhập. |
| `COOKIE_SECURE` | `true` | Để `false` nếu phục vụ qua **HTTP** thuần. Để `true` nếu có HTTPS. |
| `SMTV_ATTACHMENTS_DIR` | `./var/attachments` | Đặt đường dẫn tuyệt đối để không phụ thuộc thư mục làm việc. |
| `SPRING_PROFILES_ACTIVE` | — | Đặt `prod` (nạp danh sách 8 thiết bị ĐKMT). |

Xem mục **§8 — Cấu hình nguồn dữ liệu ETL** cho các biến đường dẫn fileserver, OneDrive và mail.

---

## 6. Bước 4 — Chạy backend như Windows Service (NSSM)

Giải nén NSSM, mở **PowerShell quyền Administrator**:

```powershell
rem NSSM KHÔNG tự tạo thư mục log — tạo trước, nếu không service start xong log vẫn trống:
mkdir C:\smtv\logs 2>$null
C:\nssm\nssm.exe install SmtvBackend
```

Trong cửa sổ NSSM hiện ra, khai báo:

- **Application → Path:** `C:\Program Files\Eclipse Adoptium\jdk-21\bin\java.exe`
- **Application → Startup directory:** `C:\smtv\app`
- **Application → Arguments:** `-jar qc-dashboard.jar`
- **I/O tab:** Output/Error trỏ về `C:\smtv\logs\backend.out.log` và `backend.err.log`
- **Environment tab:** dán nội dung các biến từ `env.cmd` (mỗi dòng `TÊN=giá trị`)

Bấm **Install service**. ⚠️ Nút này **chỉ đăng ký** service, **KHÔNG tự chạy** — sau khi
cài xong phải **start tay** (nếu không `nssm status` sẽ báo `SERVICE_STOPPED`):

```powershell
nssm start SmtvBackend
nssm status SmtvBackend        # kỳ vọng: SERVICE_RUNNING
```

(hoặc mở `services.msc` → chuột phải **SmtvBackend** → **Start**.)

Hoặc làm hoàn toàn bằng dòng lệnh:

```powershell
nssm install SmtvBackend "C:\Program Files\Eclipse Adoptium\jdk-21\bin\java.exe" "-jar qc-dashboard.jar"
nssm set SmtvBackend AppDirectory C:\smtv\app
nssm set SmtvBackend AppStdout C:\smtv\logs\backend.out.log
nssm set SmtvBackend AppStderr C:\smtv\logs\backend.err.log
nssm set SmtvBackend Start SERVICE_AUTO_START
rem Nạp biến môi trường (mỗi cặp cách nhau bởi ký tự xuống dòng):
nssm set SmtvBackend AppEnvironmentExtra ^
  SPRING_PROFILES_ACTIVE=prod ^
  SPRING_DATASOURCE_URL=jdbc:postgresql://127.0.0.1:5432/smtv_qc ^
  SPRING_DATASOURCE_USERNAME=smtv ^
  SPRING_DATASOURCE_PASSWORD=... ^
  JWT_SECRET=... ^
  COOKIE_SECURE=false ^
  SMTV_ATTACHMENTS_DIR=C:\smtv\attachments

nssm start SmtvBackend
```

> **Tài khoản chạy service:** nếu ETL cần đọc thư mục chia sẻ `\\fileserver\...`, đặt service chạy
> dưới **tài khoản miền (domain account)** có quyền đọc các share đó (tab **Log on** trong
> `services.msc`, hoặc `nssm set SmtvBackend ObjectName <DOMAIN\user> <password>`). Tài khoản
> `LocalSystem` mặc định **không** truy cập được share mạng.

**Kiểm tra backend đã chạy:**

```powershell
curl http://127.0.0.1:8080/actuator/health
# Mong đợi: {"status":"UP"}
```

Theo dõi log khởi động trong `C:\smtv\logs\backend.out.log`, chờ dòng `Started DashboardApplication`.
Flyway sẽ chạy migration lần đầu tại đây.

> **Start xong lại `SERVICE_STOPPED` (app chết ngay khi khởi động):** xem `backend.err.log`;
> nếu file trống, chạy tay để bung lỗi ra màn hình —
> `cd C:\smtv\app; & "C:\Program Files\Eclipse Adoptium\jdk-21\bin\java.exe" -jar qc-dashboard.jar`.
> Lỗi hay gặp: PostgreSQL chưa chạy / sai `SPRING_DATASOURCE_*` / DB `smtv_qc` chưa tạo, hoặc Flyway
> validate fail do schema lệch.

---

## 7. Bước 5 — Cấu hình và chạy nginx

Giải nén nginx vào `C:\nginx\`. Sửa `C:\nginx\conf\nginx.conf`, thay khối `server` mặc định bằng:

```nginx
worker_processes  auto;
events { worker_connections 1024; }

http {
    include       mime.types;
    default_type  application/octet-stream;
    sendfile      on;
    client_max_body_size 220m;   # khớp giới hạn upload backend (multipart 220MB)

    server {
        listen 80;
        server_name _;

        # File tĩnh của React
        root   C:/smtv/web;
        index  index.html;

        # SPA: mọi route không phải file đều trả về index.html
        location / {
            try_files $uri $uri/ /index.html;
        }

        # Chuyển tiếp API sang backend Spring Boot
        location /api/ {
            proxy_pass         http://127.0.0.1:8080;
            proxy_http_version 1.1;
            proxy_set_header   Host              $host;
            proxy_set_header   X-Real-IP         $remote_addr;
            proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
            proxy_set_header   X-Forwarded-Proto $scheme;
            proxy_cookie_path  /  "/; HTTPOnly";
        }
    }
}
```

Kiểm tra cấu hình rồi cài nginx thành service:

```powershell
C:\nginx\nginx.exe -t                      # kiểm tra cú pháp
nssm install SmtvNginx C:\nginx\nginx.exe
nssm set SmtvNginx AppDirectory C:\nginx
nssm set SmtvNginx Start SERVICE_AUTO_START
nssm start SmtvNginx
```

> Sau khi sửa `nginx.conf`, nạp lại bằng `C:\nginx\nginx.exe -s reload` (không cần restart service).

### Đổi cổng frontend (khác 80)

Frontend gọi API bằng đường dẫn **tương đối `/api`** (cùng origin), nên **không phụ thuộc cổng** —
chỉ cần đổi dòng `listen` của nginx, **không** phải build lại frontend hay đụng backend:

```nginx
    server {
        listen 8090;          # đổi từ 80 sang cổng mong muốn
        server_name _;
        ...
        location /api/ {
            proxy_pass http://127.0.0.1:8080;   # GIỮ NGUYÊN — đây là cổng backend nội bộ, không phải cổng người dùng
            ...
        }
    }
```

Sau đó kiểm tra + nạp lại và mở firewall cho cổng mới:

```powershell
cd C:\nginx; .\nginx.exe -t; .\nginx.exe -s reload
New-NetFirewallRule -DisplayName "SMTV Web 8090" -Direction Inbound -LocalPort 8090 -Protocol TCP -Action Allow
```

Truy cập bằng `http://<IP-máy-chủ>:8090` (nhớ kèm `:8090`). Không cần đổi `COOKIE_SECURE` hay
`proxy_pass`. Chỉ khi bạn **cố tình** build frontend với `VITE_API_BASE_URL` là URL tuyệt đối có
cổng thì mới phải chỉnh lại giá trị đó.

---

## 8. Cấu hình nguồn dữ liệu ETL (Excel) và mail

ETL **bật mặc định** (`ETL_POLLING_ENABLED=true`). Mỗi nguồn (vertical) đọc một thư mục Excel.
Mặc định đã trỏ tới `\\fileserver\QC\...` (xem `application.yml`); **đổi cho khớp đường dẫn share
thật của nhà máy** bằng các biến môi trường dưới đây (thêm vào `env.cmd` / NSSM):

| Biến | Nguồn | Mặc định |
|------|-------|----------|
| `SMTV_IQC_ARRIVAL_FOLDER` | IQC — lịch hàng về | `\\fileserver\5.PUR\1.QC-PUR-PC\KET QUA KIEM TRA THANG` |
| `SMTV_IQC_MEAS_FOLDER` | IQC — kết quả đo nhập kho | `\\fileserver\QC\22. Kiểm tra đầu vào` |
| `SMTV_IQC_INITIAL_EVAL_FOLDER` | IQC — đánh giá ban đầu | `\\fileserver\QC\22. Kiểm tra đầu vào` |
| `SMTV_IPQC_FOLDER` / `SMTV_IPQC_RESULT_FOLDER` | IPQC — kế hoạch + kết quả đo công đoạn | `\\fileserver\QC\22. Kiểm tra đầu vào` |
| `SMTV_PH_FOLDER` | PH — kết quả đo PH | `\\fileserver\QC\22. Kiểm tra đầu vào` |
| `SMTV_MOLD_FOLDER` | Tuổi thọ khuôn | `\\fileserver\QC\MOLD` |
| `SMTV_CLAIM_FOLDER` | Khiếu nại + BTCL + khách hàng/NCC | `\\fileserver\QC\CLAIM` |
| `SMTV_OD_OQC_FOLDER` | OQC (qua OneDrive) | `OQC` |

> **OQC nằm trên OneDrive** (provider `ONEDRIVE`), các nguồn còn lại đọc trực tiếp **fileserver
> (LOCAL/UNC)**. Để dùng OneDrive cần khai báo app Microsoft Graph (xem mục bên dưới):
> `SMTV_GRAPH_TENANT_ID`, `SMTV_GRAPH_CLIENT_ID`, `SMTV_GRAPH_CLIENT_SECRET`, `SMTV_OD_DRIVE_ID`.
> Nếu chưa dùng OneDrive, cứ để trống — các nguồn LOCAL vẫn chạy bình thường.

**Chu kỳ quét** (giây): `ETL_POLL_INTERVAL_SECONDS` (mặc định 60 — nguồn đo liên tục) và
`ETL_SLOW_POLL_INTERVAL_SECONDS` (mặc định 300 — nguồn ít đổi: mold, claim/btcl).
Tắt toàn bộ ETL bằng `ETL_POLLING_ENABLED=false`.

### Microsoft Graph credentials (shared by mail + OneDrive ETL)

Graph auth is configured once under `smtv.graph.*`. Set `SMTV_GRAPH_AUTH_MODE` to
`app-only` (recommended) or `password` (ROPC — one M365 user account; requires an
MFA-exempt account and "Allow public client flows" enabled on the app registration).

| Env var | Mode | Notes |
|---|---|---|
| `SMTV_GRAPH_AUTH_MODE` | both | `app-only` (default) or `password` |
| `SMTV_GRAPH_TENANT_ID` | both | Entra tenant id |
| `SMTV_GRAPH_CLIENT_ID` | both | app registration (client) id |
| `SMTV_GRAPH_CLIENT_SECRET` | app-only | client secret |
| `SMTV_GRAPH_USERNAME` | password | the M365 mailbox/owner account |
| `SMTV_GRAPH_PASSWORD` | password | account password |

`SMTV_OD_DRIVE_ID` (target OneDrive drive) and `ALERT_MAIL_FROM` / `MAIL_PROVIDER`
are unchanged.

**Migration:** the old `SMTV_MAIL_TENANT_ID`/`SMTV_MAIL_CLIENT_ID`/`SMTV_MAIL_CLIENT_SECRET`
and `SMTV_OD_TENANT_ID`/`SMTV_OD_CLIENT_ID`/`SMTV_OD_CLIENT_SECRET` are removed —
replace them with the single `SMTV_GRAPH_*` set above.

#### Đăng ký App Microsoft Graph (Entra) — làm 1 lần

Cần quyền **admin của tenant M365**. Vào [Entra admin center](https://entra.microsoft.com)
→ **Identity → Applications → App registrations → + New registration**:

1. **Name:** ví dụ `SMTV-QC-Dashboard`. **Supported account types:** *Single tenant*. Bấm **Register**.
2. Ở trang **Overview**, copy 2 giá trị:
   - **Directory (tenant) ID** → `SMTV_GRAPH_TENANT_ID`
   - **Application (client) ID** → `SMTV_GRAPH_CLIENT_ID`
3. **API permissions → + Add a permission → Microsoft Graph → Application permissions** (KHÔNG
   phải *Delegated*), thêm theo nhu cầu rồi bấm **Add permissions**:
   - `Files.Read.All` — đọc OneDrive/SharePoint cho ETL OQC.
   - `Mail.Send` — gửi mail cảnh báo NG (nếu dùng `MAIL_PROVIDER=graph`).
   - `Sites.Read.All` — chỉ khi file OQC nằm trên **thư viện SharePoint** thay vì OneDrive cá nhân.
4. Vẫn ở màn API permissions, bấm **Grant admin consent for <tenant>** → xác nhận (cột **Status**
   phải chuyển sang ✅ *Granted*). Thiếu bước này Graph sẽ trả `403 Authorization_RequestDenied`.
5. **Certificates & secrets → + New client secret** → đặt hạn → **Add**. Copy ngay cột **Value**
   (chỉ hiện 1 lần) → `SMTV_GRAPH_CLIENT_SECRET`. Nhớ lịch gia hạn trước khi secret hết hạn.

> Nếu chạy chế độ `password` (ROPC) thay vì `app-only`: vào **Authentication → Advanced settings**
> bật **Allow public client flows = Yes**, và dùng một tài khoản M365 được miễn MFA cho
> `SMTV_GRAPH_USERNAME` / `SMTV_GRAPH_PASSWORD`.

#### Lấy `SMTV_OD_DRIVE_ID`

App-only không có `/me/drive` nên phải chỉ đích danh drive chứa thư mục OQC. App **không**
tự resolve — bắt buộc khai báo `SMTV_OD_DRIVE_ID` tường minh. Lấy id (đã đăng ký app + grant
consent ở trên) bằng [Graph Explorer](https://developer.microsoft.com/graph/graph-explorer)
hoặc `curl` với access token scope `.default`:

- **OneDrive của một user** (thường gặp — file OQC nằm trong OneDrive của 1 nhân viên QC):

  ```
  GET https://graph.microsoft.com/v1.0/users/{user-principal-name}/drive?$select=id
  ```

- **Thư viện tài liệu SharePoint:** tìm site rồi liệt kê drive:

  ```
  GET https://graph.microsoft.com/v1.0/sites/{hostname}:/sites/{site-name}?$select=id
  GET https://graph.microsoft.com/v1.0/sites/{site-id}/drives?$select=id,name
  ```

Trường `id` trả về có dạng `b!ahiRlvVwu0KB...` — đó chính là giá trị `SMTV_OD_DRIVE_ID`.
`SMTV_OD_OQC_FOLDER` là đường dẫn thư mục **bên trong** drive đó (mặc định `OQC`).

**Mail cảnh báo NG** (tùy chọn):

```bat
rem SMTP thường (relay nội bộ):
set MAIL_PROVIDER=smtp
set SMTP_HOST=...
set SMTP_PORT=25
set ALERT_MAIL_FROM=qc-noreply@smtv.local

rem HOẶC Microsoft 365 qua Graph (M365 thường tắt SMTP basic-auth):
set MAIL_PROVIDER=graph
set SMTV_GRAPH_AUTH_MODE=app-only
set SMTV_GRAPH_TENANT_ID=...
set SMTV_GRAPH_CLIENT_ID=...
set SMTV_GRAPH_CLIENT_SECRET=...
set ALERT_MAIL_FROM=mot-hop-thu-that@congty.com
```

**ĐKMT (Kizai IoT — nhiệt độ/độ ẩm):** mặc định tắt. Bật khi cần:

```bat
set KIZA_POLLING_ENABLED=true
set KIZA_BASE_URL=https://<kiza-host>
set KIZA_USERNAME=...
set KIZA_PASSWORD=...
rem 8 thiết bị: cung cấp UUID từng cảm biến qua KIZA_DEV_1 .. KIZA_DEV_8 (profile prod đã định nghĩa sẵn vị trí)
set KIZA_DEV_1=...
```

**ĐKMT MQTT (Giai đoạn 1 — broker nhúng, KIZA push thay vì mình poll HTTP):** mặc định tắt. Bật khi
cần quan sát định dạng payload thật của KIZA (chưa parse — chỉ ghi log, xem §9b):

```bat
set DKMT_MQTT_ENABLED=true
set DKMT_MQTT_HOST=0.0.0.0
set DKMT_MQTT_PORT=1883
set DKMT_MQTT_USERNAME=...
set DKMT_MQTT_PASSWORD=...
```

> **Broker hỏng KHÔNG làm sập backend.** Nếu cổng 1883 đã bị tiến trình khác chiếm (hoặc broker lỗi
> khi dựng), backend vẫn khởi động và phục vụ bình thường — chỉ ĐKMT MQTT là không nhận được dữ liệu.
> Dấu hiệu trong `C:\smtv\logs\backend.out.log`:
> `ERROR ... MqttBrokerServer : MQTT broker ĐKMT KHÔNG khởi động được trên 0.0.0.0:1883 ...`
> Xử lý: tìm tiến trình chiếm cổng (`netstat -ano | findstr :1883`), gỡ nó, rồi **restart service**
> (`nssm restart SmtvBackend`) — broker chỉ dựng lúc khởi động, không tự thử lại.
>
> Cần mở firewall cổng **1883** (xem §9). Payload thô ghi ra `logs/mqtt-ingest.log` — đường dẫn
> **tương đối theo `AppDirectory` của service** (`C:\smtv\app`), nên thực tế nằm ở
> `C:\smtv\app\logs\mqtt-ingest.log`, **khác** thư mục `C:\smtv\logs\` chứa `backend.out.log`/
> `backend.err.log`. Theo dõi lúc setup bằng PowerShell:
> `Get-Content C:\smtv\app\logs\mqtt-ingest.log -Wait -Tail 20`.

---

## 9. Bước 6 — Firewall và truy cập

```powershell
# Mở cổng 80 cho người dùng trong mạng nhà máy
netsh advfirewall firewall add rule name="SMTV Web 80" dir=in action=allow protocol=TCP localport=80
```

Cổng **8080** (backend) và **5432** (DB) **không cần** mở ra ngoài — chỉ truy cập nội bộ qua nginx.

> **ĐKMT MQTT** (chỉ khi `DKMT_MQTT_ENABLED=true` — xem §8): KIZA kết nối thẳng vào backend qua
> MQTT nên cổng **1883** phải mở ra LAN nhà máy (không mở ra Internet):
> ```powershell
> New-NetFirewallRule -DisplayName "SMTV MQTT 1883" -Direction Inbound -LocalPort 1883 -Protocol TCP -Action Allow
> ```

Mở trình duyệt: `http://<địa-chỉ-IP-máy-chủ>/`

**Đăng nhập lần đầu:** tài khoản `admin` / `admin123`. **Nên đổi ngay sang mật khẩu mạnh** (menu
người dùng → đổi mật khẩu) và lưu lại.

---

## 9b. Kiểm chứng polling & dashboard có dữ liệu

> **Quan trọng:** ở profile `prod` **không có dữ liệu mẫu (fixture)** — các bộ nạp fixture chỉ chạy
> ở profile `dev`. **Toàn bộ dữ liệu dashboard đến từ polling.** Sau khi backend khởi động, các tile
> sẽ **trống** cho tới khi chu kỳ poll đầu tiên đọc được file Excel thật (nhanh: ~60s, chậm: ~300s).
> Trống lúc mới chạy là **bình thường** — hãy kiểm theo các bước dưới.

**1. Backend đã lên và migration xong:**
```powershell
curl http://127.0.0.1:8080/actuator/health      REM {"status":"UP"}
```
Trong `C:\smtv\logs\backend.out.log`: có `Started DashboardApplication`, và Flyway log
`Successfully applied N migrations` (lần đầu) / `Schema ... is up to date` (lần sau).

**2. Service đọc được thư mục chia sẻ** — tự thân tài khoản chạy service phải mở được share. Đăng
nhập Windows **bằng đúng tài khoản domain đã gán cho service** rồi thử:
```powershell
dir "\\fileserver\QC\22. Kiểm tra đầu vào"      REM phải liệt kê được, không báo Access denied
```

**3. Polling đã chạy và nạp dữ liệu** — tìm trong log backend các dòng của ETL:
```powershell
Select-String -Path C:\smtv\logs\backend.out.log -Pattern "Polling|EtlRun|ingest|upsert" | Select-Object -Last 30
```
Hoặc kiểm trực tiếp DB — bảng nhật ký ETL và một bảng dữ liệu bất kỳ phải có dòng:
```powershell
psql -h 127.0.0.1 -U smtv -d smtv_qc -c "select parser_type, status, row_count, started_at from etl_run_logs order by started_at desc limit 10;"
psql -h 127.0.0.1 -U smtv -d smtv_qc -c "select count(*) from iqc_lots;"
```
> Nếu `etl_run_logs` trống sau vài phút: kiểm `ETL_POLLING_ENABLED` (phải là `true`/không đặt ở prod),
> các biến `SMTV_*_FOLDER` đúng đường dẫn thật, và tài khoản service đọc được share (bước 2).
> Nếu có dòng `status=FAILED`: xem cột lỗi / log để biết file/sheet nào parse lỗi.

**4. Dashboard hiển thị dữ liệu:** mở `http://<IP-máy-chủ>/`, đăng nhập, các tile đã có số liệu.

> **OQC nằm trên OneDrive:** tile OQC chỉ có dữ liệu khi đã khai báo app Graph (§8). Chưa cấu hình
> OneDrive thì OQC sẽ trống, các vertical đọc fileserver (IQC/IPQC/PH/Mold/Claim/BTCL) vẫn chạy.

---

## 10. Vận hành & bảo trì

**Cập nhật phiên bản mới:**

```powershell
nssm stop SmtvBackend
# copy đè qc-dashboard.jar mới vào C:\smtv\app
# copy đè nội dung dist/ mới vào C:\smtv\web
nssm start SmtvBackend
C:\nginx\nginx.exe -s reload
```

Flyway tự chạy migration mới khi backend khởi động lại — không cần thao tác DB thủ công.

**Sao lưu database (đặt lịch hằng ngày qua Task Scheduler):**

```powershell
REM đổi 16 → 17 nếu cài PG17
& "C:\Program Files\PostgreSQL\16\bin\pg_dump.exe" -U smtv -d smtv_qc -F c -f C:\smtv\backups\smtv_qc_%date%.dump
```

**Xem log / chẩn đoán:**

- Backend: `C:\smtv\logs\backend.out.log` và `backend.err.log`
- nginx: `C:\nginx\logs\access.log`, `error.log`
- Trạng thái service: `services.msc` (hoặc `nssm status SmtvBackend`)
- Sức khỏe backend: `curl http://127.0.0.1:8080/actuator/health`

---

## 11. Xử lý sự cố thường gặp

| Triệu chứng | Nguyên nhân & cách xử lý |
|-------------|--------------------------|
| Đăng nhập được nhưng **bị đá ra lại ngay** | Chạy HTTP nhưng `COOKIE_SECURE=true` → cookie refresh không gửi. Đặt `COOKIE_SECURE=false` (hoặc bật HTTPS). |
| Backend **không khởi động**, log báo lỗi datasource | Sai/thiếu `SPRING_DATASOURCE_*`, DB chưa chạy, hoặc sai mật khẩu user `smtv`. |
| Log Flyway **checksum mismatch** | Một migration đã chạy bị sửa nội dung. Không sửa file migration cũ; nếu DB còn trống có thể drop & tạo lại schema. |
| **`/api` trả 404 / trang trắng** | nginx chưa proxy đúng — kiểm tra khối `location /api/` và backend đang `UP` ở :8080. |
| ETL **không nạp dữ liệu** | Service chạy bằng `LocalSystem` (không thấy share mạng). Đổi sang tài khoản miền có quyền đọc `\\fileserver`; kiểm tra biến `SMTV_*_FOLDER` đúng đường dẫn thật. |
| **Upload file lỗi 413** | Tăng/kiểm tra `client_max_body_size` của nginx (đặt 220m, khớp giới hạn backend). |
| Service không tự chạy sau khi khởi động lại Windows | `nssm set <Service> Start SERVICE_AUTO_START`. |

---

## Tóm tắt checklist triển khai

- [ ] Cài JDK 21, PostgreSQL 16/17, nginx, NSSM
- [ ] Tạo DB `smtv_qc` + user `smtv`
- [ ] Build `qc-dashboard.jar` và `dist/`, copy vào `C:\smtv\`
- [ ] Đặt biến môi trường (DB, `JWT_SECRET`, `COOKIE_SECURE`, đường dẫn ETL)
- [ ] Cài & chạy service `SmtvBackend` (NSSM, đúng tài khoản đọc được fileserver)
- [ ] Cấu hình & chạy service `SmtvNginx`
- [ ] Mở firewall cổng 80
- [ ] Đăng nhập `admin/admin123`, đổi mật khẩu
- [ ] Đặt lịch backup `pg_dump` hằng ngày
