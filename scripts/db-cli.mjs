#!/usr/bin/env node
/**
 * VUTECH Teacher AI — Công cụ Quản trị & Đồng bộ CSDL PostgreSQL (1 lệnh)
 * Hỗ trợ:
 *   npm run db:status                  -> Kiểm tra kết nối & đếm bản ghi từng bảng
 *   npm run db:init                    -> Khởi tạo đủ 9 bảng chuẩn PostgreSQL
 *   npm run db:export                  -> Xuất toàn bộ CSDL ra file JSON chuẩn để mang sang Server trường
 *   npm run db:import -- <file.json>   -> Nhập nguyên vẹn dữ liệu vào Server PostgreSQL đích (không mất dữ liệu)
 *   npm run db:reset-password -- <email> <mat_khau_moi> -> Đặt lại mật khẩu cho giảng viên khi quên
 */

import fs from "node:fs";
import path from "node:path";
import {
  ensureDatabaseSchema,
  getDatabaseStatus,
  getDbPool,
} from "../lib/vutechDb.js";
import { resetLecturerPasswordAdmin } from "../lib/authEngine.js";

const TABLES_IN_ORDER = [
  "users",
  "plo_sets",
  "lesson_templates",
  "courses",
  "course_schedules",
  "lesson_inputs",
  "lessons_materials",
  "quality_audit_runs",
  "approved_versions",
];

const TABLE_PK = {
  users: "email",
  plo_sets: "id",
  lesson_templates: "id",
  courses: "id",
  course_schedules: "course_id",
  lesson_inputs: "input_key",
  lessons_materials: "id",
  quality_audit_runs: "id",
  approved_versions: "id",
};

const cmd = (process.argv[2] || "status").toLowerCase();
const arg = process.argv[3];
const arg2 = process.argv[4];

async function runStatus() {
  const status = await getDatabaseStatus();
  console.log("=== TRẠNG THÁI CSDL VUTECH TEACHER AI ===");
  console.log(`Nhà cung cấp : ${status.body.label}`);
  console.log(`Kết nối      : ${status.body.connected ? "ĐÃ KẾT NỐI (OK)" : "CHƯA KẾT NỐI"}`);
  if (status.body.error) {
    console.error(`Lỗi          : ${status.body.error}`);
    process.exitCode = 1;
    return;
  }
  if (!status.body.connected) return;

  const pool = getDbPool();
  console.log("\nSố lượng bản ghi theo 9 bảng chuẩn:");
  for (const table of TABLES_IN_ORDER) {
    const res = await pool.query(`SELECT COUNT(*)::int AS total FROM ${table}`);
    console.log(`  - ${table.padEnd(20, " ")} : ${res.rows[0].total} bản ghi`);
  }
}

async function runInit() {
  const pool = getDbPool();
  if (!pool) {
    console.error("Chưa cấu hình DATABASE_URL trong .env / .env.local hoặc biến môi trường.");
    process.exitCode = 1;
    return;
  }
  await ensureDatabaseSchema(pool);
  console.log("Đã khởi tạo & xác thực thành công đủ 9 bảng PostgreSQL chuẩn VUTECH!");
  await runStatus();
}

async function runExport() {
  const pool = getDbPool();
  if (!pool) {
    console.error("Chưa cấu hình DATABASE_URL.");
    process.exitCode = 1;
    return;
  }
  await ensureDatabaseSchema(pool);
  const dump = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    institution: "VUTECH",
    tables: {},
  };
  for (const table of TABLES_IN_ORDER) {
    const res = await pool.query(`SELECT * FROM ${table}`);
    dump.tables[table] = res.rows;
  }
  const datePart = new Date().toISOString().slice(0, 10);
  const outPath = path.resolve(
    arg || `vutech-postgres-dump-${datePart}.json`
  );
  fs.writeFileSync(outPath, JSON.stringify(dump, null, 2), "utf8");
  const totalRows = Object.values(dump.tables).reduce(
    (sum, rows) => sum + rows.length,
    0
  );
  console.log(`Đã xuất ${totalRows} bản ghi từ 9 bảng ra tệp: ${outPath}`);
}

async function runImport() {
  if (!arg) {
    console.error("Vui lòng truyền đường dẫn tệp dump. VD: npm run db:import -- vutech-postgres-dump-2026-12-23.json");
    process.exitCode = 1;
    return;
  }
  const filePath = path.resolve(arg);
  if (!fs.existsSync(filePath)) {
    console.error(`Không tìm thấy tệp: ${filePath}`);
    process.exitCode = 1;
    return;
  }
  const pool = getDbPool();
  if (!pool) {
    console.error("Chưa cấu hình DATABASE_URL đích.");
    process.exitCode = 1;
    return;
  }
  await ensureDatabaseSchema(pool);
  const dump = JSON.parse(fs.readFileSync(filePath, "utf8"));
  if (!dump?.tables || typeof dump.tables !== "object") {
    console.error("Tệp dump không đúng định dạng VUTECH PostgreSQL JSON.");
    process.exitCode = 1;
    return;
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    let importedTotal = 0;
    for (const table of TABLES_IN_ORDER) {
      const rows = Array.isArray(dump.tables[table]) ? dump.tables[table] : [];
      const pk = TABLE_PK[table];
      for (const row of rows) {
        const cols = Object.keys(row);
        if (cols.length === 0) continue;
        const vals = cols.map((col) => {
          const v = row[col];
          if (v !== null && typeof v === "object") return JSON.stringify(v);
          return v;
        });
        const placeholders = cols.map((_, idx) => `$${idx + 1}`).join(", ");
        const updateCols = cols
          .filter((c) => c !== pk)
          .map((c) => `${c} = EXCLUDED.${c}`)
          .join(", ");
        const sql = `INSERT INTO ${table} (${cols.join(", ")}) VALUES (${placeholders}) ON CONFLICT (${pk}) DO UPDATE SET ${updateCols}`;
        await client.query(sql, vals);
        importedTotal++;
      }
    }
    await client.query("COMMIT");
    console.log(`Đã nhập nguyên vẹn ${importedTotal} bản ghi vào CSDL PostgreSQL đích!`);
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

async function runResetPassword() {
  if (!arg || !arg2) {
    console.error(
      "Cú pháp: npm run db:reset-password -- <email_giang_vien> <mat_khau_moi_tu_6_ky_tu>"
    );
    process.exitCode = 1;
    return;
  }
  const res = await resetLecturerPasswordAdmin(arg, arg2);
  if (!res.ok) {
    console.error(`Không thể đặt lại mật khẩu: ${res.error}`);
    process.exitCode = 1;
    return;
  }
  console.log(
    `Đã đặt lại mật khẩu thành công cho "${res.displayName}" (${res.email}) — toàn bộ dữ liệu bài giảng được giữ nguyên và phiên cũ đã tự hủy.`
  );
}

try {
  if (cmd === "init") await runInit();
  else if (cmd === "export") await runExport();
  else if (cmd === "import") await runImport();
  else if (cmd === "reset-password") await runResetPassword();
  else await runStatus();
} catch (err) {
  console.error("Lỗi thao tác CSDL:", err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  const pool = getDbPool();
  if (pool) await pool.end().catch(() => {});
}
