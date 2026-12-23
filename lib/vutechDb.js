import fs from "node:fs";
import path from "node:path";
import { Pool } from "pg";

/**
 * Tầng truy cập CSDL PostgreSQL chuẩn (Zero Vendor Lock-in):
 * - Hoạt động giống nhau 100% trên Neon Postgres Free, Supabase Postgres Free
 *   và PostgreSQL cài nội bộ trên Server nhà trường VUTECH (Docker / Linux / Windows).
 * - Chỉ phụ thuộc biến môi trường `DATABASE_URL` (hoặc `POSTGRES_URL`).
 */

let envFilesLoaded = false;

export function loadLocalEnvFilesIfNeeded() {
  if (envFilesLoaded) return;
  envFilesLoaded = true;
  if (
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.VUTECH_DATABASE_URL
  ) {
    return;
  }
  const cwd = process.cwd();
  for (const name of [".env.local", ".env"]) {
    const filePath = path.join(cwd, name);
    if (!fs.existsSync(filePath)) continue;
    try {
      const content = fs.readFileSync(filePath, "utf8");
      for (const rawLine of content.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || line.startsWith("#")) continue;
        const eqIdx = line.indexOf("=");
        if (eqIdx <= 0) continue;
        const key = line.slice(0, eqIdx).trim();
        let val = line.slice(eqIdx + 1).trim();
        if (
          (val.startsWith('"') && val.endsWith('"')) ||
          (val.startsWith("'") && val.endsWith("'"))
        ) {
          val = val.slice(1, -1);
        }
        if (key && process.env[key] === undefined) {
          process.env[key] = val;
        }
      }
    } catch {
      // Ignore unreadable env file
    }
  }
}

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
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
  )`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS password_updated_at BIGINT`,
  `CREATE TABLE IF NOT EXISTS plo_sets (
    id           TEXT PRIMARY KEY,
    user_email   TEXT NOT NULL REFERENCES users(email) ON DELETE CASCADE,
    label        TEXT NOT NULL,
    raw_text     TEXT NOT NULL,
    plo_items    JSONB NOT NULL DEFAULT '[]'::jsonb,
    file_name    TEXT,
    is_active    BOOLEAN NOT NULL DEFAULT FALSE,
    saved_at     BIGINT NOT NULL,
    updated_at   BIGINT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_plo_sets_user ON plo_sets(user_email, saved_at DESC)`,
  `CREATE TABLE IF NOT EXISTS lesson_templates (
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
  )`,
  `CREATE INDEX IF NOT EXISTS idx_lesson_templates_user ON lesson_templates(user_email, updated_at DESC)`,
  `CREATE TABLE IF NOT EXISTS courses (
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
  )`,
  `CREATE INDEX IF NOT EXISTS idx_courses_user ON courses(user_email, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS course_schedules (
    course_id      TEXT PRIMARY KEY REFERENCES courses(id) ON DELETE CASCADE,
    user_email     TEXT NOT NULL REFERENCES users(email) ON DELETE CASCADE,
    schedule_type  TEXT NOT NULL DEFAULT 'theory',
    start_date     TEXT NOT NULL DEFAULT '',
    end_date       TEXT NOT NULL DEFAULT '',
    schedule_json  JSONB NOT NULL,
    updated_at     BIGINT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_course_schedules_user ON course_schedules(user_email)`,
  `CREATE TABLE IF NOT EXISTS lesson_inputs (
    input_key               TEXT PRIMARY KEY,
    user_email              TEXT NOT NULL REFERENCES users(email) ON DELETE CASCADE,
    course_id               TEXT NOT NULL,
    lesson_title            TEXT NOT NULL,
    selected_session_number INTEGER,
    supplementary_docs      JSONB NOT NULL DEFAULT '[]'::jsonb,
    lecturer_ideas          TEXT NOT NULL DEFAULT '',
    allow_standard_fallback BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at              BIGINT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_lesson_inputs_user_course ON lesson_inputs(user_email, course_id, updated_at DESC)`,
  `CREATE TABLE IF NOT EXISTS lessons_materials (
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
  )`,
  `CREATE INDEX IF NOT EXISTS idx_lessons_materials_user ON lessons_materials(user_email, updated_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_lessons_materials_course_title ON lessons_materials(user_email, course_id, lesson_title)`,
  `CREATE TABLE IF NOT EXISTS quality_audit_runs (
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
  )`,
  `CREATE INDEX IF NOT EXISTS idx_quality_audit_runs_mat ON quality_audit_runs(material_id, run_index ASC)`,
  `CREATE TABLE IF NOT EXISTS approved_versions (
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
  )`,
  `CREATE INDEX IF NOT EXISTS idx_approved_versions_mat ON approved_versions(material_id, approved_at DESC)`,
];

