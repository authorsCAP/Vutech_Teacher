# Báo cáo Kiểm thử & Nghiệm thu Phân hệ OBE Teaching Studio

- **Ngày thực hiện:** 20/12/2026
- **Nhánh triển khai:** `dev` (giữ nguyên `main`)
- **Môi trường kiểm thử:** Node.js v24.15.0, TypeScript 7.0.2, Vite 8.4.4, `tsx --test`
- **Lệnh chạy kiểm thử:** `npm run lint`, `npm test`, `npm run build`

## 1. Kết quả kiểm tra tự động (TC01 – TC15)

| Mã TC | Kịch bản kiểm thử | Trạng thái | Chi tiết xác minh thực tế |
|---|---|---|---|
| **TC01** | Import CTĐT & đề cương, preview nguồn, cảnh báo thiếu trường | **PASS** | `heuristicExtractPlosFromText`, `heuristicExtractCourseFromText` trích đúng mã + trang nguồn; `createCourseVersion` tự gắn cờ `missingFields` khi thiếu số tiết/trọng số thay vì bịa số. |
| **TC02** | Chặn tạo mã PLO/CLO trùng trong cùng phiên bản | **PASS** | `upsertProgramOutcome` và `upsertCourseOutcome` ném lỗi chặn trùng mã không phân biệt hoa/thường trong cùng phiên bản. |
| **TC03** | Chặn ánh xạ CLO–PLO sai phiên bản & bảo vệ ô đã duyệt | **PASS** | Cả `upsertOutcomeMapping` lẫn server validator `runServerObeValidation` (HTTP 422) đều chặn ánh xạ xuyên phiên bản CTĐT; gợi ý AI không ghi đè ô `approved`. |
| **TC04** | Phát hiện lịch lệch tổng tiết, chặn duyệt, không tự sửa đề cương | **PASS** | `validateTeachingPlan` trả lỗi `PERIOD_MISMATCH` chặn duyệt, `reviewTeachingPlanWorkflow` từ chối duyệt, và `courseVersion.periodBreakdown` không bị thay đổi. |
| **TC05** | Sinh giáo án Buổi 2 (Demo Kiểm thử phần mềm) đúng CLO/thời lượng/nguồn | **PASS** | Giáo án Buổi 2 đạt 0 lỗi blocking, tổng thời lượng 150 phút khớp buổi học, tìm kiếm BM25 trả chính xác đoạn Chương 2 về phân lớp tương đương. |
| **TC06** | Thiếu học liệu hoặc chưa cấu hình AI -> cảnh báo, không bịa nguồn | **PASS** | `buildManualDraftArtifactContent` tạo bản nháp thủ công rõ ràng với `sourceRefs = []`, ghi đầy đủ `missingInputs` và `warnings`. |
| **TC07** | Sinh lại duy nhất 1 section, bảo vệ section khóa & section khác | **PASS** | `replaceSingleSectionSafely` chặn section `locked = true` và chỉ thay đổi đúng section được chọn, bảo toàn nguyên vẹn các section khác. |
| **TC08** | Job Queue chống nhân bản, xử lý failed/retry/cancelled | **PASS** | `enqueueGenerationJob` dedupe theo `idempotencyKey` khi job đang `queued`/`running`; chuyển trạng thái `failed` và `cancelled` chính xác. |
| **TC09** | Tính bao phủ CLO tách dạy học & đánh giá; trả N/A khi 0 CLO | **PASS** | `computeCloCoverage` trả `null` (`N/A`) khi 0 CLO; phân biệt chính xác 100% dạy học vs 67% đánh giá khi bỏ câu hỏi CLO3. |
| **TC10** | Sửa hồ sơ sau phê duyệt tạo bản nháp mới, giữ bản duyệt cũ | **PASS** | `saveArtifactEdit` trên bản `approved` v1 tự động fork ra `draft` v2 và giữ nguyên bản `approved` v1 bất biến. |
| **TC11** | Phân quyền chặn truy cập chéo học liệu & chặn file macro | **PASS** | Cả `assertLearningResourceAccess` lẫn backend `runServerObeValidation` trả lỗi 403 khi giảng viên khác hoặc sinh viên truy cập học liệu riêng; chặn `.docm`, `.exe`. |
| **TC12** | Xuất DOCX, PPTX, XLSX, ZIP + manifest mở được, tiếng Việt chuẩn | **PASS** | Giải nén và đọc lại file nhị phân thật bằng `JSZip` + `XLSX.read`: kiểm tra chuỗi Unicode tiếng Việt (`Phân lớp tương đương`), 0 placeholder sót `{{...}}`, đủ 3 sheet XLSX và `manifest.json` hợp lệ. |
| **TC13** | Xuất bản Sinh viên không lộ đáp án/rubric/ghi chú giảng viên | **PASS** | Xác minh trực tiếp XML bên trong `KTPM101_GIAOAN_T2-B2_v1_SINHVIEN.docx` và cột bảng `NGANHANGCAUHOI_SINHVIEN.xlsx`: không chứa `Đáp án:`, `Rubric`, hay section `Ghi chú nội bộ GV`. |
| **TC14** | Tài liệu chứa prompt injection bị vô hiệu hóa | **PASS** | `wrapUntrustedDocumentData` phát hiện và trung hòa cả lệnh tiếng Anh lẫn tiếng Việt trong tài liệu tải lên, bọc trong thẻ `<UNTRUSTED_REFERENCE_DATA>`. |
| **TC15** | Không regression luồng cũ & validator chặn placeholder/CLO sai | **PASS** | `importLegacyWorkspaceIntoObe` đồng bộ dữ liệu 3 tầng không làm thay đổi dữ liệu gốc; `validateArtifactRevision` bắt lỗi `INVALID_CLO_REF` và `UNFILLED_PLACEHOLDER`. |

