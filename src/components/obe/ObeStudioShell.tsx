import React, { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  Calendar,
  Download,
  FileCode2,
  FolderOpen,
  GraduationCap,
  Grid3X3,
  LayoutDashboard,
  ShieldCheck,
  Sparkles,
  UserCog,
} from "lucide-react";
import { buildSoftwareTestingDemoState } from "../../obe/demoFixture";
import { ROLE_LABELS } from "../../obe/permissions";
import { importLegacyWorkspaceIntoObe } from "../../obe/repository";
import {
  createEmptyObeState,
  loadObeState,
  rollbackObeStoreOnly,
  saveObeState,
} from "../../obe/storage";
import type { ObeActor, ObeStudioState } from "../../obe/types";
import type {
  GoogleLecturerUser,
  LecturerRole,
  VutechWorkspaceData,
} from "../../types/vutech";
import { ObeCoursesTab } from "./ObeCoursesTab";
import { ObeDashboardTab, type ObeTabKey } from "./ObeDashboardTab";
import { ObeExportTab } from "./ObeExportTab";
import { ObeMatrixTab } from "./ObeMatrixTab";
import { ObeProgramsTab } from "./ObeProgramsTab";
import { ObeResourcesTab } from "./ObeResourcesTab";
import { ObeReviewTab } from "./ObeReviewTab";
import { ObeScheduleTab } from "./ObeScheduleTab";
import { ObeStudioTab } from "./ObeStudioTab";
import { ObeTemplatesTab } from "./ObeTemplatesTab";

interface ObeStudioShellProps {
  currentUser: GoogleLecturerUser;
  legacyWorkspace: VutechWorkspaceData;
  onChangeRole: (role: LecturerRole) => void;
  onOpenApiKeyModal: () => void;
  onNotify: (message: string, isError?: boolean) => void;
}

const OBE_NAV_ITEMS: Array<{
  key: ObeTabKey;
  label: string;
  Icon: React.FC<{ className?: string }>;
}> = [
  { key: "dashboard", label: "1. Tổng quan", Icon: LayoutDashboard },
  { key: "programs", label: "2. CTĐT (PLO)", Icon: GraduationCap },
  { key: "courses", label: "3. Học phần (CLO)", Icon: BookOpen },
  { key: "matrix", label: "4. Ma trận CĐR", Icon: Grid3X3 },
  { key: "resources", label: "5. Kho học liệu", Icon: FolderOpen },
  { key: "templates", label: "6. Kho mẫu BG", Icon: FileCode2 },
  { key: "schedule", label: "7. Lịch trình", Icon: Calendar },
  { key: "studio", label: "8. AI Studio BG", Icon: Sparkles },
  { key: "review", label: "9. Kiểm tra & Duyệt", Icon: ShieldCheck },
  { key: "export", label: "10. Xuất hồ sơ", Icon: Download },
];

