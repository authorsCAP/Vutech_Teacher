import type { ObeStudioState, TeachingTemplate } from "./types";
import { extractTemplatePlaceholders } from "./validation";

const DB_NAME = "vutech_digital_materials_db";
const DB_VERSION = 2; // Non-destructive upgrade from v1: preserves workspace_store, adds obe_studio_store
const LEGACY_STORE_NAME = "workspace_store";
const OBE_STORE_NAME = "obe_studio_store";
const OBE_RECORD_KEY = "obe_studio_state_v2";
const OBE_LOCAL_FALLBACK_KEY = "vutech_obe_studio_fallback_v2";

function makeTpl(
  partial: Omit<
    TeachingTemplate,
    "version" | "status" | "isReferenceDefault" | "noticeLabel" | "placeholders" | "updatedAt"
  > & { updatedAt: number }
): TeachingTemplate {
  return {
    ...partial,
    version: 1,
    status: "approved",
    isReferenceDefault: true,
    noticeLabel: "Mẫu tham khảo – có thể sửa theo biểu mẫu chính thức của trường",
    placeholders: extractTemplatePlaceholders(partial.content),
  };
}

/**
 * Bộ 9 biểu mẫu chuẩn hóa theo đúng kiến trúc OBE 6 tầng:
 * Mẫu 3 (CTĐT), Mẫu 4 (Đề cương), Ma trận PLO-CLO, Lịch giảng dạy,
 * Giáo án từng buổi, Slide bài giảng, Bài tập thực hành, Ngân hàng câu hỏi, Ma trận đánh giá/Rubric.
 * Mỗi mẫu đều kèm mô tả chi tiết & quy tắc từng mục (`aiInstructions`, `sectionRules`) để AI hiểu và làm theo.
 */
