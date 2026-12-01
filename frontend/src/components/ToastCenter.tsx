import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import type { ToastMessage } from "../api/types";
import { ActionLink } from "./ActionLink";

interface ToastCenterProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

/**
 * 锐利细线通知堆叠（左色条区分状态，零圆角毛玻璃）。
 */
export function ToastCenter({ toasts, onDismiss }: ToastCenterProps) {
  return (
    <div className="toast-stack" aria-live="polite">
      <AnimatePresence>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            className={`toast-item ${toast.kind}`}
            initial={{ opacity: 0, x: 28 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 24 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "flex-start",
                justifyContent: "space-between",
                gap: "0.75rem",
              }}
            >
              <div>
                <div style={{ fontWeight: 600, fontSize: "0.86rem", color: "var(--ink-primary)" }}>
                  {toast.title}
                </div>
                {toast.detail && (
                  <div style={{ fontSize: "0.78rem", color: "var(--ink-muted)", marginTop: "0.22rem", lineHeight: 1.5 }}>
                    {toast.detail}
                  </div>
                )}
              </div>
              <button
                type="button"
                className="action-link"
                style={{ padding: 0, color: "var(--ink-muted)" }}
                onClick={() => onDismiss(toast.id)}
                aria-label="关闭通知"
              >
                <X size={14} />
              </button>
            </div>
            {toast.actionLabel && toast.onAction && (
              <div style={{ alignSelf: "flex-end" }}>
                <ActionLink
                  variant="link"
                  arrow="right"
                  onClick={() => {
                    toast.onAction?.();
                    onDismiss(toast.id);
                  }}
                >
                  {toast.actionLabel}
                </ActionLink>
              </div>
            )}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
