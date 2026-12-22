# HỒ SƠ BÀN GIAO & GHI NHỚ DỰ ÁN — VUTECH TEACHER AI

> File này được lưu trong Git để khi mở dự án trên bất kỳ máy tính nào khác (`git clone` / `git pull`), cả người dùng và trợ lý AI đều nắm ngay toàn bộ bối cảnh, kiến trúc mới nhất, quy ước Git/Vercel và các bước kiểm thử.

---

## 1. Thông tin Repo, Nhánh Git & Link Deploy Vercel

| Hạng mục | Giá trị | Ghi chú |
|---|---|---|
| **GitHub Repo** | `https://github.com/worker38/Vutech_Teacher.git` | |
| **Nhánh phát triển & test** | `dev` | **Mọi chỉnh sửa tiếp theo CHỈ làm trên nhánh này** |
| **Link Web Test (`dev`)** | `https://vutech-teacher-test.vercel.app` | Công khai cho mọi người xem (đã tắt Deployment Protection), tự hiện badge `TEST · dev` & `[TEST]` |
| **Nhánh chính thức** | `main` | Chỉ merge khi người dùng yêu cầu rõ ràng đưa lên trang chính |
| **Link Web Chính (`main`)** | `https://baigiang.vutech.edu.vn` · `https://vutech-teacher.vercel.app` | Tự ẩn nhãn `TEST · dev` |
| **Vercel Project** | `vutech-teacher` (Hobby Free) | Không tạo project trùng, không gắn dịch vụ trả phí |

### Cách mở lại trên máy tính khác

```bash
git clone https://github.com/worker38/Vutech_Teacher.git
cd Vutech_Teacher
git checkout dev
git pull origin dev
npm install
npm run dev
```

---

## 2. Kiến trúc Nền tảng Hiện hành (Đồng bộ toàn bộ từ Google AI Studio `VUTECH_TEACHER`)

Hệ thống đã được đồng bộ thay thế hoàn toàn bằng nền tảng **VUTECH_TEACHER** mới nhất từ Google AI Studio và tối ưu hóa riêng cho môi trường **Vercel Hobby Free**:

1. **Bố cục 3 cột kéo thả linh hoạt (`src/App.tsx`):**
   - Thanh chia dọc (`col-resize`) điều chỉnh chiều rộng cột trái/phải, tự ghi nhớ trong `localStorage`.
   - Cả 3 panel chính và 3 modal chuyên sâu đều `React.lazy()` để tải trang đăng nhập siêu nhẹ.

2. **Cột Trái — Tài nguyên 3 Tầng (`src/components/LeftResourcePanel.tsx`):**
   - **Tầng 1:** Danh mục Chuẩn đầu ra **PLO** (`.pdf`, `.docx`, `.txt`) + **Mẫu bài giảng chuẩn VUTECH** (tải file `.docx` thật giữ nguyên `originalDocxBase64` và trích xuất danh sách đề mục `detectedHeadings`, hoặc để AI tự thiết kế mẫu).
   - **Tầng 2:** Quản lý **Học phần & Đề cương** (trích xuất CLO, danh sách chương/bài + cột số giờ) + **Xây dựng Lịch trình giảng dạy tự động** (`ScheduleBuilderModal.tsx`, `scheduleEngine.ts`, `vietnameseCalendar.ts`):
     - Hỗ trợ cả môn **Lý thuyết** (các thứ cố định + số tuần) và **Thực hành** (ca Sáng/Chiều/Tối 4 tiết – 4 giờ/buổi).
     - Tự động quy đổi Âm – Dương lịch Việt Nam (thuật toán Hồ Ngọc Đức GMT+7) và loại trừ toàn bộ ngày nghỉ lễ: Tết Dương lịch (`01/01`), **03 tuần Tết Âm lịch**, Giỗ Tổ Hùng Vương (`10/03 ÂL`), `30/04`, `01/05`, `02/09`, Ngày Nhà giáo (`20/11`), Ngày Văn hóa (`24/11`).
     - Không cộng đúp số giờ của dòng tiêu đề Chương với các bài con.
     - Đọc mẫu lịch trình `.docx`/`.xlsx`/`.csv`/`.txt` và xuất kết quả trực tiếp ngược lại đúng cấu trúc tệp mẫu gốc.
   - **Tầng 3:** Giáo trình chính của môn học (`mainTextbookText`), nhiều tài liệu tham khảo bổ sung (`SupplementaryMaterialItem[]`), Kịch bản & Ý tưởng giảng viên (`lecturerIdeas`), tùy chọn sinh theo kiến thức chuẩn & đề cương → bấm khởi chạy **6 AI Agents**.