let cachedPool = null;
let cachedConnStr = "";
let schemaInitialized = false;

export function getDatabaseUrl() {
  if (process.env.VUTECH_SKIP_ENV_FILE !== "1") {
    loadLocalEnvFilesIfNeeded();
  }
  return (
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.VUTECH_DATABASE_URL ||
    ""
  ).trim();
}

export function isDatabaseConfigured() {
  return Boolean(getDatabaseUrl());
}

function shouldUseSsl(connectionString) {
  const mode = (process.env.PGSSLMODE || "").toLowerCase();
  if (mode === "disable") return false;
  if (mode === "require" || mode === "verify-full") return { rejectUnauthorized: false };
  if (/sslmode=disable/i.test(connectionString)) return false;
  if (/sslmode=require|supabase\.co|supabase\.com|neon\.tech|amazonaws\.com|render\.com/i.test(connectionString)) {
    return { rejectUnauthorized: false };
  }
  if (/localhost|127\.0\.0\.1|@postgres:|@db:/i.test(connectionString)) {
    return false;
  }
  return { rejectUnauthorized: false };
}

function detectDbDeploymentLabel(connectionString) {
  if (!connectionString) return "CSDL cục bộ trình duyệt";
  if (/supabase\.co|supabase\.com/i.test(connectionString)) return "PostgreSQL (Supabase)";
  if (/neon\.tech/i.test(connectionString)) return "PostgreSQL (Neon)";
  if (/localhost|127\.0\.0\.1|@postgres:|@db:/i.test(connectionString)) {
    return "PostgreSQL (Server nội bộ VUTECH)";
  }
  return "PostgreSQL (Server từ xa)";
}

function getPool() {
  const connStr = getDatabaseUrl();
  if (!connStr) return null;
  if (cachedPool && cachedConnStr === connStr) {
    return cachedPool;
  }
  cachedConnStr = connStr;
  schemaInitialized = false;
  cachedPool = new Pool({
    connectionString: connStr,
    ssl: shouldUseSsl(connStr),
    max: Number(process.env.PG_POOL_MAX) || 5,
    idleTimeoutMillis: 20_000,
    connectionTimeoutMillis: 10_000,
  });
  return cachedPool;
}

export async function ensureDatabaseSchema(pool) {
  if (schemaInitialized) return;
  const client = await pool.connect();
  try {
    for (const stmt of SCHEMA_STATEMENTS) {
      await client.query(stmt);
    }
    schemaInitialized = true;
  } finally {
    client.release();
  }
}

export function normalizeUserEmail(raw) {
  const clean = String(raw || "").trim().toLowerCase();
  if (!clean || clean.length > 180) return "";
  return clean;
}

function makeScopedId(userEmail, rawId) {
  const cleanId = String(rawId || "").trim();
  const prefix = `${userEmail}::`;
  return cleanId.startsWith(prefix) ? cleanId : `${prefix}${cleanId}`;
}

function stripScopedId(userEmail, scopedId) {
  const prefix = `${userEmail}::`;
  const text = String(scopedId || "");
  return text.startsWith(prefix) ? text.slice(prefix.length) : text;
}

function stripHeavyMediaForDb(material) {
  if (!material || typeof material !== "object") return material;
  const keepHeavy = (process.env.STORAGE_MODE || "").toLowerCase() === "local_disk";
  const maxInlineLen = keepHeavy ? 12_000_000 : 350_000;
  const clone = { ...material };
  if (Array.isArray(clone.pdfJpgPages) && clone.pdfJpgPages.length > 0 && !keepHeavy) {
    clone.pdfJpgPages = undefined;
  }
  if (typeof clone.audioDataUrl === "string" && clone.audioDataUrl.length > maxInlineLen) {
    clone.audioDataUrl = undefined;
  }
  if (typeof clone.videoDataUrl === "string" && clone.videoDataUrl.length > maxInlineLen) {
    clone.videoDataUrl = undefined;
  }
  return clone;
}

function stripHeavyArtifactForDb(artifact) {
  if (!artifact || typeof artifact !== "object") return artifact;
  const keepHeavy = (process.env.STORAGE_MODE || "").toLowerCase() === "local_disk";
  const maxInlineLen = keepHeavy ? 12_000_000 : 350_000;
  const clone = { ...artifact };
  if (typeof clone.audioDataUrl === "string" && clone.audioDataUrl.length > maxInlineLen) {
    clone.audioDataUrl = undefined;
  }
  if (typeof clone.videoDataUrl === "string" && clone.videoDataUrl.length > maxInlineLen) {
    clone.videoDataUrl = undefined;
  }
  return clone;
}

