-- ============================================================================
-- VUTECH Teacher AI — Sơ đồ CSDL PostgreSQL Chuẩn (8 nhóm bảng quan hệ)
-- Tương thích 100%: Supabase Postgres Free · Neon Postgres Free · Server VUTECH
-- Không phụ thuộc hàm độc quyền nền tảng (Zero Vendor Lock-in).
-- ============================================================================

CREATE TABLE IF NOT EXISTS users (
  email               TEXT PRIMARY KEY,
  uid                 TEXT NOT NULL,
  display_name        TEXT NOT NULL,
  role                TEXT NOT NULL DEFAULT 'lecturer',
  org_unit            TEXT NOT NULL DEFAULT 'VUTECH',
  photo_url           TEXT,
  password_hash       TEXT,
  password_updated_at BIGINT,
  created_at          BIGINT NOT NULL,
  updated_at          BIGINT NOT NULL
);
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_updated_at BIGINT;

-- 1. Thư viện nhiều bộ Chuẩn đầu ra PLO (theo Ngành / CTĐT, không ghi đè)
CREATE TABLE IF NOT EXISTS plo_sets (
  id           TEXT PRIMARY KEY,
  user_email   TEXT NOT NULL REFERENCES users(email) ON DELETE CASCADE,
  label        TEXT NOT NULL,
  raw_text     TEXT NOT NULL,
  plo_items    JSONB NOT NULL DEFAULT '[]'::jsonb,
  file_name    TEXT,
  is_active    BOOLEAN NOT NULL DEFAULT FALSE,
  saved_at     BIGINT NOT NULL,
  updated_at   BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_plo_sets_user ON plo_sets(user_email, saved_at DESC);

-- 2. Thư viện nhiều Mẫu bài giảng chuẩn VUTECH (Lý thuyết / Thực hành / Mẫu Khoa / AI)
CREATE TABLE IF NOT EXISTS lesson_templates (
  id                   TEXT PRIMARY KEY,
  user_email           TEXT NOT NULL REFERENCES users(email) ON DELETE CASCADE,
  label                TEXT NOT NULL,
  source               TEXT NOT NULL DEFAULT 'upload',
  file_name            TEXT,
  content              TEXT NOT NULL,
  original_docx_base64 TEXT,
  detected_headings    JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_active            BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at           BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_lesson_templates_user ON lesson_templates(user_email, updated_at DESC);

-- 3. Danh mục Học phần (Đề cương, CLO, Chương/Bài, Giáo trình chính)
CREATE TABLE IF NOT EXISTS courses (
  id                      TEXT PRIMARY KEY,
  user_email              TEXT NOT NULL REFERENCES users(email) ON DELETE CASCADE,
  code                    TEXT NOT NULL,
  name                    TEXT NOT NULL,
  credits                 INTEGER NOT NULL DEFAULT 3,
  faculty                 TEXT NOT NULL DEFAULT '',
  syllabus_text           TEXT NOT NULL DEFAULT '',
  syllabus_file_name      TEXT,
  clos                    JSONB NOT NULL DEFAULT '[]'::jsonb,
  chapters                JSONB NOT NULL DEFAULT '[]'::jsonb,
  syllabus_lessons        JSONB NOT NULL DEFAULT '[]'::jsonb,
  main_textbook_text      TEXT,
  main_textbook_file_name TEXT,
  main_textbook_saved_at  BIGINT,
  created_at              BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_courses_user ON courses(user_email, created_at DESC);

-- 4. Lịch trình giảng dạy theo Học phần (Lý thuyết / Thực hành, ngày lễ Âm/Dương)
CREATE TABLE IF NOT EXISTS course_schedules (
  course_id      TEXT PRIMARY KEY REFERENCES courses(id) ON DELETE CASCADE,
  user_email     TEXT NOT NULL REFERENCES users(email) ON DELETE CASCADE,
  schedule_type  TEXT NOT NULL DEFAULT 'theory',
  start_date     TEXT NOT NULL DEFAULT '',
  end_date       TEXT NOT NULL DEFAULT '',
  schedule_json  JSONB NOT NULL,
  updated_at     BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_course_schedules_user ON course_schedules(user_email);

-- 5. Hồ sơ đầu vào riêng của từng bài học (Tài liệu bổ sung, Ý tưởng GV — không mất khi F5/đổi máy)
CREATE TABLE IF NOT EXISTS lesson_inputs (
  input_key               TEXT PRIMARY KEY,
  user_email              TEXT NOT NULL REFERENCES users(email) ON DELETE CASCADE,
  course_id               TEXT NOT NULL,
  lesson_title            TEXT NOT NULL,
  selected_session_number INTEGER,
  supplementary_docs      JSONB NOT NULL DEFAULT '[]'::jsonb,
  lecturer_ideas          TEXT NOT NULL DEFAULT '',
  allow_standard_fallback BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at              BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_lesson_inputs_user_course ON lesson_inputs(user_email, course_id, updated_at DESC);

-- 6. Kho Bài giảng & Học liệu số đã tạo (Mở lại chọn ngay, chống chạy lại AI)
CREATE TABLE IF NOT EXISTS lessons_materials (
  id             TEXT PRIMARY KEY,
  user_email     TEXT NOT NULL REFERENCES users(email) ON DELETE CASCADE,
  course_id      TEXT NOT NULL,
  course_code    TEXT NOT NULL DEFAULT '',
  course_name    TEXT NOT NULL DEFAULT '',
  lesson_title   TEXT NOT NULL,
  version        INTEGER NOT NULL DEFAULT 1,
  version_label  TEXT NOT NULL DEFAULT 'v1.0',
  status         TEXT NOT NULL DEFAULT 'Draft',
  rubric_score   INTEGER NOT NULL DEFAULT 0,
  rubric_max     INTEGER NOT NULL DEFAULT 28,
  rubric_passed  BOOLEAN NOT NULL DEFAULT FALSE,
  material_json  JSONB NOT NULL,
  created_at     BIGINT NOT NULL,
  updated_at     BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_lessons_materials_user ON lessons_materials(user_email, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_lessons_materials_course_title ON lessons_materials(user_email, course_id, lesson_title);

-- 7. Nhật ký kiểm định chất lượng theo từng vòng lặp (Gate 3 + Rubric 28 điểm)
CREATE TABLE IF NOT EXISTS quality_audit_runs (
  id                 TEXT PRIMARY KEY,
  material_id        TEXT NOT NULL REFERENCES lessons_materials(id) ON DELETE CASCADE,
  user_email         TEXT NOT NULL REFERENCES users(email) ON DELETE CASCADE,
  run_index          INTEGER NOT NULL DEFAULT 1,
  gate3_passed_count INTEGER NOT NULL DEFAULT 0,
  gate3_total_rules  INTEGER NOT NULL DEFAULT 12,
  rubric_score       INTEGER NOT NULL DEFAULT 0,
  rubric_max         INTEGER NOT NULL DEFAULT 28,
  verdict            TEXT NOT NULL DEFAULT '',
  audit_json         JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at         BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_quality_audit_runs_mat ON quality_audit_runs(material_id, run_index ASC);

-- 8. Phiên bản xuất bản bất biến đã duyệt (V.1, V.2, V.3 theo từng định dạng)
CREATE TABLE IF NOT EXISTS approved_versions (
  id                    TEXT PRIMARY KEY,
  material_id           TEXT NOT NULL REFERENCES lessons_materials(id) ON DELETE CASCADE,
  user_email            TEXT NOT NULL REFERENCES users(email) ON DELETE CASCADE,
  format                TEXT NOT NULL,
  version_number        INTEGER NOT NULL DEFAULT 1,
  file_name             TEXT NOT NULL,
  summary               TEXT NOT NULL DEFAULT '',
  applied_template_name TEXT,
  artifact_json         JSONB NOT NULL,
  approved_at           BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_approved_versions_mat ON approved_versions(material_id, approved_at DESC);
