# AGENTS.md — Quy tắc làm việc cho AI & Lập trình viên (VUTECH Teacher AI)

> Tài liệu chi tiết đầy đủ xem tại `docs/PROJECT_HANDOFF.md` và `docs/DB_SETUP_GUIDE.md`.

## 1. Quy tắc Git & Môi trường Deploy (BẮT BUỘC TUÂN THỦ)

- **CHỈ làm việc, commit và push trên nhánh `dev`.**
- **TUYỆT ĐỐI KHÔNG** commit, merge hay deploy lên nhánh `main` (trang chính thức) trừ khi người dùng yêu cầu rõ ràng bằng văn bản (*"đưa lên trang chính"* / *"merge lên main"*).
- **Nhánh sao lưu bản gốc cũ:** `backup/main-v1` (commit `c309903`, đã đẩy lên `origin` và `authorscap`).
- **Trang Test (tự động deploy từ nhánh `dev`, công khai không yêu cầu login Vercel):** `https://vutech-teacher-test.vercel.app` (tự động gắn nhãn `TEST · dev` và `[TEST]` qua `src/utils/envBadge.ts`).
- **Trang Chính thức (tự động deploy từ nhánh `main`):** `https://baigiang.vutech.edu.vn` và `https://vutech-teacher.vercel.app`.
- **GitHub Repo:** `https://github.com/worker38/Vutech_Teacher.git` (và mirror `authorscap`: `https://github.com/authorsCAP/Vutech_Teacher.git`).
- **Vercel Project:** `vutech-teacher` (Vercel Hobby Free — không tạo project trùng, không thêm dịch vụ trả phí, giữ tổng số Serverless Functions trong `api/` ≤ 12).

## 2. Kiến trúc Nền tảng Hiện hành (V2 — CSDL PostgreSQL + Xác thực + 6 Agents Vòng kín)

1. **CSDL PostgreSQL chuẩn 9 bảng (Zero Vendor Lock-in — 1 Mã nguồn · 2 Môi trường):**
   - Schema chuẩn tại `sql/001_vutech_db_schema.sql` và tầng truy cập `lib/vutechDb.js` (`users`, `plo_sets`, `lesson_templates`, `courses`, `course_schedules`, `lesson_inputs`, `lessons_materials`, `quality_audit_runs`, `approved_versions`).
   - **Thử nghiệm & Production hiện tại:** Kết nối **Neon Serverless Postgres Free** qua biến `DATABASE_URL` trên Vercel (`preview`, `development`, `production`).
   - **Chuyển lên Server nhà trường VUTECH:** Dùng sẵn `Dockerfile`, `docker-compose.yml`, `server.ts` và công cụ CLI `scripts/db-cli.mjs` (`npm run db:status`, `db:init`, `db:export`, `db:import`, `db:reset-password`) — giữ nguyên 100% mã nguồn & mật khẩu người dùng.
2. **Đăng nhập Tài khoản Giảng viên thật (Email + Mật khẩu, KHÔNG dùng Firebase Popup):**
   - Động cơ xác thực zero-dependency `lib/authEngine.js` (`crypto.scryptSync` + salt ngẫu nhiên, Cookie phiên `HttpOnly` ký HMAC-SHA256, chống dò mật khẩu 10 lần/15 phút, hỗ trợ nhận lại dữ liệu tài khoản cũ chưa đặt mật khẩu).
   - 1 endpoint hợp nhất `api/auth.js` (và tương đương trong `server.ts`); `api/db/workspace.js` **bắt buộc xác thực từ Cookie phiên đã ký** và khóa đọc/ghi strictly theo `email` của tài khoản đang đăng nhập.
   - Hỗ trợ **Đổi mật khẩu** (`ChangePasswordModal.tsx`) và lệnh quản trị đặt lại mật khẩu khi quên (`npm run db:reset-password -- <email> <mat_khau_moi>`).
3. **Không gian làm việc 3 cột kéo thả linh hoạt** (`LeftResourcePanel`, `CenterWorkbench`, `RightMaterialsPanel`):
   - **Tầng 1:** Thư viện nhiều bộ Chuẩn đầu ra PLO & nhiều Mẫu bài giảng chuẩn VUTECH (`.docx` tải lên giữ `originalDocxBase64` + khóa 100% đề mục gốc qua `enforceTemplateLockOnBlocks` / `verifyTemplateStructureFidelity`, hoặc AI tự thiết kế mẫu).
   - **Tầng 2:** Danh mục Học phần (đề cương CLO/chương) + **Lịch trình giảng dạy thông minh** (`ScheduleBuilderModal`, `scheduleEngine.ts`, `vietnameseCalendar.ts` — Lý thuyết & Thực hành 4h/ca, tự trừ ngày lễ VN gồm 3 tuần Tết Âm lịch, Giỗ Tổ 10/3 ÂL, 30/4, 1/5, 2/9, 20/11, 24/11, không cộng đúp giờ dòng Chương, xuất ngược đúng file mẫu `.docx`/`.xlsx`/`.csv`).
   - **Tầng 3:** Giáo trình chính, nhiều tài liệu tham khảo, kịch bản giảng viên lưu bền vững theo từng bài (`lessonInputs`), mở lại bài đã lưu ngay (`✓ [Đã lưu]` không chạy lại AI), cấu hình vòng lặp kiểm định (`targetRubricScore` & `maxAutoLoops` mặc định `1`).