export function getDbPool() {
  return getPool();
}

export async function getDatabaseStatus() {
  const connStr = getDatabaseUrl();
  if (!connStr) {
    return {
      status: 200,
      body: {
        configured: false,
        connected: false,
        provider: "local_only",
        label: "CSDL cục bộ (chưa cấu hình DATABASE_URL)",
        storageMode: (process.env.STORAGE_MODE || "db_inline").toLowerCase(),
      },
    };
  }

  const pool = getPool();
  try {
    await ensureDatabaseSchema(pool);
    const res = await pool.query("SELECT NOW() AS server_time");
    return {
      status: 200,
      body: {
        configured: true,
        connected: true,
        provider: "postgresql",
        label: detectDbDeploymentLabel(connStr),
        storageMode: (process.env.STORAGE_MODE || "db_inline").toLowerCase(),
        serverTime: res.rows[0]?.server_time || new Date().toISOString(),
      },
    };
  } catch (err) {
    return {
      status: 200,
      body: {
        configured: true,
        connected: false,
        provider: "postgresql",
        label: detectDbDeploymentLabel(connStr),
        error: err instanceof Error ? err.message : String(err),
      },
    };
  }
}

export async function loadWorkspaceFromDb(rawEmail) {
  const userEmail = normalizeUserEmail(rawEmail);
  if (!userEmail) {
    return { status: 400, body: { error: "Thiếu email tài khoản giảng viên." } };
  }

  const pool = getPool();
  if (!pool) {
    return {
      status: 200,
      body: {
        configured: false,
        connected: false,
        exists: false,
        data: null,
      },
    };
  }

  try {
    await ensureDatabaseSchema(pool);
    const userRes = await pool.query("SELECT email, updated_at FROM users WHERE email = $1", [
      userEmail,
    ]);
    if (userRes.rows.length === 0) {
      return {
        status: 200,
        body: {
          configured: true,
          connected: true,
          exists: false,
          label: detectDbDeploymentLabel(getDatabaseUrl()),
          data: null,
        },
      };
    }

      const [
      ploRes,
      tplRes,
      courseRes,
      schedRes,
      inputRes,
      matRes,
      approvedRes,
      auditRes,
    ] = await Promise.all([
      pool.query(
        "SELECT * FROM plo_sets WHERE user_email = $1 ORDER BY saved_at DESC",
        [userEmail]
      ),
      pool.query(
        "SELECT * FROM lesson_templates WHERE user_email = $1 ORDER BY updated_at DESC",
        [userEmail]
      ),
      pool.query(
        "SELECT * FROM courses WHERE user_email = $1 ORDER BY created_at DESC",
        [userEmail]
      ),
      pool.query("SELECT * FROM course_schedules WHERE user_email = $1", [
        userEmail,
      ]),
      pool.query(
        "SELECT * FROM lesson_inputs WHERE user_email = $1 ORDER BY updated_at DESC",
        [userEmail]
      ),
      pool.query(
        "SELECT * FROM lessons_materials WHERE user_email = $1 ORDER BY updated_at DESC",
        [userEmail]
      ),
      pool.query(
        "SELECT * FROM approved_versions WHERE user_email = $1 ORDER BY approved_at DESC",
        [userEmail]
      ),
      pool.query(
        "SELECT * FROM quality_audit_runs WHERE user_email = $1 ORDER BY run_index ASC",
        [userEmail]
      ),
    ]);

    const ploSets = ploRes.rows.map((r) => ({
      id: stripScopedId(userEmail, r.id),
      label: r.label,
      rawText: r.raw_text,
      ploItems: Array.isArray(r.plo_items) ? r.plo_items : [],
      fileName: r.file_name || undefined,
      savedAt: Number(r.saved_at) || Date.now(),
      _isActive: Boolean(r.is_active),
    }));
    const activePloObj = ploSets.find((x) => x._isActive) || ploSets[0] || null;
    const cleanPloSets = ploSets.map(({ _isActive: _unused, ...rest }) => rest);

    const templateLibrary = tplRes.rows.map((r) => ({
      templateId: stripScopedId(userEmail, r.id),
      label: r.label || undefined,
      source: r.source === "ai" ? "ai" : "upload",
      fileName: r.file_name || undefined,
      content: r.content,
      originalDocxBase64: r.original_docx_base64 || undefined,
      detectedHeadings: Array.isArray(r.detected_headings) ? r.detected_headings : [],
      updatedAt: Number(r.updated_at) || Date.now(),
      _isActive: Boolean(r.is_active),
    }));
    const activeTplObj =
      templateLibrary.find((x) => x._isActive) || templateLibrary[0] || null;
    const cleanTemplates = templateLibrary.map(({ _isActive: _unused, ...rest }) => rest);

    const scheduleByCourseId = new Map();
    for (const s of schedRes.rows) {
      const cId = stripScopedId(userEmail, s.course_id);
      if (s.schedule_json && typeof s.schedule_json === "object") {
        scheduleByCourseId.set(cId, s.schedule_json);
      }
    }

    const courses = courseRes.rows.map((r) => {
      const cId = stripScopedId(userEmail, r.id);
      return {
        id: cId,
        code: r.code,
        name: r.name,
        credits: Number(r.credits) || 3,
        faculty: r.faculty || "",
        syllabusText: r.syllabus_text || "",
        syllabusFileName: r.syllabus_file_name || undefined,
        clos: Array.isArray(r.clos) ? r.clos : [],
        chapters: Array.isArray(r.chapters) ? r.chapters : [],
        syllabusLessons: Array.isArray(r.syllabus_lessons) ? r.syllabus_lessons : undefined,
        mainTextbookText: r.main_textbook_text ?? undefined,
        mainTextbookFileName: r.main_textbook_file_name || undefined,
        mainTextbookSavedAt: r.main_textbook_saved_at
          ? Number(r.main_textbook_saved_at)
          : undefined,
        schedule: scheduleByCourseId.get(cId),
        createdAt: Number(r.created_at) || Date.now(),
      };
    });

    const lessonInputs = {};
    for (const row of inputRes.rows) {
      const cleanKey = stripScopedId(userEmail, row.input_key);
      lessonInputs[cleanKey] = {
        inputKey: cleanKey,
        courseId: row.course_id,
        lessonTitle: row.lesson_title,
        selectedScheduleSessionNumber:
          row.selected_session_number !== null &&
          row.selected_session_number !== undefined
            ? Number(row.selected_session_number)
            : null,
        supplementaryDocs: Array.isArray(row.supplementary_docs)
          ? row.supplementary_docs
          : [],
        lecturerIdeas: row.lecturer_ideas || "",
        allowStandardKnowledgeFallback: Boolean(row.allow_standard_fallback),
        updatedAt: Number(row.updated_at) || Date.now(),
      };
    }

    const approvedByMaterialId = new Map();
    for (const a of approvedRes.rows) {
      const matId = stripScopedId(userEmail, a.material_id);
      const list = approvedByMaterialId.get(matId) || [];
      if (a.artifact_json && typeof a.artifact_json === "object") {
        list.push(a.artifact_json);
      }
      approvedByMaterialId.set(matId, list);
    }

    const auditsByMaterialId = new Map();
    for (const q of auditRes.rows) {
      const matId = stripScopedId(userEmail, q.material_id);
      const list = auditsByMaterialId.get(matId) || [];
      if (q.audit_json && typeof q.audit_json === "object") {
        list.push(q.audit_json);
      }
      auditsByMaterialId.set(matId, list);
    }

    const materials = matRes.rows.map((r) => {
      const matId = stripScopedId(userEmail, r.id);
      const payload =
        r.material_json && typeof r.material_json === "object"
          ? { ...r.material_json }
          : {};
      const approvedList = approvedByMaterialId.get(matId);
      if (approvedList && approvedList.length > 0) {
        payload.approvedArtifacts = approvedList;
      }
      const auditList = auditsByMaterialId.get(matId);
      if (auditList && auditList.length > 0) {
        payload.qualityAuditRuns = auditList;
      }
      payload.id = matId;
      return payload;
    });

    return {
      status: 200,
      body: {
        configured: true,
        connected: true,
        exists: true,
        label: detectDbDeploymentLabel(getDatabaseUrl()),
        updatedAt: Number(userRes.rows[0].updated_at) || Date.now(),
        data: {
          ploData: activePloObj
            ? {
                id: activePloObj.id,
                label: activePloObj.label,
                rawText: activePloObj.rawText,
                ploItems: activePloObj.ploItems,
                fileName: activePloObj.fileName,
                savedAt: activePloObj.savedAt,
              }
            : null,
          ploSets: cleanPloSets,
          activePloSetId: activePloObj?.id || null,
          templateData: activeTplObj
            ? {
                templateId: activeTplObj.templateId,
                label: activeTplObj.label,
                content: activeTplObj.content,
                source: activeTplObj.source,
                fileName: activeTplObj.fileName,
                originalDocxBase64: activeTplObj.originalDocxBase64,
                detectedHeadings: activeTplObj.detectedHeadings,
                updatedAt: activeTplObj.updatedAt,
              }
            : null,
          templateLibrary: cleanTemplates,
          activeTemplateId: activeTplObj?.templateId || null,
          courses,
          lessonInputs,
          materials,
        },
      },
    };
  } catch (err) {
    return {
      status: 500,
      body: {
        configured: true,
        connected: false,
        error: err instanceof Error ? err.message : String(err),
      },
    };
  }
}