3. **Cột Giữa — 6 AI Agents Khóa Cấu trúc Mẫu & Xem trước (`src/components/CenterWorkbench.tsx`):**
   - 6 AI Agents tuần tự: `Sync & Parser` → `Content Drafting` → `Alignment` → `Pedagogy & Interactive` → `Template Mapping` → `QA Format Audit`.
   - Khóa chặt 100% tên đề mục và thứ tự của file mẫu `.docx` tải lên (`enforceTemplateLockOnBlocks`, `verifyTemplateStructureFidelity`, `stripTemplateMarkers`), tuyệt đối không tự bịa thêm đề mục ngoài mẫu.
   - **Cổng kiểm soát 1 (Lecturer-in-the-loop):** cho giảng viên chỉnh bảng ánh xạ CLO–PLO và phân nhịp thời lượng trước khi sinh nội dung chi tiết.
   - Xem trước trực tiếp 5 định dạng đầu ra: `.docx`, `.pptx`, `.pdf` (trang ảnh `.jpg`), `.mp3` (Audio TTS / Web Audio) và `.mp4` (Video 3C dựng trực tiếp trên trình duyệt).

4. **Cột Phải — Kho Học liệu, Đọc · Kiểm · Sửa & Phiên bản Xuất bản (`src/components/RightMaterialsPanel.tsx`):**
   - Tích chọn một hoặc nhiều bài giảng để chạy tác vụ AI: **Hỏi · Đọc · Kiểm · Sửa**.
   - **`LessonReadViewModal.tsx`:** chế độ đọc sạch theo từng định dạng `.docx`, `.pptx`, `.mp3`, `.mp4`.
   - **`LessonRefineModal.tsx`:** hộp thoại 2 cột kéo thả cho phép AI kiểm định 5 tiêu chí + Quick Fixes, sửa theo phạm vi (toàn bài / từng khối / đoạn bôi đen), sửa thủ công, đối chiếu Trước/Sau (diff), Hoàn tác (Undo), lưu nháp và **Duyệt xuất bản** thành các bản bất biến **`V.1`, `V.2`, `V.3`** riêng từng định dạng.

5. **Thích ứng cho Vercel Hobby Free & Tên miền riêng:**
   - **Đăng nhập Giảng viên trực tiếp (`AuthGateScreen.tsx` + `authService.ts`):** không dùng Firebase Popup nên không bao giờ gặp lỗi `auth/unauthorized-domain` trên `baigiang.vutech.edu.vn` hay `vutech-teacher-test.vercel.app`.
   - **Gemini API trực tiếp từ trình duyệt + tự chuyển model dự phòng (`src/services/geminiService.ts` & `lib/geminiProxy.js`):** gọi thẳng `generativelanguage.googleapis.com` với cơ chế auto-failover khi gặp 503/429/quá tải (tránh timeout 10s của Vercel Hobby Free), chỉ fallback `/api/*` khi mạng nội bộ/CORS chặn.
   - **Lazy-load toàn bộ thư viện nặng:** `docx`, `xlsx`, `pptxgenjs`, `jspdf`, `jszip`, `mammoth`, `pdfjs-dist` chỉ nạp khi giảng viên bấm đọc file hoặc xuất file.
   - **Lưu trữ IndexedDB bền vững:** giữ `DB_VERSION = 2` (`src/utils/storage.ts`) với debounce 600ms + nút **Sao lưu / Khôi phục `.json`** trên `TopBar`.

---

