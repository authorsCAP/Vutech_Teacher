# HỒ SƠ BÀN GIAO & GHI NHỚ DỰ ÁN — VUTECH TEACHER AI

> File này được lưu trong Git (nhánh `dev`) để khi mở dự án trên bất kỳ máy tính nào khác (`git clone` / `git pull`), cả người dùng và trợ lý AI đều nắm ngay toàn bộ bối cảnh, quy ước, cấu trúc và trạng thái hiện tại.

---

## 1. Thông tin Repo, Nhánh Git & Link Deploy Vercel

| Hạng mục | Giá trị | Ghi chú |
|---|---|---|
| **GitHub Repo** | `https://github.com/worker38/Vutech_Teacher.git` | |
| **Nhánh phát triển & test** | `dev` | **Mọi chỉnh sửa hiện tại CHỈ làm trên nhánh này** |
| **Link Web Test (`dev`)** | `https://vutech-teacher-test.vercel.app` | Tự build từ `dev`, có badge `TEST · dev` & tiêu đề `[TEST]` |
| **Nhánh chính thức** | `main` (đang giữ nguyên tại commit `86fcd3d`) | **KHÔNG đụng chạm** cho tới khi người dùng chốt lên thật |
| **Link Web Chính (`main`)** | `https://baigiang.vutech.edu.vn` · `https://vutech-teacher.vercel.app` | Giữ nguyên bản ổn định hiện hành |
| **Vercel Project** | `vutech-teacher` (Hobby Free) | Domain test gắn branch `dev`, không tạo project thứ 2 |

### Cách mở lại trên máy tính khác

```bash
git clone https://github.com/worker38/Vutech_Teacher.git
cd Vutech_Teacher
git checkout dev
git pull origin dev
npm install
npm run dev
```

*(Nếu đã clone trước đó chỉ cần `git fetch origin && git checkout dev && git pull origin dev`.)*

---

## 2. Quy trình nghiệp vụ hiện tại (Giao diện 3 cột hợp nhất)

Hệ thống chạy theo **1 quy trình 3 cột liền mạch** (đã lược bỏ tab phụ tách rời để tránh rối mắt):

1. **Cột Trái — Tài nguyên 3 Tầng (`src/components/LeftResourcePanel.tsx`):**
   - **Tầng 1:**
     - **CTĐT – Mẫu 3 (PLO) — BẮT BUỘC tải tệp lên** (`.pdf`, `.docx`, `.txt`): tải xong hệ thống tự động đọc, trích xuất và lưu danh sách PLO (hỗ trợ cả AI lẫn trích xuất cục bộ khi chưa gắn key).
     - **Mẫu bài giảng & Mô tả AI:** tải mẫu có sẵn / AI tạo mẫu VUTECH / mở Kho mẫu, kèm ô **Mô tả cho AI làm theo** (mặc định trống sạch, bấm chuột vào là gợi ý mờ tự ẩn).
   - **Tầng 2:**
     - **Học phần – Mẫu 4 (CLO) — BẮT BUỘC tải tệp lên**: thêm/sửa học phần kèm tệp Đề cương Mẫu 4 chính thức của trường/khoa, tự trích xuất CLO & danh mục chương.
   - **Tầng 3:**
     - Chọn Học phần, chọn chương hoặc nhập tên bài, nạp Giáo trình / Tài liệu nguồn, ghi chú riêng cho buổi học (tùy chọn) → **Khởi chạy 6 AI Agents** (tự chặn và mở đúng tầng còn thiếu nếu chưa tải Mẫu 3 hoặc Mẫu 4).

2. **Cột Giữa — Tiến trình 6 AI Agents & Xem trước (`src/components/CenterWorkbench.tsx`):**
   - Thanh trạng thái 6 AI Agents (`Orchestrator` → `OBE Mapper` → `Knowledge Grounder` → `Content Builder` → `Assessment Builder` → `Quality Gate 28đ`) + bộ chọn định dạng đầu ra (`.docx`, `.pptx`, `.pdf`, `.mp3`, `.mp4`).
   - Màn hình chào hiển thị **Sơ đồ quy trình 6 bước tối giản**:
     1. `Chương trình đào tạo – Mẫu 3` *(Bắt buộc tải lên)*
     2. `Đề cương học phần – Mẫu 4` *(Bắt buộc tải lên)*
     3. `Ma trận liên kết PLO – CLO` *(tải mẫu `.xlsx`)*
     4. 3 khối: `Mẫu bài giảng` · `Giáo trình, tài liệu` · `Lịch giảng dạy`
     5. `AI xây dựng bài giảng`
     6. `Bộ hồ sơ giảng dạy hoàn chỉnh` (Lịch trình, Giáo án, Slide, Bài tập thực hành, Ngân hàng câu hỏi, Ma trận đánh giá)
   - **Cổng kiểm soát 1 (Lecturer-in-the-loop):** cho phép giảng viên sửa trực tiếp bảng ánh xạ PLO–CLO và phân nhịp thời lượng trước khi sinh bài.
   - **Xem trước 5 tab:** `DOCX` (có nút chuyển nhanh **Bản Giảng viên / Bản Sinh viên ẩn đáp án**), `Slide`, `PDF/JPG`, `Audio (.mp3)`, `Video 3C (.mp4)`.

