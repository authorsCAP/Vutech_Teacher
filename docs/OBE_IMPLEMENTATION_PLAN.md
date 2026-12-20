# Kế hoạch tích hợp phân hệ OBE Teaching Studio (Phase 0)

## 1. Khảo sát kiến trúc hiện tại (`Vutech_Teacher`)

| Thành phần | Hiện trạng | Ghi chú tích hợp |
|---|---|---|
| **Frontend** | React 19, TypeScript 7, Tailwind CSS v4, Vite 8, Lucide Icons | Giữ nguyên stack, bảng màu VUTECH (`#1E3A8A`, `#F59E0B`, nền `slate-50`), font `Plus Jakarta Sans` / `DM Sans` / `JetBrains Mono`. |
| **Lưu trữ dữ liệu** | IndexedDB (`vutech_digital_materials_db`, v1, store `workspace_store`) + JSON backup/restore | Nâng cấp non-destructive lên `DB_VERSION = 2`: giữ nguyên store `workspace_store` (luồng cũ), thêm store `obe_studio_store` cho toàn bộ thực thể OBE + hỗ trợ sao lưu/khôi phục chung và rollback an toàn. |
| **Xác thực & Phân quyền** | Đăng nhập trực tiếp cục bộ (`src/services/authService.ts`) | Mở rộng `role` (`admin` / `lecturer` / `reviewer` / `student`) + `orgUnit` + `ownerId`, kiểm tra quyền trên cả domain service lẫn backend API. |
| **AI Provider** | Gemini REST API trực tiếp từ trình duyệt + fallback `/api/gemini/*` (`lib/geminiProxy.js`) | Tái sử dụng 100%, không hardcode key; toàn bộ module M01–M09 hoạt động đầy đủ ở chế độ thủ công ngay cả khi chưa cấu hình Gemini Key; không giả lập kết quả AI. |
| **Parser tệp** | `pdfjs-dist` (PDF), `mammoth` (DOCX), text/md/csv (tải động `import()`) | Mở rộng hỗ trợ `.xlsx` (qua `xlsx` tải động) và `.pptx` (đọc slide XML qua `jszip` tải động), kiểm tra MIME/kích thước và cảnh báo rõ nếu PDF scan chưa có lớp văn bản. |
| **Exporter** | `docx`, `pptxgenjs`, `jspdf` (tải động) | Mở rộng `obeExporters.ts` hỗ trợ **DOCX** (Times New Roman, tách bản GV/SV, nhãn NHÁP), **PPTX** (chỉnh sửa được), **XLSX** (lịch trình, ma trận PLO–CLO, ngân hàng câu hỏi), **ZIP** kèm `manifest.json`. |
| **Backend / API** | Express dev (`server.ts`) + Vercel Serverless Functions (`api/*`) | Giữ gọn nhẹ cho Vercel Hobby Free (dưới trần 12 functions): thêm endpoint `/api/obe/validate` xác thực & kiểm tra quyền/ràng buộc phía server dùng chung logic với domain engine. |

## 2. Ma trận Reuse / Extend / New

