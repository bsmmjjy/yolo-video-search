import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft, ChevronRight, Download, Maximize2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ClipItem, TimelineResponse } from "../api/types";
import { clamp, formatDuration, formatTimecode } from "../utils/format";
import { ActionLink } from "./ActionLink";
import { InteractiveTimeline } from "./InteractiveTimeline";

interface VideoMonitorProps {
  activeClip: ClipItem;
  activeIndex: number;
  totalCount: number;
  timeline: TimelineResponse | null;
  onPrev: () => void;
  onNext: () => void;
  onSelectFromTimeline: (clip: ClipItem) => void;
}

type PlayerMode = "excerpt" | "original";

/**
 * 剪辑台黑框视频监视器：支持片段/原片无缝切换、实时时间码、键盘快捷键与代表帧直角灯箱。
 */
export function VideoMonitor({
  activeClip,
  activeIndex,
  totalCount,
  timeline,
  onPrev,
  onNext,
  onSelectFromTimeline,
}: VideoMonitorProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [mode, setMode] = useState<PlayerMode>("excerpt");
  const [globalTime, setGlobalTime] = useState<number>(activeClip.start);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  useEffect(() => {
    setGlobalTime(activeClip.start);
  }, [activeClip.key, activeClip.start, mode]);

  const handleLoadedMetadata = () => {
    const el = videoRef.current;
    if (!el) return;
    if (mode === "original") {
      el.currentTime = Math.max(0, activeClip.start);
    }
  };

  const handleTimeUpdate = () => {
    const el = videoRef.current;
    if (!el) return;
    if (mode === "excerpt") {
      setGlobalTime(
        clamp(activeClip.start + el.currentTime, activeClip.start, activeClip.end),
      );
    } else {
      setGlobalTime(el.currentTime);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "select" || tag === "textarea") return;

      if (e.key === "Escape" && lightboxOpen) {
        setLightboxOpen(false);
        return;
      }
      if (e.key === "ArrowLeft" && activeIndex > 0) {
        e.preventDefault();
        onPrev();
      } else if (e.key === "ArrowRight" && activeIndex < totalCount - 1) {
        e.preventDefault();
        onNext();
      } else if (e.key === " " && videoRef.current) {
        e.preventDefault();
        if (videoRef.current.paused) {
          void videoRef.current.play();
        } else {
          videoRef.current.pause();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeIndex, totalCount, onPrev, onNext, lightboxOpen]);

  const videoSrc = mode === "excerpt" ? activeClip.excerpt_url : activeClip.original_url;
  const scorePct = clamp(Math.round(activeClip.score * 100), 0, 100);

  return (
    <>
      <div className="nle-monitor-col">
        <div className="nle-monitor-head">
          <div style={{ display: "flex", alignItems: "baseline", gap: "0.75rem", flexWrap: "wrap" }}>
            <strong style={{ fontSize: "0.98rem", color: "var(--ink-primary)" }}>
              {activeClip.name}
            </strong>
            <span className="mono" style={{ fontSize: "0.76rem", color: "var(--accent-orange)" }}>
              {activeClip.label_zh}
            </span>
            {activeClip.is_short && (
              <span className="mono" style={{ fontSize: "0.72rem", color: "var(--ink-muted)" }}>
                · 短镜头
              </span>
            )}
            <span className="mono" style={{ fontSize: "0.74rem", color: "var(--ink-dim)" }}>
              {String(activeIndex + 1).padStart(2, "0")} / {String(totalCount).padStart(2, "0")}
            </span>
          </div>

          <div className="nle-tabs" role="group" aria-label="播放模式">
            <button
              type="button"
              className={`nle-tab-btn ${mode === "excerpt" ? "active" : ""}`}
              onClick={() => setMode("excerpt")}
            >
              片段
            </button>
            <button
              type="button"
              className={`nle-tab-btn ${mode === "original" ? "active" : ""}`}
              onClick={() => setMode("original")}
            >
              原片上下文
            </button>
          </div>
        </div>

        <div className="nle-video-stage">
          <div className="nle-tc-overlay">
            <span className="rec-dot" aria-hidden="true" />
            <span>{formatTimecode(globalTime)}</span>
            <span style={{ color: "var(--ink-muted)" }}>
              {mode === "excerpt" ? "CLIP" : "FULL"}
            </span>
          </div>
          <video
            key={`${activeClip.key}-${mode}`}
            ref={videoRef}
            src={videoSrc}
            controls
            playsInline
            preload="metadata"
            className="nle-video-el"
            onLoadedMetadata={handleLoadedMetadata}
            onTimeUpdate={handleTimeUpdate}
          />
        </div>

        <div className="nle-transport-bar">
          <div style={{ display: "inline-flex", gap: "0.5rem", flexWrap: "wrap" }}>
            <ActionLink
              variant="outline"
              disabled={activeIndex <= 0}
              onClick={onPrev}
            >
              <ChevronLeft size={14} />
              上一段
            </ActionLink>
            <ActionLink
              variant="outline"
              disabled={activeIndex >= totalCount - 1}
              onClick={onNext}
            >
              下一段
              <ChevronRight size={14} />
            </ActionLink>
            <ActionLink
              variant="outline"
              onClick={() => setLightboxOpen(true)}
            >
              <Maximize2 size={13} />
              代表帧大图
            </ActionLink>
          </div>

          <ActionLink
            variant="solid"
            href={activeClip.download_url}
            download
          >
            <Download size={14} />
            导出精确 MP4
          </ActionLink>
        </div>

        <div className="nle-spec-strip">
          <div className="nle-spec-cell">
            <div className="nle-spec-label">时间区间</div>
            <div className="nle-spec-val">
              {formatTimecode(activeClip.start)} — {formatTimecode(activeClip.end)}
            </div>
          </div>
          <div className="nle-spec-cell">
            <div className="nle-spec-label">持续时长</div>
            <div className="nle-spec-val">{formatDuration(activeClip.duration)}</div>
          </div>
          <div className="nle-spec-cell">
            <div className="nle-spec-label">峰值时刻</div>
            <div className="nle-spec-val">{formatTimecode(activeClip.peak)}</div>
          </div>
          <div className="nle-spec-cell">
            <div className="nle-spec-label">置信度</div>
            <div className="nle-spec-val">{activeClip.score.toFixed(2)}</div>
            <div className="nle-meter-track">
              <div className="nle-meter-fill" style={{ width: `${scorePct}%` }} />
            </div>
          </div>
        </div>

        <InteractiveTimeline
          duration={timeline?.duration ?? activeClip.video_duration ?? activeClip.end}
          clips={timeline?.clips ?? [activeClip]}
          activeClip={activeClip}
          currentTimeSec={globalTime}
          onSelectClip={onSelectFromTimeline}
        />
      </div>

      <AnimatePresence>
        {lightboxOpen && (
          <motion.div
            className="lightbox-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setLightboxOpen(false)}
          >
            <motion.div
              className="lightbox-frame"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.2 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "0.75rem 1rem",
                  borderBottom: "1px solid var(--rule-hairline)",
                }}
              >
                <div className="mono" style={{ display: "flex", alignItems: "center", gap: "0.75rem", fontSize: "0.78rem" }}>
                  <span style={{ color: "var(--ink-primary)", fontWeight: 600 }}>代表帧预览</span>
                  <span style={{ color: "var(--accent-orange)" }}>{activeClip.label_zh}</span>
                  <span style={{ color: "var(--ink-muted)" }}>
                    峰值 {formatTimecode(activeClip.peak)} · {activeClip.score.toFixed(2)}
                  </span>
                </div>
                <button
                  type="button"
                  className="action-outline"
                  style={{ padding: "0.25rem 0.45rem" }}
                  onClick={() => setLightboxOpen(false)}
                  aria-label="关闭大图预览"
                >
                  <X size={15} />
                </button>
              </div>
              <div style={{ padding: "1rem", background: "#000" }}>
                <img
                  src={activeClip.thumb_url}
                  alt={`${activeClip.name} 代表帧`}
                  style={{
                    width: "100%",
                    maxHeight: "72vh",
                    objectFit: "contain",
                    display: "block",
                  }}
                />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