3. **Cột Phải — Học liệu số & Xuất bản (`src/components/RightMaterialsPanel.tsx`):**
   - Quản lý danh sách bài giảng theo môn, tích chọn để chạy tác vụ AI: **Hỏi · Đọc · Kiểm · Sửa**.
   - Xuất bản đa định dạng:
     - **Word (`.docx`):** có cả **Bản GV** (đầy đủ đáp án, hướng dẫn chấm, rubric) và **Bản SV** (tự lọc sạch đáp án & rubric).
     - **Slide (`.pptx`)**, **PDF từ trang ảnh JPG (`.pdf`)**, **Audio (`.mp3` / `.wav`)**, **Video 3C (`.mp4` + kịch bản `.txt`)**.
     - **Tải trọn bộ hồ sơ (`.zip`):** đóng gói DOCX GV + DOCX SV + Ma trận + Lịch trình + Ngân hàng câu hỏi + `manifest.json`.

4. **Hộp thoại `Mẫu & Mô tả AI` (`src/components/TemplateGuideModal.tsx`):**
   - Quản lý **7 biểu mẫu sản phẩm giảng dạy**: `Mẫu Giáo án`, `Mẫu Slide`, `Ma trận PLO–CLO`, `Lịch giảng dạy`, `Bài tập thực hành`, `Ngân hàng câu hỏi`, `Ma trận đánh giá`.
   - Tải form trắng `.docx` / `.xlsx` trong 1 click và nhập **Lời mô tả / Quy tắc cho AI bám theo mẫu**. Nếu để trống, `formatClassicTemplateGuidanceForAi()` trong `src/services/geminiService.ts` tự áp dụng quy tắc chuẩn VUTECH ngầm bên dưới để luồng AI luôn chạy ổn định.

5. **Kết nối Gemini API Key cá nhân (`src/components/ApiKeyModal.tsx`):**
   - Có hướng dẫn 4 bước lấy API Key miễn phí từ Google AI Studio (`aistudio.google.com/apikey`) bằng Gmail cá nhân + nút ẩn/hiện mã khóa.
   - Key lưu cục bộ trình duyệt (`localStorage`), ưu tiên gọi trực tiếp Google Gemini REST API từ trình duyệt để tiết kiệm hoàn toàn giới hạn Serverless Function trên Vercel Free (chỉ fallback sang `/api/*` khi bị mạng nội bộ/CORS chặn).

---

## 3. Quy chuẩn UI/UX đã thống nhất với người dùng

- **Gọn gàng, ít chữ, đúng luồng 3 cột cũ** — không làm thừa tab hay bảng phức tạp gây rối.
- **Kích thước chuẩn, dễ đọc, dễ bấm:**
  - Ô nhập & dropdown: cao `40px` (`h-10`), chữ `14px` (`text-sm`).
  - Nút tiêu chuẩn: cao `36px–44px` (`h-9`/`h-10`/`h-11`), chữ `13px–14px`, icon `16px` (`w-4 h-4`).
- **Chữ hướng dẫn trong ô (`placeholder`) tự biến mất ngay khi bấm chuột vào:** cài sẵn trong `src/index.css` (`input:focus::placeholder, textarea:focus::placeholder { opacity: 0; }`). Không điền sẵn đoạn text hướng dẫn dài vào `value` của ô nhập.
- **Lưu trữ bền vững cục bộ:** IndexedDB (`DB_VERSION = 2` ở cả `src/utils/storage.ts` và `src/obe/storage.ts`) + chức năng **Sao lưu / Khôi phục `.json`** trên thanh tiêu đề.

---

## 4. Cấu trúc file trọng tâm

