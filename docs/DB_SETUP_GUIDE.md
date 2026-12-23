# Hướng dẫn Kết nối CSDL PostgreSQL (Thử nghiệm Cloud Free ↔ Server Nhà trường VUTECH)

Hệ thống **VUTECH Teacher AI** dùng **01 bộ mã nguồn duy nhất** kết nối **PostgreSQL chuẩn** qua biến môi trường `DATABASE_URL` (không khóa vào nhà cung cấp). Toàn bộ dữ liệu được tách thành 8 nhóm bảng quan hệ định nghĩa tại `sql/001_vutech_db_schema.sql` và tự động khởi tạo ở lần kết nối đầu tiên:

- `users`: tài khoản giảng viên (phân tách kho cá nhân theo email)
- `plo_sets`: thư viện **nhiều bộ chuẩn đầu ra PLO** (chọn lại theo ngành, không ghi đè)
- `lesson_templates`: thư viện **nhiều mẫu bài giảng** (.docx Lý thuyết/Thực hành/AI)
- `courses` & `course_schedules`: danh mục học phần, đề cương CLO, giáo trình chính & lịch giảng dạy
- `lesson_inputs`: tài liệu tham khảo & kịch bản/ý tưởng giảng viên theo từng bài học (không mất khi F5)
- `lessons_materials`, `quality_audit_runs`, `approved_versions`: kho bài giảng, lịch sử kiểm định & các phiên bản bất biến `V.1`, `V.2`, `V.3`

---

## Cách 1: Thử nghiệm Miễn phí trên Vercel (với Supabase Free hoặc Neon Free)

1. Tạo 1 dự án PostgreSQL miễn phí tại **Supabase** (`https://supabase.com` — 500MB free) hoặc **Neon** (`https://neon.tech` — 512MB free).
2. Sao chép chuỗi kết nối PostgreSQL (`Connection string` / `URI`).
   - Với Supabase: ưu tiên chọn **Transaction/Session Pooler** (cổng `6543` hoặc `5432`) và giữ `?sslmode=require`.
3. Vào **Vercel Dashboard → Project `vutech-teacher` → Settings → Environment Variables**, thêm biến:
   - **Key:** `DATABASE_URL`
   - **Value:** `<dán chuỗi PostgreSQL vừa copy>`
   - Chọn môi trường `Preview` (cho trang test `vutech-teacher-test.vercel.app`) và/hoặc `Production`.
4. Redeploy nhánh `dev` → Góc trên bên phải ứng dụng tự chuyển sang nhãn xanh **`CSDL Server`**. Toàn bộ PLO, Mẫu, Học phần, Lịch dạy và Bài giảng sẽ tự động đồng bộ đa máy tính theo email giảng viên!

> **Chế độ dự phòng tự động:** Nếu chưa cấu hình `DATABASE_URL`, ứng dụng vẫn hoạt động mượt mà với **CSDL Cục bộ (IndexedDB đa danh mục)** — vẫn lưu nhiều bộ PLO, nhiều Mẫu, ý tưởng từng bài và mở lại bài đã tạo không cần chạy lại AI.

---

## Cách 2: Cài đặt Toàn bộ lên Server Nhà trường VUTECH (Chịu tải chính thức)

1. Trên máy chủ trường (Linux/Windows Server đã cài Docker & Docker Compose), tải mã nguồn repo về:
   ```bash
   git clone https://github.com/worker38/Vutech_Teacher.git
   cd Vutech_Teacher
   ```
2. (Tùy chọn) Tạo tệp `.env` từ `.env.example` và đặt mật khẩu mạnh cho `POSTGRES_PASSWORD`.
3. Khởi chạy trọn bộ **Web App + PostgreSQL 16** chỉ bằng 1 lệnh:
   ```bash
   docker compose up -d --build
   ```
4. Trỏ Nginx/Reverse Proxy SSL của trường (`https://baigiang.vutech.edu.vn`) về cổng `3000`.

### Chuyển nguyên vẹn dữ liệu từ bản thử nghiệm Neon sang Server trường (0% mất dữ liệu)

#### Cách nhanh nhất (dùng lệnh tích hợp sẵn — không cần cài `pg_dump`):
```bash
# Bước 1: Xuất toàn bộ 9 bảng từ Neon Free ra 1 tệp JSON chuẩn
npm run db:export

# Bước 2: Copy tệp dump sang Server nhà trường (đã cấu hình DATABASE_URL của trường trong .env)
npm run db:import -- vutech-postgres-dump-YYYY-MM-DD.json

# Bước 3: Kiểm tra số lượng bản ghi của đủ 9 bảng trên Server trường
npm run db:status
```

#### Hoặc dùng lệnh PostgreSQL chuẩn (`pg_dump` / `pg_restore`):
```bash
# Bước 1: Xuất toàn bộ dữ liệu thử nghiệm từ Neon / Supabase Free
pg_dump "<CHUOI_DATABASE_URL_FREE>" --no-owner --no-acl -Fc -f vutech_backup.dump

# Bước 2: Nhập nguyên vẹn vào PostgreSQL nội bộ trên Server trường
docker cp vutech_backup.dump vutech-teacher-postgres:/tmp/vutech_backup.dump
docker exec vutech-teacher-postgres pg_restore -U vutech -d vutech_teacher --clean --if-exists /tmp/vutech_backup.dump
```