export function createDefaultReferenceTemplates(ownerId = "shared"): TeachingTemplate[] {
  const now = Date.now();
  return [
    makeTpl({
      id: "tpl_ref_program_m3_v1",
      name: "Mẫu 3 – Chương trình đào tạo (CTĐT & PLO)",
      kind: "program_m3",
      description:
        "Biểu mẫu chuẩn để khai báo thông tin ngành đào tạo và danh mục Chuẩn đầu ra Chương trình đào tạo (PLO).",
      aiInstructions:
        "Khi trích xuất hoặc rà soát Mẫu 3: giữ NGUYÊN VĂN mã PLO (PLO1, PLO2...) và nội dung mô tả chuẩn đầu ra; phân nhóm rõ Kiến thức / Kỹ năng / Mức tự chủ & trách nhiệm nếu tài liệu có nêu; tuyệt đối không tự sáng tác thêm PLO mới ngoài văn bản gốc.",
      sectionRules: [
        {
          id: "r_m3_1",
          title: "1. Thông tin chung CTĐT",
          requirement: "Ghi rõ Mã ngành, Tên ngành, Trình độ, Phiên bản/Năm áp dụng, Đơn vị quản lý.",
          example: "Mã ngành: 7480201 | Công nghệ Thông tin | v2026 | Khoa CNTT",
        },
        {
          id: "r_m3_2",
          title: "2. Danh mục Chuẩn đầu ra PLO",
          requirement: "Mỗi dòng 1 chuẩn đầu ra theo định dạng 'PLO<số>: <mô tả nguyên văn>'.",
          example: "PLO1: Vận dụng kiến thức nền tảng khoa học máy tính để giải quyết bài toán kỹ thuật.",
        },
        {
          id: "r_m3_3",
          title: "3. Quy ước thang đóng góp",
          requirement: "Nêu rõ thang I/R/M hoặc thang 0–3 dùng cho ma trận PLO–CLO toàn CTĐT.",
          example: "I (Giới thiệu), R (Củng cố), M (Thành thạo)",
        },
      ],
      content: [
        "MẪU 3 – CHƯƠNG TRÌNH ĐÀO TẠO (CHUẨN ĐẦU RA PLO)",
        "Tên ngành / CTĐT: {{PROGRAM_NAME}} | Mã ngành: {{PROGRAM_CODE}}",
        "Phiên bản / Năm áp dụng: {{PROGRAM_VERSION}} | Đơn vị: {{FACULTY}}",
        "Thang ma trận đóng góp: I / R / M",
        "",
        "DANH MỤC CHUẨN ĐẦU RA CHƯƠNG TRÌNH ĐÀO TẠO (PLO):",
        "PLO1: [Mô tả chuẩn đầu ra kiến thức nền tảng...]",
        "PLO2: [Mô tả chuẩn đầu ra kỹ năng chuyên môn / thiết kế / phân tích...]",
        "PLO3: [Mô tả chuẩn đầu ra kỹ năng công cụ / báo cáo / làm việc nhóm...]",
        "PLO4: [Mô tả chuẩn đầu ra đạo đức nghề nghiệp & năng lực tự chủ...]",
      ].join("\n"),
      fontFamily: "Times New Roman",
      fontSizePt: 13,
      ownerId,
      updatedAt: now,
    }),

    makeTpl({
      id: "tpl_ref_syllabus_m4_v1",
      name: "Mẫu 4 – Đề cương chi tiết học phần (CLO)",
      kind: "syllabus_m4",
      description:
        "Biểu mẫu chuẩn cho Đề cương chi tiết học phần gồm tín chỉ, phân bổ số tiết, CLO, danh mục chương và bảng trọng số đánh giá 100%.",
      aiInstructions:
        "Khi trích xuất Mẫu 4: lấy chính xác mã/tên học phần, tín chỉ, phân bổ số tiết (LT/TH/TL/Tự học) và nguyên văn CLO kèm mức Bloom. Nếu tài liệu không ghi rõ số tiết hoặc trọng số thì đánh dấu thiếu (missingFields), KHÔNG tự bịa số liệu. Tổng trọng số đánh giá phải đối chiếu đúng 100%.",
      sectionRules: [
        {
          id: "r_m4_1",
          title: "1. Thông tin học phần & Số tiết",
          requirement: "Mã HP, Tên HP, Tín chỉ, Phân bổ Lý thuyết / Thực hành / Thảo luận / Tự học, Tiên quyết.",
          example: "KTPM101 | Kiểm thử phần mềm | 3 TC (30 LT, 15 TH)",
        },
        {
          id: "r_m4_2",
          title: "2. Chuẩn đầu ra học phần (CLO)",
          requirement: "Mỗi dòng bắt đầu bằng 'CLO<số>:' theo sau là động từ đo lường được theo thang Bloom.",
          example: "CLO2: Thiết kế test case theo kỹ thuật phân lớp tương đương và giá trị biên.",
        },
        {
          id: "r_m4_3",
          title: "3. Cấu trúc chương mục & Trọng số đánh giá",
          requirement: "Liệt kê Chương 1..N và bảng thành phần điểm (Chuyên cần/Giữa kỳ/Cuối kỳ) tổng đúng 100%.",
          example: "Quá trình 20% (CLO1) + Thực hành 30% (CLO2) + Cuối kỳ 50% (CLO1, CLO2, CLO3) = 100%",
        },
      ],
      content: [
        "MẪU 4 – ĐỀ CƯƠNG CHI TIẾT HỌC PHẦN",
        "Mã học phần: {{COURSE_CODE}} | Tên học phần: {{COURSE_NAME}}",
        "Số tín chỉ: {{CREDITS}} TC | Phân bổ tiết: Lý thuyết 30, Thực hành 15, Thảo luận 0, Tự học 0",
        "Học phần tiên quyết: [Ghi tên học phần tiên quyết nếu có]",
        "",
        "CHUẨN ĐẦU RA HỌC PHẦN (CLO):",
        "CLO1: [Động từ Bloom + mô tả chuẩn đầu ra 1]",
        "CLO2: [Động từ Bloom + mô tả chuẩn đầu ra 2]",
        "CLO3: [Động từ Bloom + mô tả chuẩn đầu ra 3]",
        "",
        "NỘI DUNG CÁC CHƯƠNG:",
        "Chương 1: [Tên chương 1]",
        "Chương 2: [Tên chương 2]",
        "Chương 3: [Tên chương 3]",
        "",
        "ĐÁNH GIÁ HỌC PHẦN (Tổng = 100%):",
        "- Chuyên cần & Bài tập: 20% (CLO1)",
        "- Thực hành / Kiểm tra giữa kỳ: 30% (CLO2)",
        "- Thi / Báo cáo cuối kỳ: 50% (CLO1, CLO2, CLO3)",
      ].join("\n"),
      fontFamily: "Times New Roman",
      fontSizePt: 13,
      ownerId,
      updatedAt: now,
    }),

    makeTpl({
      id: "tpl_ref_matrix_v1",
      name: "Mẫu Ma trận liên kết PLO – CLO",
      kind: "plo_clo_matrix",
      description:
        "Biểu mẫu quy định cách ánh xạ mức độ đóng góp giữa CLO của học phần và PLO của CTĐT kèm minh chứng.",
      aiInstructions:
        "Khi AI gợi ý ma trận PLO–CLO: chỉ chọn mức đóng góp hợp lệ theo thang CTĐT (I/R/M hoặc 1/2/3), giải thích ngắn gọn căn cứ ngữ nghĩa và nêu minh chứng đánh giá cụ thể. Tuyệt đối KHÔNG ghi đè các ô đã được giảng viên phê duyệt.",
      sectionRules: [
        {
          id: "r_mat_1",
          title: "1. Ánh xạ mức độ đóng góp",
          requirement: "Hàng là CLO, cột là PLO; chỉ đánh dấu những cặp có liên kết thực chất.",
          example: "CLO2 -> PLO2 (Mức R: Củng cố kỹ năng thiết kế & kiểm thử)",
        },
        {
          id: "r_mat_2",
          title: "2. Minh chứng đánh giá kèm theo",
          requirement: "Ghi rõ bài tập, lab hoặc câu hỏi kiểm tra chứng minh mức đóng góp.",
          example: "Bảng test case thực hành tuần 2 (Rubric 10 điểm)",
        },
      ],
      content: [
        "MA TRẬN LIÊN KẾT CHUẨN ĐẦU RA PLO – CLO",
        "Học phần: {{COURSE_CODE}} — {{COURSE_NAME}}",
        "Quy ước mức đóng góp: I (Giới thiệu) · R (Củng cố) · M (Thành thạo)",
        "Bảng ánh xạ: {{CLO_LIST}}",
      ].join("\n\n"),
      fontFamily: "Times New Roman",
      fontSizePt: 12,
      ownerId,
      updatedAt: now,
    }),

    makeTpl({
      id: "tpl_ref_lesson_plan_v1",
      name: "Mẫu Giáo án chi tiết từng buổi (OBE)",
      kind: "lesson_plan",
      description:
        "Mẫu giáo án chi tiết theo buổi học, đảm bảo khớp chuẩn CLO, tổng số phút buổi học và trích dẫn tài liệu nguồn.",
      aiInstructions:
        "Viết bằng tiếng Việt học thuật chuẩn mực đại học. Tổng số phút các hoạt động trong phần II PHẢI KHỚP CHÍNH XÁC tổng thời lượng buổi học ({{DURATION_MINUTES}} phút). Mỗi hoạt động ghi rõ song song việc của Giảng viên và việc của Sinh viên, gắn đúng mã CLO và trích dẫn nguồn từ học liệu được cấp quyền.",
      sectionRules: [
        {
          id: "r_lp_1",
          title: "1. Khởi động & Ôn tập (10–15% thời lượng)",
          requirement: "Nêu tình huống thực tế hoặc câu hỏi kiểm tra bài cũ để kết nối sang bài mới.",
          example: "Đặt câu hỏi tại sao không thể kiểm thử vét cạn mọi đầu vào (15 phút).",
        },
        {
          id: "r_lp_2",
          title: "2. Giảng giải lý thuyết & Ví dụ (35–40% thời lượng)",
          requirement: "Giải thích bản chất khái niệm/công thức, có tối thiểu 1 ví dụ minh họa bám giáo trình.",
          example: "Phân tích kỹ thuật EP & BVA trên ví dụ nhập điểm 0..10 (Trang 12).",
        },
        {
          id: "r_lp_3",
          title: "3. Hoạt động thực hành / Thảo luận nhóm (35–40% thời lượng)",
          requirement: "Thiết kế nhiệm vụ thực hành cụ thể cho sinh viên để đạt mức Bloom của CLO.",
          example: "Nhóm 3 SV thiết kế tối thiểu 8 test case cho form đăng ký tín chỉ.",
        },
        {
          id: "r_lp_4",
          title: "4. Tổng kết, Lượng giá & Giao nhiệm vụ (10–15% thời lượng)",
          requirement: "Chốt điểm cốt lõi, kiểm tra nhanh gắn CLO và giao bài tự học chuẩn bị buổi sau.",
          example: "Trắc nghiệm nhanh 2 câu + chấm chéo bảng test case theo rubric.",
        },
      ],
      content: [
        "TRƯỜNG ĐẠI HỌC CÔNG NGHỆ KỸ THUẬT VINH (VUTECH)",
        "GIÁO ÁN CHI TIẾT THEO BUỔI (CHUẨN OBE)",
        "Học phần: {{COURSE_CODE}} — {{COURSE_NAME}} ({{CREDITS}} TC)",
        "Tuần {{WEEK}} · Buổi {{SESSION_ORDER}} · Thời lượng: {{DURATION_MINUTES}} phút",
        "Tên bài: {{LESSON_TITLE}}",
        "Chuẩn đầu ra học phần (CLO): {{CLO_LIST}}",
        "I. Mục tiêu buổi học đo lường được:\n{{OBJECTIVES}}",
        "II. Tiến trình hoạt động dạy & học (GV / SV / Thời lượng):\n{{ACTIVITIES}}",
        "III. Lượng giá & Minh chứng CLO:\n{{ASSESSMENTS}}",
        "IV. Giáo trình & Nguồn trích dẫn:\n{{SOURCES}}",
      ].join("\n\n"),
      fontFamily: "Times New Roman",
      fontSizePt: 13,
      ownerId,
      updatedAt: now,
    }),

    makeTpl({
      id: "tpl_ref_slide_v1",
      name: "Mẫu Slide bài giảng (PPTX)",
      kind: "slide",
      description:
        "Biểu mẫu cấu trúc bộ Slide thuyết trình sư phạm cô đọng (3–5 ý ngắn/slide, có ví dụ, gợi ý sơ đồ và ghi chú lời giảng).",
      aiInstructions:
        "Mỗi slide chỉ trình bày 3–5 gạch đầu dòng súc tích (tối đa 15 từ/ý, tuyệt đối không viết đoạn văn dài lên slide). Bắt buộc điền đầy đủ: mục tiêu slide, ví dụ minh họa thực tế, gợi ý sơ đồ/biểu đồ bằng văn bản và phần Speaker Notes chi tiết dành riêng cho giảng viên (sẽ tự ẩn khi xuất bản Sinh viên).",
      sectionRules: [
        {
          id: "r_sl_1",
          title: "Slide 1: Bìa & Mục tiêu buổi học",
          requirement: "Tên bài, học phần, liệt kê rõ CLO và mục tiêu sinh viên đạt được sau buổi học.",
        },
        {
          id: "r_sl_2",
          title: "Slide nội dung trọng tâm",
          requirement: "Mỗi slide giải quyết 1 ý/kỹ thuật chính + 1 ví dụ cụ thể + gợi ý sơ đồ minh họa.",
        },
        {
          id: "r_sl_3",
          title: "Slide Thực hành & Tổng kết",
          requirement: "Nêu đề bài thực hành tại lớp, tiêu chí nộp bài và 3 điểm ghi nhớ cốt lõi.",
        },
      ],
      content: [
        "Slide 1 (Bìa): {{COURSE_CODE}} — {{COURSE_NAME}} | {{LESSON_TITLE}}",
        "Slide 2 (Mục tiêu & CLO): {{CLO_LIST}}",
        "Slide 3..N (Nội dung & Ví dụ): {{ACTIVITIES}}",
        "Slide cuối (Tổng kết & Nguồn): {{SOURCES}}",
      ].join("\n"),
      fontFamily: "Arial",
      fontSizePt: 18,
      ownerId,
      updatedAt: now,
    }),

    makeTpl({
      id: "tpl_ref_schedule_v1",
      name: "Mẫu Lịch trình giảng dạy học phần",
      kind: "schedule",
      description:
        "Biểu mẫu phân bổ lịch trình giảng dạy từng tuần/buổi bám sát tổng tiết đề cương và phủ toàn bộ CLO.",
      aiInstructions:
        "Khi AI đề xuất lịch trình: tổng số tiết Lý thuyết, Thực hành, Thảo luận, Tự học của toàn bộ các buổi PHẢI BẰNG CHÍNH XÁC tổng tiết trong Mẫu 4. Mỗi CLO của học phần phải xuất hiện ở ít nhất 1 buổi dạy; ghi rõ nhiệm vụ trước, trong và sau buổi học.",
      sectionRules: [
        {
          id: "r_sch_1",
          title: "1. Phân bổ thời gian & Số tiết",
          requirement: "Ghi rõ Tuần, Buổi, Ngày, Chương/Mục, LT/TH/TL/Tự học khớp đề cương.",
        },
        {
          id: "r_sch_2",
          title: "2. Liên kết CLO & Hoạt động",
          requirement: "Mỗi buổi gắn mã CLO cụ thể, phương pháp dạy học và hình thức đánh giá tương ứng.",
        },
      ],
      content: [
        "LỊCH TRÌNH GIẢNG DẠY HỌC PHẦN: {{COURSE_CODE}} — {{COURSE_NAME}}",
        "Học kỳ: {{TERM}} · Tổng số tuần: {{TOTAL_WEEKS}}",
        "Chi tiết lịch các buổi:\n{{SESSIONS_TABLE}}",
      ].join("\n\n"),
      fontFamily: "Times New Roman",
      fontSizePt: 12,
      ownerId,
      updatedAt: now,
    }),

    makeTpl({
      id: "tpl_ref_lab_v1",
      name: "Mẫu Bài tập thực hành / Phiếu Lab",
      kind: "lab",
      description:
        "Biểu mẫu bài thực hành kỹ thuật gồm chuẩn bị công cụ, quy trình từng bước, sản phẩm nộp và rubric chấm điểm.",
      aiInstructions:
        "Thiết kế bài thực hành có tính ứng dụng thực tế cao, chia thành các bước thực hiện rõ ràng (Bước 1, Bước 2...), nêu rõ dữ liệu đầu vào/công cụ cần chuẩn bị, sản phẩm sinh viên phải nộp và Rubric chấm điểm chi tiết (tách hướng dẫn đáp án vào chế độ giảng viên để không lộ ở bản Sinh viên).",
      sectionRules: [
        {
          id: "r_lab_1",
          title: "1. Mục tiêu & Chuẩn bị môi trường",
          requirement: "Gắn CLO thực hành, liệt kê phần mềm/dụng cụ/dữ liệu mẫu cần có trước khi vào phòng máy.",
        },
        {
          id: "r_lab_2",
          title: "2. Các bước thực hiện & Sản phẩm nộp",
          requirement: "Hướng dẫn từng bước từ dễ đến khó + định dạng file/báo cáo sinh viên cần nộp.",
        },
        {
          id: "r_lab_3",
          title: "3. Rubric chấm & Đáp án mẫu (chỉ bản GV)",
          requirement: "Phân bổ thang điểm rõ theo tiêu chí (tổng 10 điểm) và lời giải tham khảo cho giảng viên.",
        },
      ],
      content: [
        "PHIẾU BÀI TẬP THỰC HÀNH / LAB",
        "Học phần: {{COURSE_CODE}} — {{COURSE_NAME}} | Tuần {{WEEK}} · Buổi {{SESSION_ORDER}}",
        "Tên bài thực hành: {{LESSON_TITLE}}",
        "CLO đánh giá: {{CLO_LIST}}",
        "1. Mục tiêu & Chuẩn bị:\n{{OBJECTIVES}}",
        "2. Nội dung & Các bước thực hiện:\n{{ACTIVITIES}}",
        "3. Sản phẩm nộp & Rubric chấm điểm:\n{{ASSESSMENTS}}",
      ].join("\n\n"),
      fontFamily: "Times New Roman",
      fontSizePt: 13,
      ownerId,
      updatedAt: now,
    }),

    makeTpl({
      id: "tpl_ref_qbank_v1",
      name: "Mẫu Ngân hàng câu hỏi theo CLO & Bloom",
      kind: "question_bank",
      description:
        "Biểu mẫu chuẩn hóa câu hỏi trắc nghiệm và tự luận gắn mã CLO, bậc thang Bloom, độ khó, đáp án và giải thích.",
      aiInstructions:
        "Mỗi câu hỏi BẮT BUỘC gắn đúng mã CLO hợp lệ, mức Bloom, độ khó (easy/medium/hard), điểm dương, đáp án chuẩn, lời giải thích ngắn gọn và nguồn trích dẫn. Câu trắc nghiệm có 4 phương án A/B/C/D không trùng lặp, chỉ có 1 đáp án đúng duy nhất.",
      sectionRules: [
        {
          id: "r_qb_1",
          title: "1. Câu hỏi trắc nghiệm (MCQ)",
          requirement: "Câu dẫn rõ ràng, 4 phương án nhiễu hợp lý, ghi đúng chỉ mục đáp án và lời giải thích.",
        },
        {
          id: "r_qb_2",
          title: "2. Câu hỏi tự luận / Tình huống",
          requirement: "Đề bài gắn tình huống kỹ thuật thực tế, kèm hướng dẫn đáp án và rubric phân điểm từng ý.",
        },
      ],
      content: [
        "NGÂN HÀNG CÂU HỎI ĐÁNH GIÁ CHUẨN ĐẦU RA",
        "Học phần: {{COURSE_CODE}} — {{COURSE_NAME}}",
        "Danh sách CLO: {{CLO_LIST}}",
        "Hệ thống câu hỏi & Rubric:\n{{ASSESSMENTS}}",
      ].join("\n\n"),
      fontFamily: "Times New Roman",
      fontSizePt: 13,
      ownerId,
      updatedAt: now,
    }),

    makeTpl({
      id: "tpl_ref_rubric_v1",
      name: "Mẫu Ma trận đánh giá & Rubric chấm điểm",
      kind: "rubric",
      description:
        "Biểu mẫu xây dựng ma trận đề kiểm tra theo CLO × Mức Bloom và bảng Rubric chấm điểm theo 4 mức đạt.",
      aiInstructions:
        "Xây dựng bảng ma trận đánh giá thể hiện rõ tỷ trọng điểm phân bổ theo từng CLO và bậc nhận thức Bloom. Rubric mô tả cụ thể tiêu chí định lượng ở 4 mức: Giỏi (85–100%), Khá (70–84%), Đạt (50–69%), Chưa đạt (<50%).",
      sectionRules: [
        {
          id: "r_rub_1",
          title: "1. Ma trận phân bổ điểm CLO × Bloom",
          requirement: "Chỉ rõ số câu và tổng điểm cho từng CLO sao cho tổng điểm khớp cấu trúc đề.",
        },
        {
          id: "r_rub_2",
          title: "2. Bảng tiêu chí chấm Rubric 4 mức",
          requirement: "Mô tả hành vi/sản phẩm đo lường được ở từng mức điểm để chấm công bằng, minh bạch.",
        },
      ],
      content: [
        "MA TRẬN ĐÁNH GIÁ & RUBRIC CHẤM ĐIỂM",
        "Học phần: {{COURSE_CODE}} — {{COURSE_NAME}}",
        "Chuẩn đầu ra đánh giá: {{CLO_LIST}}",
        "Chi tiết ma trận & Rubric:\n{{ASSESSMENTS}}",
      ].join("\n\n"),
      fontFamily: "Times New Roman",
      fontSizePt: 12,
      ownerId,
      updatedAt: now,
    }),
  ];
}

