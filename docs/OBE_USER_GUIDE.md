# Hướng dẫn sử dụng phân hệ OBE Teaching Studio

Phân hệ **Xây dựng bài giảng OBE** tích hợp trực tiếp trong hệ thống **VUTECH Teacher AI** (chuyển đổi ngay trên thanh tiêu đề giữa **6 AI Agents** và **Xây dựng bài giảng OBE** mà không ảnh hưởng dữ liệu cũ).

## 1. Đăng nhập, Vai trò & Cấu hình AI

- **Đăng nhập nhanh:** Nhập họ tên, email/khoa (tùy chọn) và chọn vai trò (`Giảng viên`, `Người duyệt`, `Quản trị đào tạo`, hoặc `Sinh viên`).
- **Phân quyền RBAC:**
  - `Admin` / `Giảng viên`: Tạo CTĐT, Đề cương, Ma trận, Học liệu, Lịch trình, Sinh/sửa hồ sơ và xuất đầy đủ bản Giảng viên & Sinh viên.
  - `Người duyệt`: Thẩm định, kiểm tra chất lượng và phê duyệt / yêu cầu chỉnh sửa hồ sơ.
  - `Sinh viên`: Chỉ xem và tải các hồ sơ đã được **phê duyệt + phát hành**; tự động ẩn toàn bộ đáp án, rubric, ghi chú giảng viên và bản nháp.
- **Gemini API Key (tùy chọn):** Bấm **Kết nối Gemini Key** trên thanh tiêu đề để dùng AI trích xuất Mẫu 3/Mẫu 4, gợi ý ma trận, lập lịch, lập dàn ý và sinh hồ sơ. **Khi chưa nhập API Key**, toàn bộ 10 tab vẫn hoạt động đầy đủ ở chế độ nhập tay / khởi tạo bản nháp thủ công.

## 2. Trải nghiệm nhanh bằng Demo nghiệm thu (Kiểm thử phần mềm)

1. Chuyển sang mục **Xây dựng bài giảng OBE** → tab **1. Tổng quan**.
2. Bấm nút **Nạp Demo Kiểm thử phần mềm (Minh họa)**.
3. Hệ thống nạp trọn bộ dữ liệu có nhãn **"Minh họa"** gồm CTĐT CNTT (4 PLO), Học phần `KTPM101` (3 CLO, trọng số 100%, 6 LT + 3 TH), Ma trận PLO–CLO, Giáo trình minh họa (đã chia đoạn chỉ mục), Lịch trình 3 buổi và Giáo án Buổi 2 (Thiết kế test case bằng phân lớp tương đương & giá trị biên).

## 3. Quy trình 10 bước chuẩn OBE

1. **Tổng quan (Dashboard):** Lọc theo Khoa / CTĐT / Học phần / Học kỳ; xem KPI, tỷ lệ **bao phủ thiết kế** (tách riêng Dạy học và Đánh giá, không nhầm với kết quả đạt chuẩn của sinh viên) và danh sách cảnh báo.
2. **CTĐT (PLO – M01):** Tạo CTĐT & phiên bản, chọn thang ma trận (`I/R/M` hoặc `0–3`), tải tệp Mẫu 3 (PDF/DOCX/XLSX/TXT) xem song song và xác nhận trước khi lưu; chống trùng mã PLO trong cùng phiên bản; xuất XLSX.
3. **Học phần (CLO – M02):** Tạo phiên bản học phần gắn với phiên bản CTĐT cụ thể, khai báo số tiết LT/TH/TL/Tự học, học phần tiên quyết, bảng trọng số đánh giá (tự cảnh báo nếu tổng khác 100%), duyệt xác nhận từng CLO. Có thể bấm **Đồng bộ từ Tài nguyên 3 Tầng** để nhập sẵn dữ liệu cũ.
4. **Ma trận CĐR (M03):** Nhấp từng ô CLO × PLO để gán mức, ghi chú, minh chứng và đánh dấu duyệt chính thức. Nút **AI gợi ý** sẽ bỏ qua các ô đã duyệt. Xem thêm Ma trận CLO × Buổi học, CLO × Đánh giá và xuất XLSX 3 sheet.
5. **Kho học liệu (M05):** Tải lên nhiều tệp giáo trình/tài liệu (PDF, DOCX, PPTX, XLSX, TXT, MD; tự chặn file macro `.docm`/`.xlsm`/`.exe`, giới hạn 20 MB). Tìm kiếm đoạn trích dẫn tức thì bằng chỉ mục BM25 cục bộ.
6. **Kho mẫu BG (M04):** Quản lý các biểu mẫu (Giáo án, Slide, Lịch trình, Rubric, Đề thi...), chèn và xem thử placeholder, kiểm tra placeholder chưa điền. Mẫu mặc định luôn ghi rõ *"Mẫu tham khảo – cần đơn vị xác nhận"*.
7. **Lịch trình (M06):** Cấu hình học kỳ, số tuần, ngày nghỉ và **số phút/tiết** theo quy định đơn vị (không cố định 50 phút). Tạo tay, sao chép từ phiên bản trước hoặc nhờ AI đề xuất. Hệ thống tự đối chiếu tổng tiết với đề cương và không tự sửa đề cương gốc. Xuất XLSX và DOCX.
8. **AI Studio BG (M07):** Chọn buổi học → chọn tối đa 8 loại hồ sơ → chọn mẫu & phạm vi tài liệu được phép dùng → nhập yêu cầu → AI lập dàn ý duyệt trước → chạy Job Queue (hỗ trợ hủy, chống tạo trùng). Trong trình biên tập: sửa trực tiếp, **khóa section**, **sinh lại riêng 1 section**, xem **Diff phiên bản** và chuyển nhanh chế độ xem **Bản Giảng viên / Bản Sinh viên**.
9. **Kiểm tra & Phê duyệt (M08):** Chạy kiểm tra quy tắc bằng code trước (chặn CLO sai, lệch tiết, placeholder chưa điền, thiếu đáp án MCQ), hỗ trợ đồng bộ kiểm định Server API `/api/obe/validate` và AI gợi ý Bloom. Chuyển trạng thái `draft → in_review → approved` có nhật ký duyệt. Sửa bản đã duyệt tự động tạo bản nháp phiên bản mới, giữ nguyên bản cũ.
10. **Xuất hồ sơ (M09):** Chọn **Bản Giảng viên** hoặc **Bản Sinh viên**, cỡ chữ Times New Roman (11–14 pt), xuất lẻ DOCX / PPTX / XLSX hoặc xuất cả bộ **ZIP kèm `manifest.json`** theo quy tắc tên file `MAHOCPHAN_TENLOAITAILIEU_TUAN-BUOI_vVERSION.ext`.

## 4. Lưu trữ, Sao lưu & Rollback

- Toàn bộ dữ liệu OBE lưu cục bộ trong IndexedDB (`vutech_digital_materials_db`, version 2, store `obe_studio_store`), hoàn toàn tách biệt với `workspace_store` của luồng 6 AI Agents.
- Nếu cần đặt lại riêng phân hệ OBE, sử dụng nút **Rollback / Đặt lại kho OBE Studio** ở tab **1. Tổng quan** (dữ liệu 6 AI Agents cũ được giữ nguyên 100%).