| Module | Chiến lược | Thành phần chính |
|---|---|---|
| **Điều hướng & Dashboard** | **Extend + New** | Bộ chuyển chế độ ở `TopBar.tsx` ("6 AI Agents" ↔ "OBE Teaching Studio" với 10 tab) + `ObeDashboardTab.tsx`. |
| **M01 – CTĐT & PLO** | **New** | `Program`, `ProgramVersion`, `ProgramOutcome`, `ObeProgramsTab.tsx` (CRUD, versioning, upload + preview song song, kiểm trùng mã, import/export XLSX/JSON). |
| **M02 – Học phần & CLO** | **Extend + New** | `CourseVersion`, `CourseOutcome`, `AssessmentWeight`, `ObeCoursesTab.tsx` (liên kết `programVersionId`, phân bổ tiết, trọng số = 100%, đồng bộ từ học phần cũ, đánh dấu thiếu dữ liệu). |
| **M03 – Ma trận PLO–CLO** | **New** | `OutcomeMapping`, `ObeMatrixTab.tsx` (ma trận tương tác I/R/M hoặc 0–3, chặn sai phiên bản, AI gợi ý không ghi đè ô đã duyệt, ma trận CLO×Buổi & CLO×Đánh giá, export XLSX). |
| **M04 – Kho biểu mẫu** | **New** | `TeachingTemplate`, `ObeTemplatesTab.tsx` (upload DOCX/PPTX/TXT, placeholder manager, preview dữ liệu thử, versioning, mẫu mặc định gắn nhãn tham khảo). |
| **M05 – Kho học liệu** | **New** | `LearningResource`, `ResourceChunk`, `obeSearch.ts`, `ObeResourcesTab.tsx` (upload đa định dạng, chunking theo chương/mục/trang, chỉ mục tìm kiếm BM25 cục bộ, chọn phạm vi cho AI, kiểm soát quyền scope/xóa an toàn). |
| **M06 – Lịch trình giảng dạy** | **New** | `TeachingPlan`, `TeachingSession`, `SessionOutcome`, `ObeScheduleTab.tsx` (cấu hình phút/tiết, tạo tay/AI gợi ý, chỉnh sửa hàng loạt, kiểm tra lệch tiết không tự sửa đề cương, cảnh báo bài giảng, export XLSX/DOCX). |
| **M07 – AI Teaching Studio** | **New** | `TeachingArtifact`, `ArtifactRevision`, `AssessmentItem`, `GenerationJob`, `ObeStudioTab.tsx` (Wizard 7 bước, 8 loại hồ sơ, khóa/sinh lại section, diff revision, tách bản GV/SV, hàng đợi Job chống nhân bản, hỗ trợ nhập tay không cần AI). |
| **M08 – Kiểm tra & Phê duyệt** | **New** | `obeValidation.ts`, `ReviewRecord`, `ObeReviewTab.tsx`, `api/obe/validate.js` (9 rule kiểm định deterministic, tỷ lệ bao phủ dạy học vs đánh giá, workflow `draft -> in_review -> approved`, sửa sau duyệt tạo draft mới). |
| **M09 – Xuất hồ sơ** | **New** | `obeExporters.ts`, `ObeExportTab.tsx` (DOCX/PPTX/XLSX/ZIP + `manifest.json`, quy tắc đặt tên chuẩn, tách bản SV không lộ đáp án). |
| **Demo & QA** | **New** | `src/obe/demoFixture.ts` (Học phần Kiểm thử phần mềm gắn nhãn "Minh họa"), `tests/obe.test.ts` (bao phủ TC01–TC15), `docs/OBE_USER_GUIDE.md`, `docs/OBE_TEST_REPORT.md`. |

## 3. Lộ trình thực thi

- **Phase 1 (Foundation):** Schema + migration IndexedDB v2, phân quyền RBAC (`obePermissions.ts`), domain store & repository (`obeStore.ts`), `ObeDashboardTab`, `ObeProgramsTab` (M01), `ObeCoursesTab` (M02), `ObeMatrixTab` (M03).
- **Phase 2 (Học liệu & Lịch trình):** Parser mở rộng (`xlsx`, `pptx`), `obeSearch.ts`, `ObeTemplatesTab` (M04), `ObeResourcesTab` (M05), `ObeScheduleTab` (M06).
- **Phase 3 (AI Studio & Biên tập):** `obeAiService.ts` (prompt an toàn chống injection, hợp đồng JSON schema), `ObeStudioTab` (M07: Wizard 7 bước, Job Queue, Editor khóa/sinh lại section, Diff phiên bản, Ngân hàng câu hỏi).
- **Phase 4 (QA, Export & Test):** `obeValidation.ts`, `api/obe/validate.js` + route trong `server.ts`, `ObeReviewTab` (M08), `obeExporters.ts` + `ObeExportTab` (M09), demo fixture Kiểm thử phần mềm, bộ test tự động TC01–TC15.
- **Phase 5 (Bàn giao):** Chạy toàn bộ lint, test, build; viết `docs/OBE_USER_GUIDE.md`, `docs/OBE_TEST_REPORT.md`, cập nhật `README.md`; đẩy nhánh `dev` (giữ nguyên `main`).
