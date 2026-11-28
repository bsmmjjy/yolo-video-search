import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, Info, X, XCircle } from "lucide-react";
import type { ToastMessage } from "../api/types";

interface ToastCenterProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export function ToastCenter({ toasts, onDismiss }: ToastCenterProps) {
  return (
    <div className="toast-stack" aria-live="polite">
      <AnimatePresence>
        {toasts.map((toast) => {
          const icon =
            toast.kind === "success" ? (
              <CheckCircle2 size={17} color="#34D399" />
            ) : toast.kind === "error" ? (
              <XCircle size={17} color="#FB7185" />
            ) : (
              <Info size={17} color="#38BDF8" />
            );
          return (
            <motion.div
              key={toast.id}
              className="toast-item"
              initial={{ opacity: 0, x: 40, scale: 0.96 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 32, scale: 0.95 }}
              transition={{ duration: 0.22 }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  justifyContent: "space-between",
                  gap: "0.5rem",
                }}
              >
                <div style={{ display: "flex", gap: "0.5rem", alignItems: "flex-start" }}>
                  <span style={{ marginTop: 2 }}>{icon}</span>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: "0.86rem" }}>
                      {toast.title}
                    </div>
                    {toast.detail && (
                      <div style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginTop: "0.18rem" }}>
                        {toast.detail}
                      </div>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ padding: "0.15rem" }}
                  onClick={() => onDismiss(toast.id)}
                  aria-label="关闭通知"
                >
                  <X size={14} />
                </button>
              </div>
              {toast.actionLabel && toast.onAction && (
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ padding: "0.38rem 0.72rem", fontSize: "0.78rem", alignSelf: "flex-end" }}
                  onClick={() => {
                    toast.onAction?.();
                    onDismiss(toast.id);
                  }}
                >
                  {toast.actionLabel}
                </button>
              )}
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
