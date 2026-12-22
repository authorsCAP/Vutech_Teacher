import React from "react";
import { AlertCircle, CheckCircle2, Info, AlertTriangle, X } from "lucide-react";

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
    wrapper: "bg-white border-emerald-200 text-slate-800 shadow-lg ring-1 ring-emerald-500/15",
    iconClass: "text-emerald-600",
    Icon: CheckCircle2,
  },
  info: {
    wrapper: "bg-white border-blue-200 text-slate-800 shadow-lg ring-1 ring-blue-500/15",
    iconClass: "text-[#1E3A8A]",
    Icon: Info,
  },
  warning: {
    wrapper: "bg-amber-50 border-amber-300 text-amber-950 shadow-lg ring-1 ring-amber-500/20",
    iconClass: "text-amber-600",
    Icon: AlertTriangle,
  },
  error: {
    wrapper: "bg-red-50 border-red-300 text-red-900 shadow-lg ring-1 ring-red-500/20",
    iconClass: "text-red-600",
    Icon: AlertCircle,
  },
};

export const ToastStack: React.FC<ToastStackProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed top-16 right-3 sm:right-5 z-[60] flex flex-col gap-2 w-[min(92vw,420px)] pointer-events-none"
    >
      {toasts.map((t) => {
        const meta = TONE_STYLE[t.tone];
        const Icon = meta.Icon;
        return (
          <div
            key={t.id}
            role={t.tone === "error" ? "alert" : "status"}
            className={`pointer-events-auto animate-toast-in rounded-xl border px-3.5 py-3 flex items-start gap-2.5 text-xs leading-relaxed ${meta.wrapper}`}
          >
            <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${meta.iconClass}`} />
            <div className="min-w-0 flex-1 break-words">
              {t.title && <div className="font-bold mb-0.5">{t.title}</div>}
              <div>{t.message}</div>
            </div>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              aria-label="Đóng thông báo"
              className="p-1 -mr-1 -mt-0.5 text-slate-400 hover:text-slate-700 rounded-md transition-colors shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
