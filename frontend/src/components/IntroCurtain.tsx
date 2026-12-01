import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";

const INTRO_STORAGE_KEY = "clippulse_intro_seen_v1";

/**
 * 开场快门揭幕动画（同会话仅播放一次，支持跳过）。
 */
export function IntroCurtain() {
  const [visible, setVisible] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return !window.sessionStorage.getItem(INTRO_STORAGE_KEY);
  });
  const [tcTick, setTcTick] = useState(0);

  useEffect(() => {
    if (!visible) return;
    window.sessionStorage.setItem(INTRO_STORAGE_KEY, "1");

    const interval = window.setInterval(() => {
      setTcTick((n) => (n + 7) % 100);
    }, 45);

    const timer = window.setTimeout(() => {
      setVisible(false);
    }, 950);

    return () => {
      window.clearInterval(interval);
      window.clearTimeout(timer);
    };
  }, [visible]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          className="intro-curtain"
          initial={{ opacity: 1, clipPath: "inset(0% 0% 0% 0%)" }}
          animate={{ opacity: 1, clipPath: "inset(0% 0% 0% 0%)" }}
          exit={{
            opacity: 0,
            clipPath: "inset(48% 0% 48% 0%)",
            transition: { duration: 0.45, ease: [0.16, 1, 0.3, 1] },
          }}
        >
          <div className="intro-scanline" />

          <motion.div
            className="intro-center"
            initial={{ opacity: 0, scale: 0.92, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
          >
            <div className="intro-logo-text">ClipPulse</div>
            <div className="intro-tc mono-tc">
              00:00:{String(tcTick).padStart(2, "0")}
            </div>
          </motion.div>

          <button
            type="button"
            className="btn btn-ghost intro-skip"
            onClick={() => setVisible(false)}
          >
            跳过
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
