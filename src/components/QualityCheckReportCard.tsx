import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Code2,
  Download,
  FileCheck2,
  FileJson,
  FileSpreadsheet,
  FolderArchive,
  History,
  Layers,
  Loader2,
  Presentation,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Wrench,
  X,
} from "lucide-react";
import type {
  DigitalMaterial,
  Gate3ValidationReport,
  VutechTemplateData,
} from "../types/vutech";
import {
  downloadContentJsonV3,
  downloadGoogleFormsQuizScript,
  exportFullLessonBundleZip,
  exportPracticeWorksheetDocx,
  exportQualityAuditReportDocx,
  exportQuestionBankDocx,
} from "../utils/dossierExporters";
import { auditAndPolishSlideDeck } from "../utils/slideDeckQuality";
import { ExpandableTextarea } from "./ExpandableTextarea";

interface QualityCheckReportCardProps {
  material: DigitalMaterial;
  activeTemplate?: VutechTemplateData | null;
  liveGate3Report: Gate3ValidationReport;
  aiCheckAutoExpandSeq: number;
  refinementPrompt: string;
  isRefining: boolean;
  isCheckingQuality: boolean;
  isRepairingQuality: boolean;
  isGeneratingDossier: boolean;
  onRefinementPromptChange: (val: string) => void;
  onRefineAndRegrade: () => void;
  onRunAiQualityCheck?: () => void;
  onRunQualityRepairLoop?: () => void;
  onGenerateCustomDossier?: (prompt: string) => Promise<void>;
  onBundleExported?: (fileNames: string[]) => void;
}

type ReportDetailTab = "rubric" | "gate3" | "history";