export function createEmptyObeState(): ObeStudioState {
  return {
    schemaVersion: 2,
    programs: [],
    programVersions: [],
    programOutcomes: [],
    courseVersions: [],
    courseOutcomes: [],
    outcomeMappings: [],
    templates: createDefaultReferenceTemplates(),
    resources: [],
    resourceChunks: [],
    teachingPlans: [],
    teachingSessions: [],
    artifacts: [],
    revisions: [],
    assessmentBank: [],
    generationJobs: [],
    reviewRecords: [],
    auditLogs: [],
  };
}

function openObeDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB không khả dụng trên môi trường này."));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(LEGACY_STORE_NAME)) {
        db.createObjectStore(LEGACY_STORE_NAME);
      }
      if (!db.objectStoreNames.contains(OBE_STORE_NAME)) {
        db.createObjectStore(OBE_STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("Không mở được IndexedDB."));
  });
}

function mergeTemplatesWithDefaults(
  loaded: TeachingTemplate[] | undefined,
  defaults: TeachingTemplate[]
): TeachingTemplate[] {
  if (!Array.isArray(loaded) || loaded.length === 0) return defaults;
  const normalized = loaded.map((t) => {
    const refDefault = defaults.find((d) => d.id === t.id || d.kind === t.kind);
    return {
      ...t,
      description: t.description ?? refDefault?.description ?? "",
      aiInstructions: t.aiInstructions ?? refDefault?.aiInstructions ?? "",
      sectionRules: Array.isArray(t.sectionRules)
        ? t.sectionRules
        : refDefault?.sectionRules ?? [],
    };
  });
  const existingKinds = new Set(normalized.map((t) => t.kind));
  const missingDefaults = defaults.filter((d) => !existingKinds.has(d.kind));
  return [...normalized, ...missingDefaults];
}

