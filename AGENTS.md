# AGENTS.md — Quy tắc làm việc cho AI & Lập trình viên (VUTECH Teacher AI)

> Tài liệu chi tiết đầy đủ xem tại `docs/PROJECT_HANDOFF.md`.

## 1. Quy tắc Git & Môi trường Deploy (BẮT BUỘC TUÂN THỦ)

- **CHỈ làm việc, commit và push trên nhánh `dev`.**
- **TUYỆT ĐỐI KHÔNG** commit, merge hay deploy lên nhánh `main` (trang chính thức) trừ khi người dùng yêu cầu rõ ràng bằng văn bản (*"đưa lên trang chính"* / *"merge lên main"*).
- **Trang Test (tự động deploy từ nhánh `dev`):** `https://vutech-teacher-test.vercel.app` (tự động gắn nhãn `TEST · dev` và `[TEST]` qua `src/utils/envBadge.ts`).
- **Trang Chính thức (tự động deploy từ nhánh `main` — giữ nguyên):** `https://baigiang.vutech.edu.vn` và `https://vutech-teacher.vercel.app`.
- **GitHub Repo:** `https://github.com/worker38/Vutech_Teacher.git`
- **Vercel Project:** `vutech-teacher` (Vercel Hobby Free — không tạo project trùng, không thêm dịch vụ trả phí).

## 2. Nguyên tắc nghiệp vụ & Kiến trúc

1. **Một quy trình 3 cột hợp nhất duy nhất** — KHÔNG tách thêm tab/app riêng song song như "Xây dựng bài giảng OBE" trên thanh tiêu đề.
2. **Mẫu 3 (CTĐT – PLO) và Mẫu 4 (Đề cương học phần – CLO) là BẮT BUỘC giảng viên tải tệp lên** (`.pdf`, `.docx`, `.txt`) ở Tầng 1 và Tầng 2 trước khi chạy 6 AI Agents; không để nút tải form trắng Mẫu 3/4 gây hiểu nhầm.
3. **7 biểu mẫu sản phẩm giảng dạy + Mô tả cho AI** (`Mẫu Giáo án`, `Mẫu Slide`, `Ma trận PLO–CLO`, `Lịch giảng dạy`, `Bài tập thực hành`, `Ngân hàng câu hỏi`, `Ma trận đánh giá`) nằm gọn trong hộp thoại `TemplateGuideModal` (`src/components/TemplateGuideModal.tsx`) và được tự động bơm vào prompt AI qua `formatClassicTemplateGuidanceForAi()` (`src/services/geminiService.ts`).
4. **Dùng Gemini API Key cá nhân của giảng viên** lưu cục bộ trình duyệt (`localStorage`), gọi trực tiếp Google Gemini REST API từ trình duyệt (chỉ fallback `/api/*` khi mạng nội bộ chặn) để giữ chi phí Vercel Free ở mức tối thiểu. Tuyệt đối không hardcode API Key vào mã nguồn.
5. **Tối ưu nhẹ cho Vercel Hobby Free:** mọi thư viện nặng (`docx`, `pptxgenjs`, `jspdf`, `xlsx`, `jszip`, `pdfjs-dist`, `mammoth`) và 3 panel chính phải giữ `lazy-load` (`import()`).

## 3. Quy chuẩn Giao diện (UI/UX)

- **Ít chữ, gọn gàng, dễ thao tác** — không nhồi nhiều thanh công cụ chồng nhau hay văn bản giải thích dài.
- **Kích thước chuẩn thống nhất:**
  - Ô nhập / select: `h-10` (40px), chữ `text-sm` (14px).
  - Nút hành động: `h-9` / `h-10` / `h-11` (36–44px), chữ `13px–14px`, icon `w-4 h-4` (16px). Tránh chữ li ti `10px–11px`.
- **Chữ hướng dẫn trong ô (`placeholder`) phải tự biến mất khi bấm chuột vào ô** (đã cấu hình toàn cục trong `src/index.css`: `input:focus::placeholder, textarea:focus::placeholder { opacity: 0; }`). Không điền sẵn đoạn chữ dài vào `value` của các ô nhập để tránh giảng viên phải xóa thủ công; nếu người dùng bỏ trống ô Mô tả cho AI thì `formatClassicTemplateGuidanceForAi()` tự fallback sang quy tắc chuẩn mặc định ngầm bên dưới.

## 4. Kiểm tra bắt buộc trước khi push `dev`

```powershell
npm run lint
npm test
npm run build
```

Cả 3 lệnh phải qua sạch 0 lỗi (15/15 test PASS) trước khi `git push origin dev`.