export async function saveWorkspaceToDb(payload) {
  const user = payload?.user;
  const data = payload?.data;
  const userEmail = normalizeUserEmail(user?.email);
  if (!userEmail) {
    return { status: 400, body: { error: "Thiếu thông tin email tài khoản giảng viên." } };
  }
  if (!data || typeof data !== "object") {
    return { status: 400, body: { error: "Thiếu dữ liệu workspace để lưu vào CSDL." } };
  }

  const pool = getPool();
  if (!pool) {
    return {
      status: 200,
      body: {
        configured: false,
        connected: false,
        saved: false,
        label: "CSDL cục bộ (chưa cấu hình DATABASE_URL)",
      },
    };
  }

  const now = Date.now();
  try {
    await ensureDatabaseSchema(pool);
    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      // 1. Upsert lecturer account
      await client.query(
        `INSERT INTO users (email, uid, display_name, role, org_unit, photo_url, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (email) DO UPDATE SET
           display_name = EXCLUDED.display_name,
           role = EXCLUDED.role,
           org_unit = EXCLUDED.org_unit,
           photo_url = EXCLUDED.photo_url,
           updated_at = EXCLUDED.updated_at`,
        [
          userEmail,
          String(user?.uid || `local_${userEmail}`),
          String(user?.displayName || userEmail),
          String(user?.role || "lecturer"),
          String(user?.orgUnit || "VUTECH"),
          user?.photoURL || null,
          now,
          now,
        ]
      );

      // 2. Sync PLO sets (multi-library)
      const ploSets = Array.isArray(data.ploSets) && data.ploSets.length > 0
        ? data.ploSets
        : data.ploData
          ? [
              {
                ...data.ploData,
                id: data.ploData.id || `plo_${data.ploData.savedAt || now}`,
                label:
                  data.ploData.label ||
                  data.ploData.fileName ||
                  "Bộ chuẩn đầu ra PLO mặc định",
              },
            ]
          : [];
      const activePloId = data.activePloSetId || data.ploData?.id || ploSets[0]?.id || "";
      const keptPloIds = [];
      for (const item of ploSets) {
        const rawId = item.id || `plo_${item.savedAt || now}`;
        const scopedId = makeScopedId(userEmail, rawId);
        keptPloIds.push(scopedId);
        await client.query(
          `INSERT INTO plo_sets (id, user_email, label, raw_text, plo_items, file_name, is_active, saved_at, updated_at)
           VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8, $9)
           ON CONFLICT (id) DO UPDATE SET
             label = EXCLUDED.label,
             raw_text = EXCLUDED.raw_text,
             plo_items = EXCLUDED.plo_items,
             file_name = EXCLUDED.file_name,
             is_active = EXCLUDED.is_active,
             saved_at = EXCLUDED.saved_at,
             updated_at = EXCLUDED.updated_at`,
          [
            scopedId,
            userEmail,
            String(item.label || item.fileName || "Bộ chuẩn đầu ra PLO"),
            String(item.rawText || ""),
            JSON.stringify(Array.isArray(item.ploItems) ? item.ploItems : []),
            item.fileName || null,
            rawId === activePloId,
            Number(item.savedAt) || now,
            now,
          ]
        );
      }
      if (keptPloIds.length > 0) {
        await client.query(
          "DELETE FROM plo_sets WHERE user_email = $1 AND NOT (id = ANY($2::text[]))",
          [userEmail, keptPloIds]
        );
      } else {
        await client.query("DELETE FROM plo_sets WHERE user_email = $1", [userEmail]);
      }

      // 3. Sync Lesson Template Library
      const templates = Array.isArray(data.templateLibrary) && data.templateLibrary.length > 0
        ? data.templateLibrary
        : data.templateData
          ? [
              {
                ...data.templateData,
                templateId:
                  data.templateData.templateId || `tpl_${data.templateData.updatedAt || now}`,
              },
            ]
          : [];
      const activeTplId =
        data.activeTemplateId ||
        data.templateData?.templateId ||
        templates[0]?.templateId ||
        "";
      const keptTplIds = [];
      for (const tpl of templates) {
        const rawId = tpl.templateId || `tpl_${tpl.updatedAt || now}`;
        const scopedId = makeScopedId(userEmail, rawId);
        keptTplIds.push(scopedId);
        await client.query(
          `INSERT INTO lesson_templates (id, user_email, label, source, file_name, content, original_docx_base64, detected_headings, is_active, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10)
           ON CONFLICT (id) DO UPDATE SET
             label = EXCLUDED.label,
             source = EXCLUDED.source,
             file_name = EXCLUDED.file_name,
             content = EXCLUDED.content,
             original_docx_base64 = EXCLUDED.original_docx_base64,
             detected_headings = EXCLUDED.detected_headings,
             is_active = EXCLUDED.is_active,
             updated_at = EXCLUDED.updated_at`,
          [
            scopedId,
            userEmail,
            String(
              tpl.label ||
                tpl.fileName ||
                (tpl.source === "ai" ? "Mẫu thiết kế AI VUTECH" : "Mẫu bài giảng VUTECH")
            ),
            tpl.source === "ai" ? "ai" : "upload",
            tpl.fileName || null,
            String(tpl.content || ""),
            tpl.originalDocxBase64 || null,
            JSON.stringify(Array.isArray(tpl.detectedHeadings) ? tpl.detectedHeadings : []),
            rawId === activeTplId,
            Number(tpl.updatedAt) || now,
          ]
        );
      }
      if (keptTplIds.length > 0) {
        await client.query(
          "DELETE FROM lesson_templates WHERE user_email = $1 AND NOT (id = ANY($2::text[]))",
          [userEmail, keptTplIds]
        );
      } else {
        await client.query("DELETE FROM lesson_templates WHERE user_email = $1", [
          userEmail,
        ]);
      }

      // 4. Sync Courses & Schedules
      const courses = Array.isArray(data.courses) ? data.courses : [];
      const keptCourseIds = [];
      const keptScheduleCourseIds = [];
      for (const course of courses) {
        const scopedCourseId = makeScopedId(userEmail, course.id);
        keptCourseIds.push(scopedCourseId);
        await client.query(
          `INSERT INTO courses (
             id, user_email, code, name, credits, faculty, syllabus_text, syllabus_file_name,
             clos, chapters, syllabus_lessons, main_textbook_text, main_textbook_file_name,
             main_textbook_saved_at, created_at
           )
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10::jsonb,$11::jsonb,$12,$13,$14,$15)
           ON CONFLICT (id) DO UPDATE SET
             code = EXCLUDED.code,
             name = EXCLUDED.name,
             credits = EXCLUDED.credits,
             faculty = EXCLUDED.faculty,
             syllabus_text = EXCLUDED.syllabus_text,
             syllabus_file_name = EXCLUDED.syllabus_file_name,
             clos = EXCLUDED.clos,
             chapters = EXCLUDED.chapters,
             syllabus_lessons = EXCLUDED.syllabus_lessons,
             main_textbook_text = EXCLUDED.main_textbook_text,
             main_textbook_file_name = EXCLUDED.main_textbook_file_name,
             main_textbook_saved_at = EXCLUDED.main_textbook_saved_at`,
          [
            scopedCourseId,
            userEmail,
            String(course.code || ""),
            String(course.name || ""),
            Number(course.credits) || 3,
            String(course.faculty || ""),
            String(course.syllabusText || ""),
            course.syllabusFileName || null,
            JSON.stringify(Array.isArray(course.clos) ? course.clos : []),
            JSON.stringify(Array.isArray(course.chapters) ? course.chapters : []),
            JSON.stringify(Array.isArray(course.syllabusLessons) ? course.syllabusLessons : []),
            course.mainTextbookText ?? null,
            course.mainTextbookFileName || null,
            course.mainTextbookSavedAt ? Number(course.mainTextbookSavedAt) : null,
            Number(course.createdAt) || now,
          ]
        );

        if (course.schedule && typeof course.schedule === "object") {
          keptScheduleCourseIds.push(scopedCourseId);
          await client.query(
            `INSERT INTO course_schedules (course_id, user_email, schedule_type, start_date, end_date, schedule_json, updated_at)
             VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)
             ON CONFLICT (course_id) DO UPDATE SET
               schedule_type = EXCLUDED.schedule_type,
               start_date = EXCLUDED.start_date,
               end_date = EXCLUDED.end_date,
               schedule_json = EXCLUDED.schedule_json,
               updated_at = EXCLUDED.updated_at`,
            [
              scopedCourseId,
              userEmail,
              String(course.schedule.scheduleType || "theory"),
              String(course.schedule.startDate || ""),
              String(course.schedule.endDate || ""),
              JSON.stringify(course.schedule),
              Number(course.schedule.updatedAt) || now,
            ]
          );
        }
      }
      if (keptScheduleCourseIds.length > 0) {
        await client.query(
          "DELETE FROM course_schedules WHERE user_email = $1 AND NOT (course_id = ANY($2::text[]))",
          [userEmail, keptScheduleCourseIds]
        );
      } else {
        await client.query("DELETE FROM course_schedules WHERE user_email = $1", [
          userEmail,
        ]);
      }
      if (keptCourseIds.length > 0) {
        await client.query(
          "DELETE FROM courses WHERE user_email = $1 AND NOT (id = ANY($2::text[]))",
          [userEmail, keptCourseIds]
        );
      } else {
        await client.query("DELETE FROM courses WHERE user_email = $1", [userEmail]);
      }

      // 5. Sync Lesson Inputs (Tài liệu bổ sung + Ý tưởng GV theo từng bài)
      const lessonInputs =
        data.lessonInputs && typeof data.lessonInputs === "object"
          ? Object.values(data.lessonInputs)
          : [];
      const keptInputKeys = [];
      for (const inp of lessonInputs) {
        if (!inp || !inp.inputKey) continue;
        const scopedKey = makeScopedId(userEmail, inp.inputKey);
        keptInputKeys.push(scopedKey);
        await client.query(
          `INSERT INTO lesson_inputs (
             input_key, user_email, course_id, lesson_title, selected_session_number,
             supplementary_docs, lecturer_ideas, allow_standard_fallback, updated_at
           )
           VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9)
           ON CONFLICT (input_key) DO UPDATE SET
             course_id = EXCLUDED.course_id,
             lesson_title = EXCLUDED.lesson_title,
             selected_session_number = EXCLUDED.selected_session_number,
             supplementary_docs = EXCLUDED.supplementary_docs,
             lecturer_ideas = EXCLUDED.lecturer_ideas,
             allow_standard_fallback = EXCLUDED.allow_standard_fallback,
             updated_at = EXCLUDED.updated_at`,
          [
            scopedKey,
            userEmail,
            String(inp.courseId || ""),
            String(inp.lessonTitle || ""),
            inp.selectedScheduleSessionNumber ?? null,
            JSON.stringify(Array.isArray(inp.supplementaryDocs) ? inp.supplementaryDocs : []),
            String(inp.lecturerIdeas || ""),
            Boolean(inp.allowStandardKnowledgeFallback),
            Number(inp.updatedAt) || now,
          ]
        );
      }
      if (keptInputKeys.length > 0) {
        await client.query(
          "DELETE FROM lesson_inputs WHERE user_email = $1 AND NOT (input_key = ANY($2::text[]))",
          [userEmail, keptInputKeys]
        );
      } else {
        await client.query("DELETE FROM lesson_inputs WHERE user_email = $1", [userEmail]);
      }

      // 6. Sync Materials & Approved Versions
      const materials = Array.isArray(data.materials) ? data.materials : [];
      const keptMatIds = [];
      for (const rawMat of materials) {
        if (!rawMat || !rawMat.id) continue;
        const scopedMatId = makeScopedId(userEmail, rawMat.id);
        keptMatIds.push(scopedMatId);
        const approvedList = Array.isArray(rawMat.approvedArtifacts)
          ? rawMat.approvedArtifacts
          : [];
        const lightMat = stripHeavyMediaForDb({
          ...rawMat,
          approvedArtifacts: undefined,
        });

        await client.query(
          `INSERT INTO lessons_materials (
             id, user_email, course_id, course_code, course_name, lesson_title,
             version, version_label, status, rubric_score, rubric_max, rubric_passed,
             material_json, created_at, updated_at
           )
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14,$15)
           ON CONFLICT (id) DO UPDATE SET
             course_id = EXCLUDED.course_id,
             course_code = EXCLUDED.course_code,
             course_name = EXCLUDED.course_name,
             lesson_title = EXCLUDED.lesson_title,
             version = EXCLUDED.version,
             version_label = EXCLUDED.version_label,
             status = EXCLUDED.status,
             rubric_score = EXCLUDED.rubric_score,
             rubric_max = EXCLUDED.rubric_max,
             rubric_passed = EXCLUDED.rubric_passed,
             material_json = EXCLUDED.material_json,
             updated_at = EXCLUDED.updated_at`,
          [
            scopedMatId,
            userEmail,
            String(rawMat.courseId || ""),
            String(rawMat.courseCode || ""),
            String(rawMat.courseName || ""),
            String(rawMat.lessonTitle || ""),
            Number(rawMat.version) || 1,
            String(rawMat.versionLabel || `v${rawMat.version || 1}.0`),
            String(rawMat.status || "Draft"),
            Number(rawMat.rubric?.totalScore) || 0,
            Number(rawMat.rubric?.maxScore) || 28,
            Boolean(rawMat.rubric?.passed),
            JSON.stringify(lightMat),
            Number(rawMat.createdAt) || now,
            Number(rawMat.updatedAt) || now,
          ]
        );

        const keptApprovedIds = [];
        for (const art of approvedList) {
          if (!art || !art.id) continue;
          const scopedArtId = makeScopedId(userEmail, art.id);
          keptApprovedIds.push(scopedArtId);
          const lightArt = stripHeavyArtifactForDb(art);
          await client.query(
            `INSERT INTO approved_versions (
               id, material_id, user_email, format, version_number, file_name,
               summary, applied_template_name, artifact_json, approved_at
             )
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10)
             ON CONFLICT (id) DO UPDATE SET
               file_name = EXCLUDED.file_name,
               summary = EXCLUDED.summary,
               applied_template_name = EXCLUDED.applied_template_name,
               artifact_json = EXCLUDED.artifact_json,
               approved_at = EXCLUDED.approved_at`,
            [
              scopedArtId,
              scopedMatId,
              userEmail,
              String(art.format || "docx"),
              Number(art.versionNumber) || 1,
              String(art.fileName || "BaiGiang_V.1.docx"),
              String(art.summary || ""),
              art.appliedTemplateName || null,
              JSON.stringify(lightArt),
              Number(art.approvedAt) || now,
            ]
          );
        }
        if (keptApprovedIds.length > 0) {
          await client.query(
            "DELETE FROM approved_versions WHERE material_id = $1 AND NOT (id = ANY($2::text[]))",
            [scopedMatId, keptApprovedIds]
          );
        } else {
          await client.query("DELETE FROM approved_versions WHERE material_id = $1", [
            scopedMatId,
          ]);
        }

        // Persist Closed-Loop quality audit runs into quality_audit_runs table
        const auditRuns = Array.isArray(rawMat.qualityAuditRuns)
          ? rawMat.qualityAuditRuns
          : [];
        const keptAuditIds = [];
        for (const runLog of auditRuns) {
          if (!runLog) continue;
          const auditId = makeScopedId(
            userEmail,
            `${rawMat.id}_run_${runLog.runIndex || 1}`
          );
          keptAuditIds.push(auditId);
          await client.query(
            `INSERT INTO quality_audit_runs (
               id, material_id, user_email, run_index, gate3_passed_count, gate3_total_rules,
               rubric_score, rubric_max, verdict, audit_json, created_at
             )
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11)
             ON CONFLICT (id) DO UPDATE SET
               gate3_passed_count = EXCLUDED.gate3_passed_count,
               gate3_total_rules = EXCLUDED.gate3_total_rules,
               rubric_score = EXCLUDED.rubric_score,
               rubric_max = EXCLUDED.rubric_max,
               verdict = EXCLUDED.verdict,
               audit_json = EXCLUDED.audit_json`,
            [
              auditId,
              scopedMatId,
              userEmail,
              Number(runLog.runIndex) || 1,
              Number(runLog.gate3PassedCount) || 0,
              Number(runLog.gate3TotalRules) || 12,
              Number(runLog.rubricScore) || 0,
              Number(runLog.rubricMax) || 28,
              String(runLog.summary || ""),
              JSON.stringify(runLog),
              Number(runLog.createdAt) || now,
            ]
          );
        }
        if (keptAuditIds.length > 0) {
          await client.query(
            "DELETE FROM quality_audit_runs WHERE material_id = $1 AND NOT (id = ANY($2::text[]))",
            [scopedMatId, keptAuditIds]
          );
        } else {
          await client.query("DELETE FROM quality_audit_runs WHERE material_id = $1", [
            scopedMatId,
          ]);
        }
      }

      if (keptMatIds.length > 0) {
        await client.query(
          "DELETE FROM lessons_materials WHERE user_email = $1 AND NOT (id = ANY($2::text[]))",
          [userEmail, keptMatIds]
        );
      } else {
        await client.query("DELETE FROM lessons_materials WHERE user_email = $1", [
          userEmail,
        ]);
      }

      await client.query("COMMIT");
      return {
        status: 200,
        body: {
          configured: true,
          connected: true,
          saved: true,
          label: detectDbDeploymentLabel(getDatabaseUrl()),
          savedAt: now,
          counts: {
            ploSets: ploSets.length,
            templates: templates.length,
            courses: courses.length,
            lessonInputs: lessonInputs.length,
            materials: materials.length,
          },
        },
      };
    } catch (txErr) {
      await client.query("ROLLBACK").catch(() => {});
      throw txErr;
    } finally {
      client.release();
    }
  } catch (err) {
    return {
      status: 500,
      body: {
        configured: true,
        connected: false,
        saved: false,
        error: err instanceof Error ? err.message : String(err),
      },
    };
  }
}
