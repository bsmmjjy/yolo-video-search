import { motion, useScroll, useTransform } from "framer-motion";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRef } from "react";
import type { ClipItem } from "../api/types";
import { formatDuration, formatTimecode } from "../utils/format";

interface StickyHorizontalReelProps {
  clips: ClipItem[];
  onSelectClip: (clip: ClipItem) => void;
}

/**
 * 接触印相式横向分镜画廊：竖向滚动驱动胶片帧横向展开。
 */
export function StickyHorizontalReel({
  clips,
  onSelectClip,
}: StickyHorizontalReelProps) {
  const sectionRef = useRef<HTMLDivElement | null>(null);
  const items = clips.slice(0, 10);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start start", "end end"],
  });

  const x = useTransform(scrollYProgress, [0, 1], ["2%", "-50%"]);

  if (items.length === 0) return null;

  return (
    <section ref={sectionRef} className="contact-reel-outer">
      <div className="contact-reel-sticky">
        <div className="page-wrap" style={{ marginBottom: "1.4rem" }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "baseline",
              gap: "1rem",
            }}
          >
            <div>
              <div className="chapter-index">03 / CONTACT SHEET</div>
              <h2 className="chapter-heading" style={{ marginTop: "0.35rem" }}>
                分镜画廊
              </h2>
            </div>
            <span className="mono" style={{ fontSize: "0.76rem", color: "var(--ink-muted)" }}>
              {String(items.length).padStart(2, "0")} SHOTS
            </span>
          </div>
        </div>

        <div className="contact-reel-viewport">
          <motion.div className="contact-reel-track" style={{ x, paddingLeft: "2rem", paddingRight: "2rem" }}>
            {items.map((clip, idx) => (
              <motion.button
                key={`${clip.key}-${idx}`}
                type="button"
                className="contact-frame"
                initial={{ opacity: 0, clipPath: "inset(0% 0% 14% 0%)" }}
                whileInView={{ opacity: 1, clipPath: "inset(0% 0% 0% 0%)" }}
                viewport={{ once: true, amount: 0.1 }}
                transition={{ duration: 0.44, delay: Math.min(idx * 0.04, 0.24) }}
                onClick={() => onSelectClip(clip)}
              >
                <div className="contact-frame-top">
                  <span>{String(idx + 1).padStart(2, "0")}</span>
                  <span style={{ color: "var(--accent-orange)" }}>{clip.label_zh}</span>
                  <span>{clip.score.toFixed(2)}</span>
                </div>

                <div className="contact-frame-img">
                  <img
                    src={clip.thumb_url}
                    alt={`${clip.name} ${clip.label_zh}`}
                    loading="lazy"
                  />
                </div>

                <div className="contact-frame-foot">
                  <span
                    style={{
                      color: "var(--ink-primary)",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {clip.name}
                  </span>
                  <span className="mono" style={{ fontSize: "0.7rem", color: "var(--ink-muted)", flexShrink: 0 }}>
                    {formatTimecode(clip.start)} · {formatDuration(clip.duration)}
                  </span>
                </div>
              </motion.button>
            ))}
          </motion.div>
        </div>
      </div>
    </section>
  );
}

interface ScrollableFilmstripProps {
  clips: ClipItem[];
  activeKey: string;
  onSelectClip: (clip: ClipItem) => void;
}

/**
 * 单视频剖析页 `/video/:id` 底部横滑画格条（直角细线编目）。
 */
export function ScrollableFilmstrip({
  clips,
  activeKey,
  onSelectClip,
}: ScrollableFilmstripProps) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);

  const stepScroll = (delta: number) => {
    scrollerRef.current?.scrollBy({ left: delta, behavior: "smooth" });
  };

  return (
    <section
      style={{
        border: "1px solid var(--rule-hairline)",
        background: "var(--bg-surface)",
        padding: "1rem 1.2rem",
        marginTop: "1.25rem",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "0.85rem",
          paddingBottom: "0.65rem",
          borderBottom: "1px solid var(--rule-hairline)",
        }}
      >
        <div className="mono" style={{ fontSize: "0.78rem", letterSpacing: "0.08em", color: "var(--ink-secondary)" }}>
          本片分镜 · 共 {clips.length} 段
        </div>
        <div style={{ display: "flex", gap: "0.4rem" }}>
          <button
            type="button"
            className="action-outline"
            style={{ padding: "0.3rem 0.55rem" }}
            onClick={() => stepScroll(-340)}
            aria-label="向左滚动分镜"
          >
            <ChevronLeft size={14} />
          </button>
          <button
            type="button"
            className="action-outline"
            style={{ padding: "0.3rem 0.55rem" }}
            onClick={() => stepScroll(340)}
            aria-label="向右滚动分镜"
          >
            <ChevronRight size={14} />
          </button>
        </div>
      </div>

      <div ref={scrollerRef} className="scrollable-filmstrip">
        {clips.map((clip, idx) => {
          const isActive = clip.key === activeKey;
          return (
            <button
              key={clip.key}
              type="button"
              className={`contact-frame compact ${isActive ? "active" : ""}`}
              onClick={() => onSelectClip(clip)}
            >
              <div className="contact-frame-top">
                <span>{String(idx + 1).padStart(2, "0")}</span>
                <span style={{ color: isActive ? "var(--accent-orange)" : "var(--ink-secondary)" }}>
                  {clip.label_zh}
                </span>
                <span>{clip.score.toFixed(2)}</span>
              </div>
              <div className="contact-frame-img">
                <img src={clip.thumb_url} alt={clip.label_zh} loading="lazy" />
              </div>
              <div className="contact-frame-foot">
                <span className="mono" style={{ fontSize: "0.7rem", color: "var(--ink-secondary)" }}>
                  {formatTimecode(clip.start)}–{formatTimecode(clip.end)}
                </span>
                <span className="mono" style={{ fontSize: "0.7rem", color: "var(--ink-muted)" }}>
                  {formatDuration(clip.duration)}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
