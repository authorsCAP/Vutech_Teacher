# VUTECH Teacher AI — Hệ thống Soạn Học liệu Số & OBE Teaching Studio

Ứng dụng web nhẹ, tối ưu cho **Vercel Free (Hobby)** dành cho giảng viên **Trường Đại học Công nghệ Kỹ thuật Vinh (VUTECH)**, gồm hai không gian tích hợp:

1. **6 AI Agents Soạn Bài Giảng Nhanh:** Nạp Tài nguyên 3 Tầng (PLO → Học phần → Tài liệu nguồn), điều phối 6 AI Agents với Cổng kiểm soát Giảng viên, chấm Rubric 28 điểm, Hỏi · Đọc · Kiểm · Sửa và xuất `.docx`, `.pptx`, `.pdf`, Audio TTS, Video 3C.
2. **Xây dựng bài giảng OBE (OBE Teaching Studio — M01 đến M09):**
   - **Tổng quan (Dashboard):** Lọc Khoa/CTĐT/Học phần/Học kỳ, KPI, tiến độ bao phủ thiết kế dạy học vs đánh giá, cảnh báo lỗi và nạp nhanh **Demo Kiểm thử phần mềm (Minh họa)**.
   - **M01 (CTĐT & PLO)** và **M02 (Học phần & CLO):** Quản lý phiên bản, import PDF/DOCX/XLSX/TXT xem song song, kiểm trùng mã, kiểm tra trọng số đánh giá 100%, không bịa dữ liệu thiếu.
   - **M03 (Ma trận CĐR):** Ma trận tương tác CLO × PLO (`I/R/M` hoặc `0–3`), chặn ánh xạ xuyên phiên bản, AI gợi ý không ghi đè ô đã duyệt, xuất XLSX 3 sheet.
   - **M04 (Kho biểu mẫu) & M05 (Kho giáo trình):** Quản lý placeholder + xem thử; tải nhiều tệp PDF/DOCX/PPTX/XLSX/TXT/MD, lập chỉ mục tìm kiếm BM25 cục bộ, chặn file macro.
   - **M06 (Lịch trình giảng dạy):** Cấu hình số phút/tiết, kiểm tra lệch tiết so với đề cương (không tự đổi đề cương), xuất XLSX & DOCX.
   - **M07 (AI Teaching Studio):** Wizard 7 bước, 8 loại hồ sơ, Job Queue chống trùng, biên tập khóa/sinh lại riêng từng section, Diff phiên bản, tách bản Giảng viên / Sinh viên, hoạt động cả khi chưa cấu hình AI.
   - **M08 (Kiểm tra & Phê duyệt) & M09 (Xuất bộ hồ sơ):** Bộ kiểm định deterministic bằng code + server endpoint `/api/obe/validate`, quy trình `draft → in_review → approved`, xuất DOCX/PPTX/XLSX và gói ZIP kèm `manifest.json`.

## Cấu trúc kỹ thuật & Tối ưu Deploy Free

- **Frontend:** React 19, TypeScript 7, Tailwind CSS v4, Vite 8. Toàn bộ thư viện nặng (`pdfjs-dist`, `mammoth`, `docx`, `pptxgenjs`, `jspdf`, `xlsx`, `jszip`) và phân hệ `ObeStudioShell` đều được tải động (`import()`) nên gói khởi tạo chỉ ~99 kB gzip.
- **AI Provider:** Dùng Gemini API Key cá nhân của giảng viên (lưu cục bộ ở trình duyệt, ưu tiên gọi trực tiếp Google Gemini REST API để không tốn quota Serverless Vercel; có fallback `/api/gemini/*` bảo vệ same-origin).
- **Lưu trữ & Migration:** IndexedDB (`vutech_digital_materials_db`, version `2`) nâng cấp không phá hủy (giữ nguyên `workspace_store` và bổ sung `obe_studio_store`), hỗ trợ rollback riêng kho OBE ngay trong Dashboard.

## Lệnh chạy & Kiểm thử

```bash
# Cài đặt gói phụ thuộc
npm install

# Chạy môi trường phát triển cục bộ (Express + Vite HMR)
npm run dev

# Kiểm tra kiểu TypeScript
npm run lint

# Chạy bộ test tự động bao phủ TC01–TC15 (bao gồm xác minh file DOCX/PPTX/XLSX/ZIP)
npm test

# Build bản production
npm run build
```

## Tài liệu kèm theo

- [Kế hoạch tích hợp kỹ thuật (Phase 0)](docs/OBE_IMPLEMENTATION_PLAN.md)
- [Hướng dẫn sử dụng OBE Teaching Studio](docs/OBE_USER_GUIDE.md)
- [Báo cáo kiểm thử TC01–TC15 & kết quả build](docs/OBE_TEST_REPORT.md)