## 3. Cấu trúc tệp trọng tâm

| Đường dẫn | Vai trò |
|---|---|
| `src/App.tsx` | Không gian 3 cột kéo thả, điều phối 6 AI Agents, lưu IndexedDB (debounce), lazy-load panel & modal |
| `src/components/TopBar.tsx` | Thanh tiêu đề (`TEST · dev` badge, Sao lưu/Khôi phục `.json`, chọn Model, Gemini Key, Đăng xuất) |
| `src/components/AuthGateScreen.tsx` | Màn hình đăng nhập Giảng viên trực tiếp + nút cấu hình sẵn Gemini API Key |
| `src/components/ApiKeyModal.tsx` | Nhập Gemini API Key cá nhân kèm hướng dẫn 4 bước lấy miễn phí & ẩn/hiện mã khóa |
| `src/components/LeftResourcePanel.tsx` | Tài nguyên 3 tầng (PLO, Mẫu bài giảng, Học phần + Lịch trình, Giáo trình & Ý tưởng GV) |
| `src/components/CenterWorkbench.tsx` | Tiến trình 6 AI Agents, Cổng duyệt 1, xem trước 5 định dạng |
| `src/components/RightMaterialsPanel.tsx` | Kho học liệu, Hỏi/Đọc/Kiểm/Sửa, quản lý bản duyệt `V.1`/`V.2`/`V.3` & tải xuống |
| `src/components/ScheduleBuilderModal.tsx` | Giao diện tạo & xem trước Lịch trình giảng dạy Lý thuyết / Thực hành |
| `src/components/LessonReadViewModal.tsx` | Xem đọc toàn văn sạch theo định dạng `.docx`, `.pptx`, `.mp3`, `.mp4` |
| `src/components/LessonRefineModal.tsx` | Kiểm định AI, sửa theo phạm vi, diff Trước/Sau, Undo, Duyệt xuất bản `V.1`/`V.2`/`V.3` |
| `src/services/geminiService.ts` | Gọi trực tiếp Google Gemini REST API (auto-failover + `/api/*` fallback) cho 6 Agents & công cụ sửa |
| `src/utils/vietnameseCalendar.ts` | Bộ chuyển đổi Âm – Dương lịch Việt Nam & danh mục ngày nghỉ lễ VUTECH |
| `src/utils/scheduleEngine.ts` | Engine xếp lịch Lý thuyết / Thực hành, đọc & xuất ngược đúng mẫu `.docx`/`.xlsx`/`.csv` |
| `src/utils/lessonVersioning.ts` | Khóa cấu trúc mẫu, so sánh diff, tạo & phục hồi bản duyệt bất biến `V.1`/`V.2`/`V.3` |
| `src/utils/exporters.ts` | Xuất `.docx` in-place giữ 100% khung mẫu gốc, xuất `.pptx`, Markdown & kịch bản |
| `src/utils/mediaExporters.ts` | Kết xuất trang ảnh `.jpg`, `.pdf`, tổng hợp Audio TTS/WebAudio & dựng Video 3C `.mp4` |
| `src/utils/fileReader.ts` | Đọc `.pdf`, `.docx`, `.txt` (lazy-load), bóc đề mục & lọc sạch nhãn nội bộ |
| `lib/geminiProxy.js` | Proxy dự phòng `/api/gemini/*` & `/api/personal-gemini/tts` có auto-failover |
| `tests/vutech.test.ts` | Bộ kiểm thử tự động cho Lịch Âm/Dương, Engine xếp lịch, Khóa mẫu & Phiên bản xuất bản |

---

## 4. Kiểm tra bắt buộc & Quy trình phát triển tiếp theo

```powershell
npm run lint
npm test
npm run build
```

- Từ sau lần đồng bộ này, mọi phát triển mới **chỉ làm và đẩy trên nhánh `dev`** (`https://vutech-teacher-test.vercel.app`) để kiểm tra trước.
- Chỉ khi người dùng xác nhận và yêu cầu *"đưa lên trang chính"* mới merge `dev` sang `main` rồi quay ngay về nhánh `dev`.