## 2. Kết quả Build & Kiểm soát dung lượng cho Vercel Free

- **Syntax check (`node --check`):** Pass cho toàn bộ 7 file server/API (`lib/*.js`, `api/**/*.js`).
- **TypeScript (`npm run lint`):** 0 lỗi.
- **Unit & Integration Tests (`npm test`):** **13/13 pass (0 fail)** trong **511 ms**.
- **Production Build (`npm run build`):** Pass trong **288 ms**, 0 cảnh báo.
  - Bundle tải ban đầu (`index.js` + `index.css`): **~106.7 kB gzip** (giữ nguyên độ nhẹ cho Vercel Hobby Free).
  - Toàn bộ phân hệ OBE (`ObeStudioShell.js`, ~65 kB gzip) và các thư viện nặng (`xlsx`, `pdfjs-dist`, `jspdf`, `pptxgenjs`, `docx`, `mammoth`, `jszip`) đều được **tải động (lazy-load)** chỉ khi người dùng mở chức năng tương ứng.

## 3. Hạn chế đã ghi nhận minh bạch

1. **OCR cho ảnh / PDF scan:** Trình duyệt không cài sẵn engine OCR nặng (tránh làm phình hàng chục MB trên gói deploy free); với PDF dạng ảnh scan không có lớp text, parser báo lỗi rõ ràng và cho phép giảng viên thay file có text hoặc nhập thủ công.
2. **Xuất PDF trực tiếp dạng văn bản chọn được:** Phân hệ OBE ưu tiên xuất **DOCX (Times New Roman), PPTX và XLSX chỉnh sửa trực tiếp** theo mục M09 (không biến cả tài liệu thành ảnh); giao diện ghi rõ trạng thái PDF để giảng viên chuyển đổi từ Word/LibreOffice khi cần bản in cứng.
3. **Lưu trữ phân tán đa máy chủ:** Do ưu tiên chạy 100% miễn phí trên Vercel Hobby không cần thuê CSDL ngoài, dữ liệu lưu tại IndexedDB trình duyệt + sao lưu/khôi phục JSON và đóng gói ZIP; kiểm định và phân quyền phía server được hỗ trợ qua `/api/obe/validate`.
4. **UI E2E trình duyệt trực tiếp:** Bộ test tự động kiểm chứng đầy đủ parser, RBAC, validator (client + server), repository, search và giải mã nhị phân DOCX/PPTX/XLSX/ZIP trong Node; kiểm thử giao diện trực quan được xác minh qua preview deployment trên nhánh `dev`.