function formatShortTimestamp(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(
    2,
    "0"
  )} · ${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export const QualityCheckReportCard: React.FC<QualityCheckReportCardProps> = ({
  material,
  activeTemplate = null,
  liveGate3Report,
  aiCheckAutoExpandSeq,
  refinementPrompt,
  isRefining,
  isCheckingQuality,
  isRepairingQuality,
  isGeneratingDossier,
  onRefinementPromptChange,
  onRefineAndRegrade,
  onRunAiQualityCheck,
  onRunQualityRepairLoop,
  onGenerateCustomDossier,
  onBundleExported,
}) => {
  const isFullyPassed =
    material.rubric.passed && liveGate3Report.blockingFailCount === 0;

  const [isReportExpanded, setIsReportExpanded] = useState<boolean>(() => !isFullyPassed);
  const [activeTab, setActiveTab] = useState<ReportDetailTab>("rubric");
  const [showDossierDrawer, setShowDossierDrawer] = useState(false);
  const [customDossierPrompt, setCustomDossierPrompt] = useState("");
  const [isExportingAuditDocx, setIsExportingAuditDocx] = useState(false);
  const [isExportingZip, setIsExportingZip] = useState(false);

  // Tự mở rộng Báo cáo AI Check mỗi khi vừa sinh bài mới, vừa chạy AI Check, hoặc khi chuyển sang bài chưa đạt chuẩn
  useEffect(() => {
    if (aiCheckAutoExpandSeq > 0) {
      setIsReportExpanded(true);
      setActiveTab(liveGate3Report.blockingFailCount > 0 ? "gate3" : "rubric");
    }
  }, [aiCheckAutoExpandSeq, liveGate3Report.blockingFailCount]);

  useEffect(() => {
    if (!isFullyPassed) {
      setIsReportExpanded(true);
    }
  }, [material.id, isFullyPassed]);

  const slideQaReport = useMemo(() => {
    if (!material.slides || material.slides.length === 0) return null;
    return auditAndPolishSlideDeck(material.slides, material, {
      preserveUserEdits: true,
    }).report;
  }, [material]);

  const minCriterionScore = useMemo(() => {
    if (!material.rubric.criteria || material.rubric.criteria.length === 0) return 0;
    return Math.min(...material.rubric.criteria.map((c) => c.score));
  }, [material.rubric.criteria]);

  const failedGate3Rules = useMemo(
    () => liveGate3Report.rules.filter((r) => !r.passed),
    [liveGate3Report.rules]
  );

  const sortedGate3Rules = useMemo(
    () => [
      ...liveGate3Report.rules.filter((r) => !r.passed),
      ...liveGate3Report.rules.filter((r) => r.passed),
    ],
    [liveGate3Report.rules]
  );

  const auditRuns = material.qualityAuditRuns || [];
  const lastCheckTs =
    auditRuns.length > 0
      ? auditRuns[auditRuns.length - 1].createdAt
      : material.updatedAt;

  const totalIssueCount =
    liveGate3Report.blockingFailCount +
    material.rubric.criteria.filter((c) => c.score <= 2).length;

  const handleDownloadAuditReport = async () => {
    setIsExportingAuditDocx(true);
    try {
      await exportQualityAuditReportDocx(material);
    } finally {
      setIsExportingAuditDocx(false);
    }
  };

  const handleDownloadFullZip = async () => {
    setIsExportingZip(true);
    try {
      const files = await exportFullLessonBundleZip(material, activeTemplate);
      onBundleExported?.(files);
    } finally {
      setIsExportingZip(false);
    }
  };

  const appendRecommendationToPrompt = (rec: string) => {
    const clean = rec.trim();
    if (!clean) return;
    if (!refinementPrompt.trim()) {
      onRefinementPromptChange(clean);
    } else if (!refinementPrompt.includes(clean)) {
      onRefinementPromptChange(`${refinementPrompt.trim()}\n- ${clean}`);
    }
  };

  return (
    <section
      aria-label="Báo cáo AI Check Chất lượng và Tinh chỉnh Học liệu"
      className={`bg-white rounded-xl border shadow-2xs overflow-hidden ${
        isFullyPassed ? "border-emerald-200" : "border-amber-300"
      }`}
    >
      {/* 1. BANNER KẾT LUẬN AI CHECK (LUÔN HIỂN THỊ RÕ NGAY KHI MỞ BÀI) */}
      <div
        className={`px-4 py-3 border-b space-y-2.5 ${
          isFullyPassed
            ? "bg-emerald-50/75 border-emerald-200/80"
            : "bg-amber-50/85 border-amber-200"
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            {isFullyPassed ? (
              <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
            ) : (
              <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            )}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  className={`font-display text-xs sm:text-sm font-bold leading-snug ${
                    isFullyPassed ? "text-emerald-950" : "text-amber-950"
                  }`}
                >
                  {isFullyPassed
                    ? "Báo cáo AI Check: KẾT QUẢ ỔN — Đạt chuẩn xuất bản"
                    : `Báo cáo AI Check: CHƯA ĐẠT CHUẨN — Cần khắc phục ${Math.max(1, totalIssueCount)} điểm`}
                </h2>
                <span className="text-[11px] font-medium text-slate-600 tabular-nums">
                  {material.lessonTitle} (v{material.version}) · Kiểm lúc{" "}
                  {formatShortTimestamp(lastCheckTs)}
                </span>
              </div>

              {/* Nhận xét tổng quan trực tiếp từ Agent 6 AI Reviewer */}
              <p className="text-xs text-slate-800 mt-1 leading-relaxed">
                <strong className="text-[#1E3A8A]">Nhận xét AI (Agent 6): </strong>
                {material.rubric.overallVerdict ||
                  (isFullyPassed
                    ? "Bài giảng bám sát chuẩn đầu ra PLO/CLO, đủ cấu trúc 3C và bộ đánh giá."
                    : "Cần bổ sung nội dung theo các tiêu chí chưa đạt bên dưới.")}
              </p>
            </div>
          </div>

          {/* Nút thao tác nhanh trên Báo cáo Check */}
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {onRunAiQualityCheck && (
              <button
                type="button"
                onClick={onRunAiQualityCheck}
                disabled={isCheckingQuality || isRepairingQuality || isRefining}
                title="Chạy lại Cổng 3 (12 luật) + Agent 6 AI thẩm định lại toàn bài (chỉ tốn 1 lượt API)"
                className="h-8 inline-flex items-center gap-1.5 px-2.5 text-xs font-semibold text-[#1E3A8A] bg-white hover:bg-blue-50 border border-blue-300 disabled:opacity-50 rounded-lg transition-colors"
              >
                {isCheckingQuality ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ClipboardCheck className="w-3.5 h-3.5" />
                )}
                <span>{isCheckingQuality ? "AI đang check..." : "AI Check lại (1 API)"}</span>
              </button>
            )}

            {onRunQualityRepairLoop &&
              (!isFullyPassed ||
                liveGate3Report.passedCount < liveGate3Report.totalRules ||
                material.rubric.totalScore < 24) && (
                <button
                  type="button"
                  onClick={onRunQualityRepairLoop}
                  disabled={isRepairingQuality || isCheckingQuality || isRefining}
                  className="h-8 inline-flex items-center gap-1.5 px-2.5 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 disabled:opacity-50 rounded-lg transition-colors"
                >
                  {isRepairingQuality ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Wrench className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {isRepairingQuality ? "Đang tự sửa..." : "Tự sửa 1 vòng đạt chuẩn"}
                  </span>
                </button>
              )}

            <button
              type="button"
              onClick={() => void handleDownloadFullZip()}
              disabled={isExportingZip}
              title="Gói trọn bộ 7 tệp buổi dạy (Giáo án .docx, Slide .pptx, Ngân hàng câu hỏi, Phiếu SV, Biên bản Check, Quiz .js, JSON v3) vào 1 file .zip — 0 lượt API"
              className="h-8 inline-flex items-center gap-1.5 px-2.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-lg transition-colors shadow-2xs"
            >
              {isExportingZip ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FolderArchive className="w-3.5 h-3.5" />
              )}
              <span>{isExportingZip ? "Đang nén .zip..." : "Tải trọn bộ (.zip)"}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleDownloadAuditReport()}
              disabled={isExportingAuditDocx}
              title="Tải Biên bản Kiểm định chất lượng chi tiết (.docx — 0 API)"
              className="h-8 inline-flex items-center gap-1.5 px-2.5 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-50 border border-slate-300 disabled:opacity-50 rounded-lg transition-colors"
            >
              {isExportingAuditDocx ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5 text-[#1E3A8A]" />
              )}
              <span>Biên bản (.docx)</span>
            </button>

            <button
              type="button"
              onClick={() => setShowDossierDrawer((v) => !v)}
              className={`h-8 inline-flex items-center gap-1.5 px-2.5 text-xs font-semibold rounded-lg border transition-colors ${
                showDossierDrawer
                  ? "bg-[#1E3A8A] text-white border-[#1E3A8A]"
                  : "bg-white text-[#1E3A8A] border-blue-200 hover:bg-blue-50"
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Hồ sơ bổ trợ</span>
            </button>

            <button
              type="button"
              onClick={() => setIsReportExpanded((v) => !v)}
              className="h-8 inline-flex items-center gap-1 px-2.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors"
            >
              <span>{isReportExpanded ? "Thu gọn" : "Xem báo cáo"}</span>
              {isReportExpanded ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* 2. DẢI CHỈ SỐ SCORECARD 4 Ô (CLICK ĐỂ MỞ ĐÚNG TAB CHI TIẾT) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
          <button
            type="button"
            onClick={() => {
              setIsReportExpanded(true);
              setActiveTab("rubric");
            }}
            className="p-2 rounded-lg bg-white/95 border border-slate-200 hover:border-[#1E3A8A]/50 text-left transition-colors"
          >
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
              <span className="inline-flex items-center gap-1">
                <Award className="w-3.5 h-3.5 text-[#1E3A8A]" />
                <span>AI Rubric (Agent 6)</span>
              </span>
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                  material.rubric.passed
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-amber-100 text-amber-900"
                }`}
              >
                {material.rubric.passed ? "ĐẠT" : "CHƯA ĐẠT"}
              </span>
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-sm font-bold text-slate-900 tabular-nums">
                {material.rubric.totalScore}/{material.rubric.maxScore}đ
              </span>
              <span className="text-[11px] text-slate-500 tabular-nums">
                (Min tiêu chí: {minCriterionScore}/4)
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsReportExpanded(true);
              setActiveTab("gate3");
            }}
            className="p-2 rounded-lg bg-white/95 border border-slate-200 hover:border-[#1E3A8A]/50 text-left transition-colors"
          >
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                <span>Cổng 3 (12 luật cứng)</span>
              </span>
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                  liveGate3Report.blockingFailCount === 0
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-red-100 text-red-800"
                }`}
              >
                {liveGate3Report.blockingFailCount === 0
                  ? "0 LỖI CHẶN"
                  : `${liveGate3Report.blockingFailCount} LỖI CHẶN`}
              </span>
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-sm font-bold text-slate-900 tabular-nums">
                {liveGate3Report.passedCount}/{liveGate3Report.totalRules} luật
              </span>
              <span className="text-[11px] text-slate-500">
                {failedGate3Rules.length === 0
                  ? "Đạt tuyệt đối"
                  : `${failedGate3Rules.length} mục cần xem`}
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsReportExpanded(true);
              setActiveTab("gate3");
            }}
            className="p-2 rounded-lg bg-white/95 border border-slate-200 hover:border-[#1E3A8A]/50 text-left transition-colors"
          >
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
              <span className="inline-flex items-center gap-1">
                <Presentation className="w-3.5 h-3.5 text-sky-700" />
                <span>Slide Đồ họa QA</span>
              </span>
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                  slideQaReport
                    ? slideQaReport.passed
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-amber-100 text-amber-900"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {slideQaReport
                  ? slideQaReport.passed
                    ? "ỔN"
                    : "CẦN SỬA"
                  : "CHƯA TẠO"}
              </span>
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-sm font-bold text-slate-900 tabular-nums">
                {slideQaReport
                  ? `${slideQaReport.passedCount}/${slideQaReport.totalChecks} tiêu chí`
                  : "Chưa dựng"}
              </span>
              <span className="text-[11px] text-slate-500 truncate">
                {slideQaReport
                  ? `${material.slides?.length || 0} trang · ${slideQaReport.diversityCount} bố cục`
                  : "Mở tab 2 để dựng 0 API"}
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsReportExpanded(true);
              setActiveTab("history");
            }}
            className="p-2 rounded-lg bg-white/95 border border-slate-200 hover:border-[#1E3A8A]/50 text-left transition-colors"
          >
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
              <span className="inline-flex items-center gap-1">
                <History className="w-3.5 h-3.5 text-[#1E3A8A]" />
                <span>Lịch sử kiểm định</span>
              </span>
              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-[#1E3A8A]">
                CSDL
              </span>
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-sm font-bold text-slate-900 tabular-nums">
                {Math.max(1, auditRuns.length)} vòng
              </span>
              <span className="text-[11px] text-slate-500 truncate">
                {auditRuns.length > 0 ? "Đã lưu Neon & cục bộ" : "Kiểm định khởi tạo"}
              </span>
            </div>
          </button>
        </div>
      </div>

      {/* 3. CHI TIẾT BÁO CÁO AI CHECK (3 TAB GỌN GÀNG) */}
      {isReportExpanded && (
        <div className="p-4 border-b border-slate-200 bg-slate-50/40 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
              <button
                type="button"
                onClick={() => setActiveTab("rubric")}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
                  activeTab === "rubric"
                    ? "bg-white text-[#1E3A8A] shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                1. Nhận xét AI &amp; 7 Tiêu chí ({material.rubric.totalScore}/28đ)
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("gate3")}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
                  activeTab === "gate3"
                    ? "bg-white text-[#1E3A8A] shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                2. 12 Luật Cổng 3 ({liveGate3Report.passedCount}/{liveGate3Report.totalRules})
                {slideQaReport ? ` & Slide QA` : ""}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("history")}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
                  activeTab === "history"
                    ? "bg-white text-[#1E3A8A] shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                3. Lịch sử Check ({auditRuns.length})
              </button>
            </div>
          </div>

          {/* TAB 1: RUBRIC 7 TIÊU CHÍ + ĐỀ XUẤT KHẮC PHỤC TỪ AI */}
          {activeTab === "rubric" && (
            <div className="space-y-3">
              {material.rubric.actionableRecommendations &&
                material.rubric.actionableRecommendations.length > 0 && (
                  <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-xl space-y-2">
                    <div className="text-xs font-bold text-[#1E3A8A] flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>
                        Đề xuất cải thiện cụ thể từ AI Reviewer (bấm để đưa thẳng vào ô Tinh chỉnh):
                      </span>
                    </div>
                    <ul className="space-y-1.5">
                      {material.rubric.actionableRecommendations.map((rec, idx) => (
                        <li
                          key={idx}
                          className="flex items-start justify-between gap-2 text-xs text-slate-800 bg-white/90 border border-blue-100 rounded-lg px-2.5 py-1.5"
                        >
                          <span className="leading-relaxed">
                            <strong className="text-[#1E3A8A]">{idx + 1}.</strong> {rec}
                          </span>
                          <button
                            type="button"
                            onClick={() => appendRecommendationToPrompt(rec)}
                            className="px-2 py-0.5 text-[11px] font-semibold text-[#1E3A8A] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded shrink-0"
                          >
                            + Đưa vào ô sửa
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {material.rubric.criteria.map((c, idx) => {
                  const pct = Math.round((c.score / Math.max(1, c.maxScore)) * 100);
                  const isWeak = c.score <= 2;
                  const isStrong = c.score >= c.maxScore;
                  return (
                    <div
                      key={idx}
                      className={`p-2.5 rounded-lg border text-xs bg-white ${
                        isWeak
                          ? "border-amber-300 bg-amber-50/30"
                          : "border-slate-200"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 font-semibold text-slate-900">
                        <span>{c.name}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[11px] font-bold tabular-nums shrink-0 ${
                            isWeak
                              ? "bg-amber-100 text-amber-900"
                              : isStrong
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-blue-50 text-[#1E3A8A]"
                          }`}
                        >
                          {c.score}/{c.maxScore}đ
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            isWeak
                              ? "bg-amber-500"
                              : isStrong
                                ? "bg-emerald-500"
                                : "bg-[#1E3A8A]"
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-slate-600 mt-1.5 leading-relaxed">
                        {c.comment}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 2: 12 QUY TẮC CỔNG 3 + SLIDE QA */}
          {activeTab === "gate3" && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {sortedGate3Rules.map((r) => (
                  <div
                    key={r.id}
                    className={`p-2.5 rounded-lg border text-xs ${
                      r.passed
                        ? "bg-white border-emerald-200 text-slate-800"
                        : "bg-amber-50/80 border-amber-300 text-amber-950"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 font-semibold">
                      <span className="flex items-center gap-1.5">
                        {r.passed ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        )}
                        <span>
                          {r.order}. {r.title}
                        </span>
                      </span>
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                          r.passed
                            ? "bg-emerald-100 text-emerald-800"
                            : r.severity === "blocking"
                              ? "bg-red-100 text-red-800"
                              : "bg-amber-200 text-amber-950"
                        }`}
                      >
                        {r.passed
                          ? "ĐẠT"
                          : r.severity === "blocking"
                            ? "LỖI CHẶN"
                            : "CẢNH BÁO"}
                      </span>
                    </div>
                    <p className="text-[11px] opacity-90 mt-1 leading-relaxed">{r.detail}</p>
                    {!r.passed && r.recommendation && (
                      <div className="mt-1.5 flex items-center justify-between gap-2 pt-1.5 border-t border-amber-200/80">
                        <span className="text-[11px] text-amber-900">
                          <strong>Gợi ý:</strong> {r.recommendation}
                        </span>
                        <button
                          type="button"
                          onClick={() => appendRecommendationToPrompt(r.recommendation || r.detail)}
                          className="px-2 py-0.5 text-[10px] font-semibold bg-white hover:bg-amber-100 border border-amber-300 rounded shrink-0"
                        >
                          + Đưa vào ô sửa
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {slideQaReport && (
                <div className="pt-2 border-t border-slate-200 space-y-2">
                  <div className="text-xs font-bold text-[#1E3A8A] flex items-center gap-1.5">
                    <Presentation className="w-3.5 h-3.5" />
                    <span>
                      Kiểm định chất lượng Slide Đồ họa ({slideQaReport.passedCount}/
                      {slideQaReport.totalChecks} tiêu chí · {material.slides?.length || 0} trang)
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {slideQaReport.checks.map((chk) => (
                      <div
                        key={chk.id}
                        className={`p-2 rounded-lg border text-xs ${
                          chk.passed
                            ? "bg-white border-emerald-200 text-slate-800"
                            : "bg-amber-50 border-amber-300 text-amber-950"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 font-semibold">
                          <span>{chk.title}</span>
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                              chk.passed
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-amber-200 text-amber-950"
                            }`}
                          >
                            {chk.passed ? "ĐẠT" : "CẦN SỬA"}
                          </span>
                        </div>
                        <p className="text-[11px] opacity-85 mt-0.5">{chk.detail}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: LỊCH SỬ CÁC VÒNG LẶP CHECK */}
          {activeTab === "history" && (
            <div className="space-y-2">
              {auditRuns.length === 0 ? (
                <div className="p-3 bg-white border border-slate-200 rounded-lg text-xs text-slate-600">
                  Bài giảng này được kiểm định khi khởi tạo. Bấm{" "}
                  <strong>“AI Check lại (1 API)”</strong> ở góc trên để lưu thêm biên bản kiểm định mới vào CSDL.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {[...auditRuns].reverse().map((run) => (
                    <div
                      key={`${run.runIndex}_${run.createdAt}`}
                      className="p-2.5 bg-white border border-slate-200 rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <span
                          className={`px-2 py-0.5 rounded font-bold text-[11px] shrink-0 ${
                            run.passed
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-amber-100 text-amber-900"
                          }`}
                        >
                          Vòng {run.runIndex}
                        </span>
                        <span className="text-slate-800 break-words">{run.summary}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] shrink-0 tabular-nums">
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold">
                          Cổng 3: {run.gate3PassedCount}/{run.gate3TotalRules}
                        </span>
                        {run.rubricScore > 0 && (
                          <span className="px-2 py-0.5 rounded bg-blue-50 text-[#1E3A8A] font-semibold">
                            Rubric: {run.rubricScore}/{run.rubricMax}đ
                          </span>
                        )}
                        {run.repairedTargets.length > 0 && (
                          <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-200 font-semibold">
                            Sửa: {run.repairedTargets.join(" + ")}
                          </span>
                        )}
                        <span className="text-slate-400">
                          {formatShortTimestamp(run.createdAt)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 4. HỒ SƠ GIẢNG DẠY BỔ TRỢ THEO YÊU CẦU */}
      {showDossierDrawer && (
        <div className="p-3.5 border-b border-blue-200 bg-blue-50/60 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#1E3A8A]">
              Xuất nhanh Bộ Hồ sơ Giảng dạy &amp; Chuẩn trao đổi
            </span>
            <button
              type="button"
              onClick={() => setShowDossierDrawer(false)}
              className="p-1 text-slate-400 hover:text-slate-700 rounded"
              aria-label="Đóng hồ sơ bổ trợ"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => void exportQuestionBankDocx(material)}
              className="h-8 inline-flex items-center gap-1.5 px-2.5 text-xs font-semibold text-slate-800 bg-white hover:bg-blue-50 border border-slate-300 rounded-lg"
            >
              <FileCheck2 className="w-3.5 h-3.5 text-[#1E3A8A]" />
              <span>Ngân hàng câu hỏi (.docx)</span>
            </button>
            <button
              type="button"
              onClick={() => void exportPracticeWorksheetDocx(material)}
              className="h-8 inline-flex items-center gap-1.5 px-2.5 text-xs font-semibold text-slate-800 bg-white hover:bg-blue-50 border border-slate-300 rounded-lg"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
              <span>Phiếu bài tập SV (.docx)</span>
            </button>
            <button
              type="button"
              onClick={() => downloadGoogleFormsQuizScript(material)}
              className="h-8 inline-flex items-center gap-1.5 px-2.5 text-xs font-semibold text-slate-800 bg-white hover:bg-blue-50 border border-slate-300 rounded-lg"
            >
              <Code2 className="w-3.5 h-3.5 text-amber-700" />
              <span>Google Forms Quiz (.js)</span>
            </button>
            <button
              type="button"
              onClick={() => void exportQualityAuditReportDocx(material)}
              className="h-8 inline-flex items-center gap-1.5 px-2.5 text-xs font-semibold text-slate-800 bg-white hover:bg-blue-50 border border-slate-300 rounded-lg"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#1E3A8A]" />
              <span>Biên bản kiểm định (.docx)</span>
            </button>
            <button
              type="button"
              onClick={() => downloadContentJsonV3(material)}
              className="h-8 inline-flex items-center gap-1.5 px-2.5 text-xs font-semibold text-slate-800 bg-white hover:bg-blue-50 border border-slate-300 rounded-lg"
            >
              <FileJson className="w-3.5 h-3.5 text-sky-700" />
              <span>Content JSON v3.0</span>
            </button>
          </div>

          {onGenerateCustomDossier && (
            <div className="pt-2 border-t border-blue-200/80 space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-700">
                Hoặc thiết kế thêm Hồ sơ tùy chọn bằng AI (xuất thẳng .docx chuẩn VUTECH):
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  "Phiếu chấm bài thực hành thang điểm 10 kèm tiêu chí CLO",
                  "Đề kiểm tra nhanh 15 phút (10 câu trắc nghiệm + đáp án)",
                  "Hướng dẫn tự học & chuẩn bị bài ở nhà cho sinh viên",
                ].map((preset, pi) => (
                  <button
                    key={pi}
                    type="button"
                    onClick={() => setCustomDossierPrompt(preset)}
                    className="px-2 py-0.5 text-[11px] text-[#1E3A8A] bg-white hover:bg-blue-100 border border-blue-200 rounded-md"
                  >
                    + {preset}
                  </button>
                ))}
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={customDossierPrompt}
                  onChange={(e) => setCustomDossierPrompt(e.target.value)}
                  placeholder="Nhập tên/yêu cầu hồ sơ muốn tạo thêm (VD: Rubric chấm thuyết trình nhóm, Kịch bản trò chơi khởi động...)"
                  className="flex-1 h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
                />
                <button
                  type="button"
                  disabled={isGeneratingDossier || !customDossierPrompt.trim()}
                  onClick={() => {
                    const q = customDossierPrompt.trim();
                    if (!q) return;
                    void onGenerateCustomDossier(q).then(() => setCustomDossierPrompt(""));
                  }}
                  className="h-9 inline-flex items-center justify-center gap-1.5 px-3.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] disabled:opacity-45 rounded-lg shrink-0"
                >
                  {isGeneratingDossier ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {isGeneratingDossier ? "Đang biên soạn..." : "AI Tạo & Tải .docx"}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 5. Ô TINH CHỈNH & CẬP NHẬT NHANH */}
      <div className="p-3.5 space-y-2">
        <div className="flex flex-col sm:flex-row sm:items-stretch gap-2.5">
          <div className="flex-1 min-w-0">
            <ExpandableTextarea
              rows={2}
              value={refinementPrompt}
              onChange={onRefinementPromptChange}
              disabled={isRefining}
              modalTitle={`Yêu cầu tinh chỉnh & bổ sung: ${material.lessonTitle}`}
              modalSubtitle="Mô tả chi tiết nội dung cần sửa, ví dụ muốn bổ sung hoặc tiêu chí Rubric cần cải thiện"
              placeholder="Nhập yêu cầu chỉnh sửa, bổ sung ví dụ, hoặc bấm '+ Đưa vào ô sửa' từ đề xuất AI ở trên..."
            />
          </div>
          <button
            type="button"
            onClick={onRefineAndRegrade}
            disabled={isRefining || !refinementPrompt.trim()}
            className="h-10 sm:h-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] disabled:opacity-45 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            {isRefining ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <RefreshCw className="w-4 h-4" />
            )}
            <span>{isRefining ? "Đang cập nhật..." : "Cập nhật & AI Check lại"}</span>
          </button>
        </div>
      </div>
    </section>
  );
};