4. **6 AI Agents kiểm định vòng kín (tối ưu 5–6 lượt API/bài cho Gemini Free Key):**
   - **Agent 1 (`0 API`):** Pre-flight & khóa cấu trúc mẫu Tầng 1.
   - **Agent 2 (`1 API`):** Ánh xạ PLO–CLO–Bloom & chia nhịp 15–20'.
   - **Agent 3 (`1 API`):** Chân dung SV (Empathize), rào cản nhận thức & Khối tri thức nguyên tử KB → dừng tại **Cổng 1** cho GV duyệt.
   - **Agent 4 (`1 API`):** Toàn văn 3C (Context–Content–Call to Action, 350–650 từ/mục) khóa mẫu.
   - **Agent 5 (`1 API`):** ≥6 câu trắc nghiệm Bloom kèm giải thích từng đáp án (`optionFeedback`), tự luận & Flashcards.
   - **Cổng 3 (`0 API` — `qualityGateEngine.ts`):** Tự vá hình thức + đối soát 12 quy tắc cứng + Failure Router sửa trúng đích + Monotonic Best-Guard.
   - **Agent 6 (`1 API`):** Chấm Rubric 7 tiêu chí (28đ) có khóa trần điểm theo bằng chứng (`applyEvidenceCeilingToRubric`), lập kết luận & đề xuất khắc phục.
5. **Theo dõi Tiến trình trực tiếp (Phân vùng màu) & Báo cáo AI Check trực diện:**
   - `WorkflowProgressTracker.tsx` + `workflowProgress.ts`: Thanh 5 giai đoạn có màu nền riêng tự đổi theo trạng thái, bước đang chạy tô đậm tương phản cao, đồng hồ đếm giây, bộ đếm lượt API, nút **Dừng ngay** (`AbortController` trong `geminiService.ts`) và Nhật ký nền tối theo thời gian thực.
   - `QualityCheckReportCard.tsx`: Hiển thị ngay kết luận Đạt/Chưa đạt, nhận xét AI, 4 thẻ chỉ số (Rubric 28đ, Cổng 3 12 luật, Slide QA 5 tiêu chí, Lịch sử vòng Check), đề xuất AI có nút **`+ Đưa vào ô sửa`**, nút **`AI Check lại (1 API)`**, nút **`Tự sửa 1 vòng đạt chuẩn`** và nút **`Tải trọn bộ (.zip)` (0 API)**.
6. **Slide Đồ họa 16:9, Sửa nhanh Slide & Bộ Hồ sơ Giảng dạy:**
   - `slideDeckExporter.ts` + `slideDeckQuality.ts` + `SlideDeckPreview.tsx`: 8 bố cục đồ họa vector, 3 bảng màu, cỡ chữ thích ứng, Slide QA (5 tiêu chí), nút **Dựng nhanh (0 API)** và **Sửa nhanh trực tiếp từng Slide (0 API)**.
   - `dossierExporters.ts`: Xuất 1 chạm Ngân hàng câu hỏi `.docx`, Phiếu bài tập SV `.docx`, Biên bản kiểm định `.docx`, Google Forms Quiz `.js`, Content JSON v3.0, Hồ sơ tùy chọn bằng AI `.docx` và **Trọn bộ 7 tệp buổi dạy `.zip` (0 API)**.
7. **Gemini API Key cá nhân & Tối ưu nhẹ cho Vercel Hobby Free:**
   - API Key lưu cục bộ (`localStorage`), gọi trực tiếp Google Gemini REST API từ trình duyệt (giãn nhịp RPM, backoff 429, failover model, fallback `/api/gemini/generate` khi bị CORS). Tuyệt đối không hardcode API Key.
   - Giữ `IndexedDB` ở `DB_VERSION = 2` (`src/utils/storage.ts`, debounce 600ms).
   - Mọi thư viện nặng (`docx`, `pptxgenjs`, `jspdf`, `xlsx`, `jszip`, `pdfjs-dist`, `mammoth`), 3 panel chính và 3 modal chuyên sâu phải giữ `lazy-load` (`import()`).
   - Không commit các file nén `*.zip` hoặc tài liệu báo cáo `.docx`/`.pdf` tạm ngoài thư mục mã nguồn.

## 3. Quy chuẩn Giao diện (UI/UX)

- Gọn gàng, phân tách màu sắc rõ giữa các vùng chức năng, rõ chữ, thao tác mượt mà; placeholder tự ẩn khi bấm chuột vào ô (`src/index.css`: `input:focus::placeholder, textarea:focus::placeholder { opacity: 0; }`).

## 4. Kiểm tra bắt buộc trước khi push `dev`

```powershell
npm run lint
npm test
npm run build
```

Cả 3 lệnh phải qua sạch 0 lỗi trước khi `git push origin dev`.
