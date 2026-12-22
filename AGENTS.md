# AGENTS.md — Quy tắc làm việc cho AI & Lập trình viên (VUTECH Teacher AI)

> Tài liệu chi tiết đầy đủ xem tại `docs/PROJECT_HANDOFF.md`.

## 1. Quy tắc Git & Môi trường Deploy (BẮT BUỘC TUÂN THỦ)

- **CHỈ làm việc, commit và push trên nhánh `dev`.**
- **TUYỆT ĐỐI KHÔNG** commit, merge hay deploy lên nhánh `main` (trang chính thức) trừ khi người dùng yêu cầu rõ ràng bằng văn bản (*"đưa lên trang chính"* / *"merge lên main"*).
- **Trang Test (tự động deploy từ nhánh `dev`, công khai không yêu cầu login Vercel):** `https://vutech-teacher-test.vercel.app` (tự động gắn nhãn `TEST · dev` và `[TEST]` qua `src/utils/envBadge.ts`).
- **Trang Chính thức (tự động deploy từ nhánh `main`):** `https://baigiang.vutech.edu.vn` và `https://vutech-teacher.vercel.app`.
- **GitHub Repo:** `https://github.com/worker38/Vutech_Teacher.git`
- **Vercel Project:** `vutech-teacher` (Vercel Hobby Free — không tạo project trùng, không thêm dịch vụ trả phí).

## 2. Kiến trúc Nền tảng Hiện hành (Đồng bộ từ Google AI Studio `VUTECH_TEACHER`)

1. **Một không gian làm việc 3 cột kéo thả linh hoạt** (`LeftResourcePanel`, `CenterWorkbench`, `RightMaterialsPanel` với thanh chia cột kéo thả lưu `localStorage`):
   - **Tầng 1:** Danh mục Chuẩn đầu ra PLO & Mẫu bài giảng chuẩn VUTECH (`.docx` tải lên giữ nguyên `originalDocxBase64` + khóa 100% đề mục gốc qua `enforceTemplateLockOnBlocks` / `verifyTemplateStructureFidelity`, hoặc AI tự thiết kế mẫu).
   - **Tầng 2:** Học phần giảng dạy (đề cương CLO/chương) + **Xây dựng Lịch trình giảng dạy thông minh** (`ScheduleBuilderModal`, `scheduleEngine.ts`, `vietnameseCalendar.ts` — hỗ trợ Lý thuyết & Thực hành 4h/ca, tự loại trừ ngày lễ Việt Nam gồm 3 tuần Tết Âm lịch, Giỗ Tổ 10/03 ÂL, 30/04, 01/05, 02/09, 20/11, 24/11, không cộng đúp giờ dòng tiêu đề Chương, xuất ngược đúng file mẫu `.docx`/`.xlsx`/`.csv`).
   - **Tầng 3:** Giáo trình chính, nhiều tài liệu tham khảo, kịch bản/ý tưởng giảng viên, tùy chọn kiến thức chuẩn → chạy **6 AI Agents khóa cấu trúc mẫu** + Cổng duyệt 1.
2. **Xem đọc, Hỏi/Đọc/Kiểm/Sửa & Đóng băng Phiên bản Xuất bản (`V.1`, `V.2`, `V.3`):**
   - `LessonReadViewModal`: xem toàn văn sạch theo định dạng `.docx`, `.pptx`, `.mp3`, `.mp4`.
   - `LessonRefineModal`: kiểm định AI 5 hạng mục + Quick Fixes, sửa theo phạm vi (toàn bài / khối cụ thể / đoạn bôi đen), sửa tay, so sánh Trước/Sau (diff), Hoàn tác (Undo), lưu nháp và duyệt xuất bản thành các bản bất biến `V.1`, `V.2`, `V.3` riêng từng định dạng.
3. **Đăng nhập trực tiếp Giảng viên (KHÔNG dùng Firebase Popup):**
   - Dùng `src/services/authService.ts` + `src/components/AuthGateScreen.tsx` lưu phiên cục bộ trình duyệt để tránh hoàn toàn lỗi `auth/unauthorized-domain` trên `baigiang.vutech.edu.vn` và `vutech-teacher-test.vercel.app`.
4. **Dùng Gemini API Key cá nhân của giảng viên:**
   - Lưu cục bộ (`localStorage`), hướng dẫn 4 bước lấy key miễn phí trong `ApiKeyModal.tsx`.
   - Gọi **trực tiếp Google Gemini REST API từ trình duyệt** (có tự động chuyển đổi model dự phòng khi gặp 503/429 và chỉ fallback `/api/*` khi mạng nội bộ/CORS chặn) để tránh timeout 10s và tối ưu quota Vercel Hobby Free. Tuyệt đối không hardcode API Key.
5. **Tối ưu nhẹ cho Vercel Hobby Free:**
   - Giữ `IndexedDB` ở `DB_VERSION = 2` (`src/utils/storage.ts`, debounce 600ms) để không gây `VersionError` trên trình duyệt cũ.
   - Mọi thư viện nặng (`docx`, `pptxgenjs`, `jspdf`, `xlsx`, `jszip`, `pdfjs-dist`, `mammoth`), 3 panel chính và 3 modal chuyên sâu (`ScheduleBuilderModal`, `LessonReadViewModal`, `LessonRefineModal`) phải giữ `lazy-load` (`import()`).
   - Không commit các file nén `*.zip` (đã thêm vào `.gitignore`).

## 3. Quy chuẩn Giao diện (UI/UX)

- Gọn gàng, rõ chữ, thao tác mượt mà; placeholder tự ẩn khi bấm chuột vào ô (`src/index.css`: `input:focus::placeholder, textarea:focus::placeholder { opacity: 0; }`).

## 4. Kiểm tra bắt buộc trước khi push `dev`

```powershell
npm run lint
npm test
npm run build
```

Cả 3 lệnh phải qua sạch 0 lỗi trước khi `git push origin dev`.