| Đường dẫn | Vai trò |
|---|---|
| `src/App.tsx` | Luồng chính 3 cột, quản lý trạng thái 6 AI Agents, buộc kiểm tra Mẫu 3/4, lưu IndexedDB |
| `src/components/TopBar.tsx` | Thanh tiêu đề (`TEST · dev` badge, `Mẫu & Mô tả AI`, Sao lưu/Khôi phục, Model, Gemini Key) |
| `src/components/LeftResourcePanel.tsx` | Panel trái 3 tầng (tải Mẫu 3 bắt buộc, Mẫu bài giảng & Mô tả AI, tải Mẫu 4 bắt buộc, Soạn bài) |
| `src/components/CenterWorkbench.tsx` | Panel giữa (6 AI Agents, Sơ đồ 6 bước, Cổng duyệt 1, Xem trước 5 tab + Bản GV/SV) |
| `src/components/RightMaterialsPanel.tsx` | Panel phải (Danh sách học liệu, Hỏi/Đọc/Kiểm/Sửa, Xuất GV/SV/PPTX/PDF/Audio/Video/ZIP) |
| `src/components/TemplateGuideModal.tsx` | Hộp thoại tải 7 biểu mẫu sản phẩm & chỉnh Lời mô tả cho AI |
| `src/components/ApiKeyModal.tsx` | Hộp thoại nhập Gemini API Key cá nhân kèm hướng dẫn 4 bước cho người mới |
| `src/services/geminiService.ts` | Gọi Gemini 3.x / TTS trực tiếp + fallback `/api/*`, bơm `formatClassicTemplateGuidanceForAi()` vào 6 Agents |
| `src/utils/exporters.ts` | Xuất DOCX (Bản GV & Bản SV ẩn đáp án), PPTX, Excel Ma trận/Lịch/Câu hỏi, gói ZIP trọn bộ |
| `src/obe/*` | Thư viện chuẩn OBE (9 mẫu mặc định, parser Mẫu 3/4, xuất form trắng `.docx`/`.xlsx`, validator, RBAC) |
| `src/index.css` | Font chữ, quy chuẩn focus-clearing placeholder, scrollbar gọn |
| `tests/obe.test.ts` | Bộ kiểm thử tự động 15 nhóm (`TC01–TC17`) |
| `vercel.json` | Cấu hình SPA rewrite, security headers và cache headers tối ưu cho Vercel Free |

---

## 5. Lịch sử thay đổi chính trên nhánh `dev` (so với `main` `86fcd3d`)

1. `cc6ea21` — Dọn file/thư viện thừa, nén logo, lazy-load toàn bộ thư viện nặng, nâng cấp Gemini 3.x & TTS gọi trực tiếp trình duyệt để tối ưu Vercel Free.
2. `db12faf` — Triển khai lõi OBE (parser, validator, phân quyền, xuất file, bộ test `TC01–TC15`).
3. `bfd3daa` — Tự động hiện nhãn `TEST · dev` và tiêu đề `[TEST]` trên trang test.
4. `dedbefb` — Thêm hướng dẫn 4 bước lấy Gemini API Key miễn phí & nút ẩn/hiện key trong `ApiKeyModal`.
5. `262854b` — Bổ sung bộ biểu mẫu chuẩn, phần mô tả quy tắc cho AI và xuất form `.docx`/`.xlsx`.
6. `498e162` — Hợp nhất toàn bộ cải tiến OBE trực tiếp vào quy trình 3 cột cũ (bỏ tab tách riêng).
7. `0b1caeb` — Rút gọn mạnh giao diện, bỏ phần rườm rà, gom biểu mẫu & mô tả AI vào `TemplateGuideModal`.
8. `fb0f680` — Chuẩn hóa kích thước nút/ô/cỡ chữ toàn trang và làm placeholder tự ẩn ngay khi đặt chuột vào ô.
9. `53d111c` — Bắt buộc giảng viên tải lên tệp Mẫu 3 (PLO) & Mẫu 4 (CLO) trước khi chạy 6 AI Agents.

---

## 6. Lệnh kiểm thử & Quy trình đưa lên trang chính (khi người dùng chốt)

### Kiểm tra trước khi đẩy `dev`

```powershell
npm run lint
npm test
npm run build
```

### Khi người dùng xác nhận bản test đã ổn và yêu cầu đưa lên trang chính (`main`)

```bash
git checkout main
git pull origin main
git merge dev
git push origin main
git checkout dev
```

*(Vercel sẽ tự động build `main` lên `https://baigiang.vutech.edu.vn` và `https://vutech-teacher.vercel.app`, tự động ẩn nhãn `TEST · dev`.)*