function normalizeLoadedState(raw: Partial<ObeStudioState> | undefined): ObeStudioState {
  const base = createEmptyObeState();
  if (!raw || typeof raw !== "object") return base;
  return {
    schemaVersion: 2,
    programs: Array.isArray(raw.programs) ? raw.programs : [],
    programVersions: Array.isArray(raw.programVersions) ? raw.programVersions : [],
    programOutcomes: Array.isArray(raw.programOutcomes) ? raw.programOutcomes : [],
    courseVersions: Array.isArray(raw.courseVersions) ? raw.courseVersions : [],
    courseOutcomes: Array.isArray(raw.courseOutcomes) ? raw.courseOutcomes : [],
    outcomeMappings: Array.isArray(raw.outcomeMappings) ? raw.outcomeMappings : [],
    templates: mergeTemplatesWithDefaults(raw.templates, base.templates),
    resources: Array.isArray(raw.resources) ? raw.resources : [],
    resourceChunks: Array.isArray(raw.resourceChunks) ? raw.resourceChunks : [],
    teachingPlans: Array.isArray(raw.teachingPlans) ? raw.teachingPlans : [],
    teachingSessions: Array.isArray(raw.teachingSessions) ? raw.teachingSessions : [],
    artifacts: Array.isArray(raw.artifacts) ? raw.artifacts : [],
    revisions: Array.isArray(raw.revisions) ? raw.revisions : [],
    assessmentBank: Array.isArray(raw.assessmentBank) ? raw.assessmentBank : [],
    generationJobs: Array.isArray(raw.generationJobs) ? raw.generationJobs : [],
    reviewRecords: Array.isArray(raw.reviewRecords) ? raw.reviewRecords : [],
    auditLogs: Array.isArray(raw.auditLogs) ? raw.auditLogs : [],
  };
}

