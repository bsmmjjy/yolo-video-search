import { motion } from "framer-motion";
import { Sparkles } from "lucide-react";
import { useState } from "react";
import type { ClipItem } from "../api/types";
import { formatTimecode } from "../utils/format";

interface StackedFrameDeckProps {
  clips: ClipItem[];
  onSelectClip: (clip: ClipItem) => void;
}

const EXPO_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

/**
 * 高置信度代表帧扇形堆叠卡组（源自 Jiro Build · Stacked Card）。
 * 悬停任一卡片会回正放大浮起，相邻卡片轻巧错开让出视野，点击直接跳转播放。
 */
export function StackedFrameDeck({
  clips,
  onSelectClip,
}: StackedFrameDeckProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const items = clips.slice(0, 5);
  if (items.length === 0) return null;

  const mid = (items.length - 1) / 2;

  return (
    <section className="glass-panel stacked-deck-section">
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "0.5rem",
          marginBottom: "0.35rem",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "0.45rem" }}>
          <Sparkles size={16} color="#38BDF8" />
          <strong style={{ fontSize: "0.96rem" }}>精选高置信度代表帧快览</strong>
        </div>
        <span style={{ fontSize: "0.76rem", color: "var(--text-muted)" }}>
          悬停展开扇形卡组 · 点击任意画面直达对应片段播放
        </span>
      </div>

      <div className="stacked-deck-stage">
        {items.map((clip, idx) => {
          const offsetFromMid = idx - mid;
          const baseRotate = offsetFromMid * 4.2;
          const baseY = Math.abs(offsetFromMid) * 5.5;
          const isHovered = hoveredIdx === idx;
          const nudgeX =
            hoveredIdx === null
              ? 0
              : idx < hoveredIdx
                ? -18
                : idx > hoveredIdx
                  ? 18
                  : 0;

          return (
            <motion.div
              key={clip.key}
              role="button"
              tabIndex={0}
              className="stacked-card"
              style={{ zIndex: isHovered ? 25 : 10 - Math.round(Math.abs(offsetFromMid)) }}
              initial={{ opacity: 0, y: 34, rotate: baseRotate - 8, scale: 0.9 }}
              animate={{
                opacity: 1,
                x: nudgeX,
                y: isHovered ? -18 : baseY,
                rotate: isHovered ? 0 : baseRotate,
                scale: isHovered ? 1.09 : 1,
              }}
              transition={{
                duration: 0.46,
                delay: hoveredIdx === null ? idx * 0.055 : 0,
                ease: EXPO_EASE,
              }}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              onClick={() => onSelectClip(clip)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectClip(clip);
                }
              }}
              aria-label={`播放 ${clip.name} ${clip.label_zh} 置信度 ${clip.score.toFixed(2)}`}
            >
              <motion.img
                src={clip.thumb_url}
                alt={`${clip.name} 代表帧`}
                className="stacked-card-img"
                animate={{
                  scale: isHovered ? 1.08 : 1,
                  y: isHovered ? -3 : 0,
                }}
                transition={{ duration: 0.35, ease: EXPO_EASE }}
              />

              <span
                className={`thumb-overlay-tl ${
                  clip.label === "person" ? "person" : "car"
                }`}
              >
                {clip.label_zh}
              </span>
              <span className="thumb-overlay-tr">{clip.score.toFixed(2)}</span>

              <div className="stacked-card-footer">
                <span
                  style={{
                    fontWeight: 600,
                    color: "#F8FAFC",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {clip.name}
                </span>
                <span className="mono-tc" style={{ fontSize: "0.66rem", padding: "1px 5px" }}>
                  {formatTimecode(clip.peak)}
                </span>
              </div>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}
