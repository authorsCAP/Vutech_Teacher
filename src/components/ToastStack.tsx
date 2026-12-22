import React from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from "lucide-react";

export type ToastTone = "success" | "info" | "warning" | "error";

export interface ToastItem {
  id: string;
  tone: ToastTone;
  title?: string;
  message: string;
}

interface ToastStackProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

const TONE_STYLE: Record<
  ToastTone,
  {
    wrapper: string;
    iconClass: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  success: {
    wrapper:
      "bg-white border-emerald-200 text-slate-800 shadow-lg ring-1 ring-slate-900/5",
    iconClass: "text-emerald-600",
    Icon: CheckCircle2,
  },
  info: {
    wrapper:
      "bg-white border-blue-200 text-slate-800 shadow-lg ring-1 ring-slate-900/5",
    iconClass: "text-[#1E3A8A]",
    Icon: Info,
  },
  warning: {
    wrapper:
      "bg-white border-amber-300 text-slate-900 shadow-lg ring-1 ring-amber-500/15",
    iconClass: "text-amber-600",
    Icon: AlertTriangle,
  },
  error: {
    wrapper:
      "bg-white border-red-300 text-slate-900 shadow-lg ring-1 ring-red-500/15",
    iconClass: "text-red-600",
    Icon: AlertCircle,
  },
};

export const ToastStack: React.FC<ToastStackProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed top-16 right-3 sm:right-5 z-[60] flex flex-col gap-2.5 w-[min(92vw,420px)] pointer-events-none"
    >
      {toasts.map((t) => {
        const meta = TONE_STYLE[t.tone];
        const Icon = meta.Icon;
        return (
          <div
            key={t.id}
            role={t.tone === "error" ? "alert" : "status"}
            className={`pointer-events-auto animate-toast-in rounded-xl border px-4 py-3 flex items-start gap-3 text-sm leading-relaxed ${meta.wrapper}`}
          >
            <Icon className={`w-4 h-4 shrink-0 mt-1 ${meta.iconClass}`} />
            <div className="min-w-0 flex-1 break-words">
              {t.title && (
                <div className="font-semibold text-slate-900 mb-0.5">
                  {t.title}
                </div>
              )}
              <div className="text-xs text-slate-600 leading-relaxed">
                {t.message}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              aria-label="Đóng thông báo"
              className="p-1 -mr-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-md transition-colors shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