export const ObeStudioShell: React.FC<ObeStudioShellProps> = ({
  currentUser,
  legacyWorkspace,
  onChangeRole,
  onOpenApiKeyModal,
  onNotify,
}) => {
  const [obeState, setObeState] = useState<ObeStudioState>(() => createEmptyObeState());
  const [loaded, setLoaded] = useState(false);
  const [activeTab, setActiveTab] = useState<ObeTabKey>("dashboard");
  const [selectedCourseVersionId, setSelectedCourseVersionId] = useState("");

  const actor: ObeActor = useMemo(
    () => ({
      uid: currentUser.uid,
      displayName: currentUser.displayName,
      email: currentUser.email,
      role: currentUser.role || "lecturer",
      orgUnit: currentUser.orgUnit || "Khoa Công nghệ Thông tin",
    }),
    [currentUser]
  );

  useEffect(() => {
    void loadObeState().then((data) => {
      setObeState(data);
      if (data.courseVersions[0]) {
        setSelectedCourseVersionId(data.courseVersions[0].id);
      }
      setLoaded(true);
    });
  }, []);

  useEffect(() => {
    if (!loaded) return;
    const timer = window.setTimeout(() => {
      void saveObeState(obeState);
    }, 500);
    return () => window.clearTimeout(timer);
  }, [obeState, loaded]);

  const handleLoadDemoFixture = () => {
    const demo = buildSoftwareTestingDemoState(actor);
    setObeState(demo);
    setSelectedCourseVersionId(demo.courseVersions[0]?.id || "");
    onNotify(
      "Đã nạp dữ liệu Demo Kiểm thử phần mềm (KTPM101 — 3 CLO, 3 buổi, gắn nhãn Minh họa)."
    );
  };

  const handleSyncLegacyWorkspace = () => {
    try {
      const res = importLegacyWorkspaceIntoObe(obeState, legacyWorkspace, actor);
      setObeState(res.state);
      if (res.state.courseVersions[0]) {
        setSelectedCourseVersionId(res.state.courseVersions[0].id);
      }
      onNotify(res.importedSummary);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    }
  };

  const handleRollbackObe = () => {
    void rollbackObeStoreOnly().then((fresh) => {
      setObeState(fresh);
      setSelectedCourseVersionId("");
      onNotify("Đã đặt lại kho dữ liệu OBE Studio (dữ liệu 6 AI Agents cũ được giữ nguyên).");
    });
  };

  const hasLegacyData =
    Boolean(legacyWorkspace.ploData?.ploItems.length) ||
    legacyWorkspace.courses.length > 0;

  return (
    <div className="flex-1 min-h-0 flex flex-col lg:flex-row bg-slate-50 overflow-hidden">
      {/* Sidebar điều hướng 10 mục OBE Teaching Studio */}
      <aside
        aria-label="Điều hướng Xây dựng bài giảng OBE"
        className="w-full lg:w-60 shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col overflow-y-auto"
      >
        <div className="p-3 border-b border-slate-200 bg-slate-50 space-y-2">
          <div className="text-xs font-bold text-[#1E3A8A] uppercase tracking-wide">
            Xây dựng bài giảng OBE
          </div>
          <div className="flex items-center gap-1.5 text-[11px]">
            <UserCog className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <select
              value={actor.role}
              onChange={(e) => onChangeRole(e.target.value as LecturerRole)}
              aria-label="Vai trò phân quyền OBE"
              className="flex-1 min-w-0 px-2 py-1 bg-white border border-slate-300 rounded text-[11px] font-medium text-slate-800"
            >
              {(Object.entries(ROLE_LABELS) as Array<[LecturerRole, string]>).map(
                ([roleKey, label]) => (
                  <option key={roleKey} value={roleKey}>
                    {label}
                  </option>
                )
              )}
            </select>
          </div>
        </div>

        <nav className="p-2 flex lg:flex-col gap-1 overflow-x-auto lg:overflow-x-visible">
          {OBE_NAV_ITEMS.map(({ key, label, Icon }) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? "bg-[#1E3A8A] text-white font-semibold shadow-xs"
                    : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Vùng nội dung chính của tab đang chọn */}
      <main className="flex-1 min-w-0 overflow-y-auto p-4 sm:p-5">
        <div className="max-w-7xl mx-auto">
          {activeTab === "dashboard" && (
            <ObeDashboardTab
              state={obeState}
              actor={actor}
              selectedCourseVersionId={selectedCourseVersionId}
              onSelectCourseVersionId={setSelectedCourseVersionId}
              onNavigateTab={setActiveTab}
              onLoadDemoFixture={handleLoadDemoFixture}
              onSyncLegacyWorkspace={handleSyncLegacyWorkspace}
              onRollbackObeStore={handleRollbackObe}
              hasLegacyData={hasLegacyData}
            />
          )}

          {activeTab === "programs" && (
            <ObeProgramsTab
              state={obeState}
              actor={actor}
              onChangeState={setObeState}
              onNotify={onNotify}
            />
          )}

          {activeTab === "courses" && (
            <ObeCoursesTab
              state={obeState}
              actor={actor}
              selectedCourseVersionId={selectedCourseVersionId}
              onSelectCourseVersionId={setSelectedCourseVersionId}
              onChangeState={setObeState}
              onNotify={onNotify}
            />
          )}

          {activeTab === "matrix" && (
            <ObeMatrixTab
              state={obeState}
              actor={actor}
              selectedCourseVersionId={selectedCourseVersionId}
              onChangeState={setObeState}
              onNotify={onNotify}
            />
          )}

          {activeTab === "resources" && (
            <ObeResourcesTab
              state={obeState}
              actor={actor}
              selectedCourseVersionId={selectedCourseVersionId}
              onChangeState={setObeState}
              onNotify={onNotify}
            />
          )}

          {activeTab === "templates" && (
            <ObeTemplatesTab
              state={obeState}
              actor={actor}
              onChangeState={setObeState}
              onNotify={onNotify}
            />
          )}

          {activeTab === "schedule" && (
            <ObeScheduleTab
              state={obeState}
              actor={actor}
              selectedCourseVersionId={selectedCourseVersionId}
              onChangeState={setObeState}
              onNotify={onNotify}
            />
          )}

          {activeTab === "studio" && (
            <ObeStudioTab
              state={obeState}
              actor={actor}
              selectedCourseVersionId={selectedCourseVersionId}
              onChangeState={setObeState}
              onNotify={onNotify}
              onOpenApiKeyModal={onOpenApiKeyModal}
            />
          )}

          {activeTab === "review" && (
            <ObeReviewTab
              state={obeState}
              actor={actor}
              selectedCourseVersionId={selectedCourseVersionId}
              onChangeState={setObeState}
              onNotify={onNotify}
            />
          )}

          {activeTab === "export" && (
            <ObeExportTab
              state={obeState}
              actor={actor}
              selectedCourseVersionId={selectedCourseVersionId}
              onNotify={onNotify}
            />
          )}
        </div>
      </main>
    </div>
  );
};
