import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, FileEdit, Maximize2, Trash2, X } from "lucide-react";

interface ExpandableTextareaProps {
  id?: string;
  value: string;
  onChange: (nextValue: string) => void;
  placeholder?: string;
  modalTitle: string;
  modalSubtitle?: string;
  rows?: number;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
  mono?: boolean;
}

function countWords(text: string): number {
  const clean = text.trim();
  if (!clean) return 0;
  return clean.split(/\s+/).length;
}

export const ExpandableTextarea: React.FC<ExpandableTextareaProps> = ({
  id,
  value,
  onChange,
  placeholder = "Nhấp để nhập hoặc dán nội dung...",
  modalTitle,
  modalSubtitle,
  rows = 3,
  disabled = false,
  ariaLabel,
  className = "",
  mono = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const openModal = () => {
    if (disabled) return;
    setDraft(value);
    setIsOpen(true);
  };

  const handleSaveAndClose = () => {
    if (draft !== value) {
      onChange(draft);
    }
    setIsOpen(false);
  };

  const handleCancel = () => {
    setDraft(value);
    setIsOpen(false);
  };

  useEffect(() => {
    if (!isOpen) return;
    const raf = window.requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (el) {
        el.focus();
        const len = el.value.length;
        el.setSelectionRange(len, len);
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (draft !== value) {
          onChange(draft);
        }
        setIsOpen(false);
      } else if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        if (draft !== value) {
          onChange(draft);
        }
        setIsOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, draft, value, onChange]);

  const trimmed = value.trim();
  const minHeightPx = Math.max(68, rows * 24 + 16);

  return (
    <>
      <div
        id={id}
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-label={ariaLabel || `${modalTitle} — bấm để mở khung chỉnh sửa rộng`}
        aria-disabled={disabled}
        onClick={openModal}
        onKeyDown={(e) => {
          if (disabled) return;
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            openModal();
          }
        }}
        style={{ minHeight: `${minHeightPx}px` }}
        className={`group relative w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-left transition-all ${
          disabled
            ? "opacity-55 cursor-not-allowed bg-slate-50"
            : "cursor-pointer hover:border-[#1E3A8A]/70 hover:bg-blue-50/20 hover:shadow-2xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A]/30 focus-visible:border-[#1E3A8A]"
        } ${className}`}
      >
        {trimmed ? (
          <div
            className={`text-xs text-slate-800 leading-relaxed whitespace-pre-line break-words pr-6 ${
              rows <= 2
                ? "line-clamp-2"
                : rows === 3
                  ? "line-clamp-3"
                  : "line-clamp-4"
            } ${mono ? "font-mono" : ""}`}
          >
            {value}
          </div>
        ) : (
          <div className="text-xs text-slate-400 leading-relaxed pr-6">
            {placeholder}
          </div>
        )}

        {/* Bottom-right subtle expand indicator */}
        <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
          <span className="text-slate-400 tabular-nums">
            {trimmed
              ? `${trimmed.length.toLocaleString("vi-VN")} ký tự · ${countWords(trimmed).toLocaleString("vi-VN")} từ`
              : "Bấm để mở khung soạn thảo rộng"}
          </span>
          <span className="inline-flex items-center gap-1 font-medium text-[#1E3A8A]/80 group-hover:text-[#1E3A8A] transition-colors shrink-0">
            <Maximize2 className="w-3 h-3" />
            <span>{trimmed ? "Sửa rộng" : "Mở rộng"}</span>
          </span>
        </div>
      </div>

      {isOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={modalTitle}
            onClick={(e) => {
              if (e.target === e.currentTarget) handleSaveAndClose();
            }}
            className="fixed inset-0 z-[70] bg-slate-900/55 backdrop-blur-[1.5px] flex items-center justify-center p-3 sm:p-6 animate-fade-in"
          >
            <div className="w-full max-w-4xl h-[82vh] max-h-[820px] bg-white border border-slate-200 rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-slide-up">
              {/* Modal Header */}
              <div className="px-5 py-4 bg-[#EDF2FA] border-b border-blue-200/80 flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-lg bg-white border border-blue-200/80 text-[#1E3A8A] inline-flex items-center justify-center shrink-0 shadow-2xs">
                    <FileEdit className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-display text-base font-semibold text-slate-900 truncate">
                      {modalTitle}
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5 truncate">
                      {modalSubtitle ||
                        "Nhập hoặc dán nội dung thoải mái trên màn hình rộng · Nhấn Ctrl + Enter để lưu nhanh"}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleSaveAndClose}
                  aria-label="Lưu và đóng khung soạn thảo"
                  className="p-2 text-slate-500 hover:text-slate-900 hover:bg-white/70 rounded-lg transition-colors shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Editor Body */}
              <div className="flex-1 min-h-0 p-4 sm:p-5 bg-white flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 shrink-0">
                  <span>
                    Trạng thái:{" "}
                    <strong className="font-semibold text-slate-700">
                      {draft !== value ? "Có thay đổi chưa lưu" : "Đang xem / chỉnh sửa"}
                    </strong>
                  </span>
                  <span className="tabular-nums font-medium text-slate-600">
                    {draft.trim().length.toLocaleString("vi-VN")} ký tự ·{" "}
                    {countWords(draft).toLocaleString("vi-VN")} từ
                  </span>
                </div>

                <textarea
                  ref={textareaRef}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={placeholder}
                  className={`flex-1 min-h-0 w-full p-4 text-sm leading-relaxed text-slate-900 bg-slate-50/50 border border-slate-300 rounded-xl resize-none focus:outline-none focus:bg-white focus:border-[#1E3A8A] focus:ring-2 focus:ring-[#1E3A8A]/20 transition-colors ${
                    mono ? "font-mono" : ""
                  }`}
                />
              </div>

              {/* Modal Footer */}
              <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
                <div className="flex items-center gap-3">
                  {draft.trim().length > 0 && (
                    <button
                      type="button"
                      onClick={() => setDraft("")}
                      className="h-9 inline-flex items-center gap-1.5 px-3 text-xs font-medium text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Xóa trắng</span>
                    </button>
                  )}
                  <span className="text-xs text-slate-500 hidden sm:inline">
                    Mẹo: <kbd className="px-1.5 py-0.5 text-[11px] font-mono bg-white border border-slate-300 rounded">Ctrl + Enter</kbd> để lưu nhanh
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCancel}
                    className="h-9 px-4 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg transition-colors"
                  >
                    Hủy bỏ
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveAndClose}
                    className="h-9 inline-flex items-center gap-1.5 px-5 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] rounded-lg transition-colors shadow-2xs"
                  >
                    <Check className="w-4 h-4" />
                    <span>Lưu &amp; Đóng</span>
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
