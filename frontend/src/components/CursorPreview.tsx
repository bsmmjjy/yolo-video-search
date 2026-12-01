import { AnimatePresence, motion, useSpring } from "framer-motion";
import { useEffect } from "react";

export interface CursorPreviewData {
  src: string;
  title: string;
  meta: string;
}

interface CursorPreviewProps {
  preview: CursorPreviewData | null;
  x: number;
  y: number;
}

const PREVIEW_W = 280;
const PREVIEW_H = 196;

/**
 * 索引列表悬停时跟随光标平滑浮出的代表帧预览器。
 */
export function CursorPreview({ preview, x, y }: CursorPreviewProps) {
  const springX = useSpring(x, { stiffness: 320, damping: 28, mass: 0.45 });
  const springY = useSpring(y, { stiffness: 320, damping: 28, mass: 0.45 });

  useEffect(() => {
    const vw = typeof window !== "undefined" ? window.innerWidth : 1440;
    const vh = typeof window !== "undefined" ? window.innerHeight : 900;
    const offsetX = x + 24 + PREVIEW_W > vw - 16 ? x - PREVIEW_W - 20 : x + 24;
    const offsetY = Math.min(Math.max(64, y - PREVIEW_H / 2), vh - PREVIEW_H - 16);
    springX.set(offsetX);
    springY.set(offsetY);
  }, [x, y, springX, springY]);

  return (
    <AnimatePresence>
      {preview && (
        <motion.div
          className="cursor-preview-float"
          style={{ x: springX, y: springY }}
          initial={{ opacity: 0, scale: 0.94, clipPath: "inset(12% 0% 0% 0%)" }}
          animate={{ opacity: 1, scale: 1, clipPath: "inset(0% 0% 0% 0%)" }}
          exit={{ opacity: 0, scale: 0.94, clipPath: "inset(0% 0% 12% 0%)" }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        >
          <img src={preview.src} alt={preview.title} />
          <div className="cursor-preview-foot">
            <span
              style={{
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                color: "var(--ink-primary)",
              }}
            >
              {preview.title}
            </span>
            <span className="mono" style={{ color: "var(--accent-orange)", fontSize: "0.7rem" }}>
              {preview.meta}
            </span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
