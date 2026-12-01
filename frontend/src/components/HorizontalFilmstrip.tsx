import { motion, useScroll, useTransform } from "framer-motion";
import { ChevronLeft, ChevronRight, Film, Play } from "lucide-react";
import { useRef } from "react";
import type { ClipItem } from "../api/types";
import { formatDuration, formatTimecode } from "../utils/format";

interface StickyHorizontalReelProps {
  clips: ClipItem[];
  onSelectClip: (clip: ClipItem) => void;
}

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

  const x = useTransform(scrollYProgress, [0, 1], ["2%", "-52%"]);

  if (items.length === 0) return null;

  return (
    <section ref={sectionRef} className="horizontal-reel-outer">
      <div className="horizontal-reel-sticky">
        <div className="section-head-row" style={{ marginBottom: "1rem" }}>
          <h2 className="section-title">分镜画廊</h2>
        </div>

        <div className="filmstrip-viewport">
          <motion.div className="filmstrip-track" style={{ x }}>
            {items.map((clip, idx) => (
              <motion.button
                key={`${clip.key}-${idx}`}
                type="button"
                className="filmstrip-frame"
                initial={{ opacity: 0, clipPath: "inset(0% 0% 18% 0% round 14px)" }}
                whileInView={{ opacity: 1, clipPath: "inset(0% 0% 0% 0% round 14px)" }}
                viewport={{ once: true, amount: 0.1 }}
                transition={{ duration: 0.45, delay: Math.min(idx * 0.04, 0.24) }}
                whileHover={{ y: -8, scale: 1.02 }}
                onClick={() => onSelectClip(clip)}
              >
                <div className="film-perforations" aria-hidden="true">
                  <span /><span /><span /><span /><span /><span />
                </div>

                <div className="filmstrip-img-wrap">
                  <img
                    src={clip.thumb_url}
                    alt={`${clip.name} ${clip.label_zh}`}
                    loading="lazy"
                  />
                  <span
                    className={`thumb-overlay-tl ${
                      clip.label === "person" ? "person" : "car"
                    }`}
                  >
                    {clip.label_zh}
                  </span>
                  <span className="thumb-overlay-tr">{clip.score.toFixed(2)}</span>
                </div>

                <div className="filmstrip-meta">
                  <div className="filmstrip-title">
                    <strong>{clip.name}</strong>
                  </div>
                  <div className="filmstrip-sub">
                    <span className="mono-tc" style={{ fontSize: "0.7rem" }}>
                      {formatTimecode(clip.start)}–{formatTimecode(clip.end)}
                    </span>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                      <Play size={11} /> {formatDuration(clip.duration)}
                    </span>
                  </div>
                </div>

                <div className="film-perforations" aria-hidden="true">
                  <span /><span /><span /><span /><span /><span />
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
    <section className="glass-panel" style={{ padding: "1rem 1.1rem" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "0.75rem",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "0.45rem" }}>
          <Film size={16} color="#38BDF8" />
          <strong style={{ fontSize: "0.96rem" }}>
            本片分镜（共 {clips.length} 段）
          </strong>
        </div>
        <div style={{ display: "flex", gap: "0.4rem" }}>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ padding: "0.32rem 0.6rem" }}
            onClick={() => stepScroll(-340)}
            aria-label="向左滚动分镜"
          >
            <ChevronLeft size={15} />
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ padding: "0.32rem 0.6rem" }}
            onClick={() => stepScroll(340)}
            aria-label="向右滚动分镜"
          >
            <ChevronRight size={15} />
          </button>
        </div>
      </div>

      <div ref={scrollerRef} className="scrollable-filmstrip">
        {clips.map((clip) => {
          const isActive = clip.key === activeKey;
          return (
            <button
              key={clip.key}
              type="button"
              className={`filmstrip-frame compact ${isActive ? "active" : ""}`}
              onClick={() => onSelectClip(clip)}
            >
              <div className="filmstrip-img-wrap">
                <img src={clip.thumb_url} alt={clip.label_zh} loading="lazy" />
                <span
                  className={`thumb-overlay-tl ${
                    clip.label === "person" ? "person" : "car"
                  }`}
                >
                  {clip.label_zh}
                </span>
                <span className="thumb-overlay-tr">{clip.score.toFixed(2)}</span>
              </div>
              <div className="filmstrip-meta">
                <div className="filmstrip-sub">
                  <span className="mono-tc" style={{ fontSize: "0.7rem" }}>
                    {formatTimecode(clip.start)}–{formatTimecode(clip.end)}
                  </span>
                  <span>{formatDuration(clip.duration)}</span>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