export async function loadObeState(): Promise<ObeStudioState> {
  try {
    const db = await openObeDatabase();
    try {
      return await new Promise<ObeStudioState>((resolve) => {
        const tx = db.transaction(OBE_STORE_NAME, "readonly");
        const store = tx.objectStore(OBE_STORE_NAME);
        const req = store.get(OBE_RECORD_KEY);
        req.onsuccess = () => {
          if (req.result) {
            resolve(normalizeLoadedState(req.result as Partial<ObeStudioState>));
          } else {
            try {
              const fb = localStorage.getItem(OBE_LOCAL_FALLBACK_KEY);
              resolve(
                fb
                  ? normalizeLoadedState(JSON.parse(fb) as Partial<ObeStudioState>)
                  : createEmptyObeState()
              );
            } catch {
              resolve(createEmptyObeState());
            }
          }
        };
        req.onerror = () => resolve(createEmptyObeState());
      });
    } finally {
      db.close();
    }
  } catch {
    try {
      const fb = localStorage.getItem(OBE_LOCAL_FALLBACK_KEY);
      return fb
        ? normalizeLoadedState(JSON.parse(fb) as Partial<ObeStudioState>)
        : createEmptyObeState();
    } catch {
      return createEmptyObeState();
    }
  }
}

export async function saveObeState(state: ObeStudioState): Promise<void> {
  try {
    const db = await openObeDatabase();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(OBE_STORE_NAME, "readwrite");
        const store = tx.objectStore(OBE_STORE_NAME);
        const req = store.put(state, OBE_RECORD_KEY);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
      return;
    } finally {
      db.close();
    }
  } catch {
    try {
      localStorage.setItem(OBE_LOCAL_FALLBACK_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota limits
    }
  }
}

export async function rollbackObeStoreOnly(): Promise<ObeStudioState> {
  const empty = createEmptyObeState();
  try {
    localStorage.removeItem(OBE_LOCAL_FALLBACK_KEY);
  } catch {
    // ignore
  }
  await saveObeState(empty);
  return empty;
}
