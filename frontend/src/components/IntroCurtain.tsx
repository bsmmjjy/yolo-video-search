import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";

const INTRO_STORAGE_KEY = "clippulse_slate_seen_v2";

/**
 * 场记板式开场动画（同会话仅播放一次，支持立即跳过）。
 */
export function IntroCurtain() {
  const [visible, setVisible] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return !window.sessionStorage.getItem(INTRO_STORAGE_KEY);
  });
  const [frameTick, setFrameTick] = useState(0);

  useEffect(() => {
    if (!visible) return;
    window.sessionStorage.setItem(INTRO_STORAGE_KEY, "1");

    const interval = window.setInterval(() => {
      setFrameTick((n) => (n + 3) % 24);
    }, 42);

    const timer = window.setTimeout(() => {
      setVisible(false);
    }, 920);

    return () => {
      window.clearInterval(interval);
      window.clearTimeout(timer);
    };
  }, [visible]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          className="slate-curtain"
          initial={{ clipPath: "inset(0% 0% 0% 0%)", opacity: 1 }}
          animate={{ clipPath: "inset(0% 0% 0% 0%)", opacity: 1 }}
          exit={{
            clipPath: "inset(0% 0% 100% 0%)",
            transition: { duration: 0.52, ease: [0.16, 1, 0.3, 1] },
          }}
        >
          <div className="slate-bar">
            <span>SCENE 01 · TAKE 01</span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem" }}>
              <span className="rec-dot" aria-hidden="true" />
              <span style={{ color: "var(--accent-red)" }}>REC</span>
            </span>
            <button
              type="button"
              className="action-link"
              style={{ fontSize: "0.74rem", padding: "0.1rem 0" }}
              onClick={() => setVisible(false)}
            >
              跳过
            </button>
          </div>

          <motion.div
            className="slate-center"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
          >
            <div className="slate-title">ClipPulse</div>
            <div className="slate-tc">
              00:00:00:{String(frameTick).padStart(2, "0")}
            </div>
          </motion.div>

          <div className="slate-bar">
            <span>CLIP ARCHIVE</span>
            <span>24 FPS</span>
            <span>EDITION 01</span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
