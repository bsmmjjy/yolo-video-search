import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Film,
  Maximize2,
  X,
  Zap,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ClipItem, TimelineResponse } from "../api/types";
import { clamp, formatDuration, formatTimecode } from "../utils/format";
import { InteractiveTimeline } from "./InteractiveTimeline";
import { LightBeamButton } from "./LightBeamButton";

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
  const [scanAnimKey, setScanAnimKey] = useState<string>(activeClip.key);
  const [showScanline, setShowScanline] = useState<boolean>(true);

  // 切换片段或播放模式时重置 Playhead 并触发约 1.15s 激光扫屏过渡
  useEffect(() => {
    setGlobalTime(activeClip.start);
    setScanAnimKey(`${activeClip.key}-${mode}`);
    setShowScanline(true);
    const timer = window.setTimeout(() => setShowScanline(false), 1200);
    return () => window.clearTimeout(timer);
  }, [activeClip.key, activeClip.start, mode]);

  // 原片模式下加载元数据后自动定位到当前命中起点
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

  // 键盘快捷键：左右箭头切片段，空格播放/暂停，Esc 关闭灯箱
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
      <motion.div
        className="glass-panel monitor-card"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
      >
        <div className="monitor-top">
          <div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.5rem",
                flexWrap: "wrap",
              }}
            >
              <strong style={{ fontSize: "1rem" }}>🎬 {activeClip.name}</strong>
              <span
                className={`badge ${
                  activeClip.label === "person" ? "badge-person" : "badge-car"
                }`}
              >
                {activeClip.label_zh}
              </span>
              {activeClip.is_short && (
                <span className="badge badge-short">
                  <Zap size={11} /> 短镜头 ≤2s
                </span>
              )}
            </div>
            <div
              style={{
                marginTop: "0.2rem",
                fontSize: "0.78rem",
                color: "var(--text-muted)",
                fontFamily: "var(--font-mono)",
              }}
            >
              素材 #{activeClip.id.slice(0, 8)} · 第 {activeIndex + 1} / {totalCount} 段 · 快捷键 ←/→ 切换 · Space 播放
            </div>
          </div>

          {/* 精准片段 / 原片上下文 切换 */}
          <div className="nav-segmented">
            <button
              type="button"
              className={`nav-tab ${mode === "excerpt" ? "active" : ""}`}
              onClick={() => setMode("excerpt")}
              style={{ padding: "0.38rem 0.72rem", fontSize: "0.78rem" }}
            >
              {mode === "excerpt" && (
                <motion.span
                  layoutId="monitor-mode-pill"
                  className="nav-tab-indicator"
                  transition={{ type: "spring", stiffness: 420, damping: 32 }}
                />
              )}
              <span>精确命中段</span>
            </button>
            <button
              type="button"
              className={`nav-tab ${mode === "original" ? "active" : ""}`}
              onClick={() => setMode("original")}
              style={{ padding: "0.38rem 0.72rem", fontSize: "0.78rem" }}
            >
              {mode === "original" && (
                <motion.span
                  layoutId="monitor-mode-pill"
                  className="nav-tab-indicator"
                  transition={{ type: "spring", stiffness: 420, damping: 32 }}
                />
              )}
              <Film size={13} />
              <span>原片上下文</span>
            </button>
          </div>
        </div>

        {/* 主播放器 + 实时时间码 HUD + YOLO TRACKING 徽章 + 切段激光扫屏线 */}
        <div className="monitor-video-wrap">
          <div className="monitor-hud">
            <span className="monitor-hud-dot" />
            <span>
              {mode === "excerpt" ? "CLIP" : "RAW"} · TC {formatTimecode(globalTime)}
            </span>
          </div>
          <div className="monitor-tracking-badge">
            <span className="monitor-tracking-dot" />
            <span>YOLO TRACKING · {activeClip.label.toUpperCase()}</span>
          </div>
          {showScanline && <div key={scanAnimKey} className="video-scanline" />}
          <video
            key={`${activeClip.key}-${mode}`}
            ref={videoRef}
            src={videoSrc}
            controls
            playsInline
            preload="metadata"
            className="monitor-video"
            onLoadedMetadata={handleLoadedMetadata}
            onTimeUpdate={handleTimeUpdate}
          />
        </div>

        {/* 操作栏 */}
        <div className="monitor-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onPrev}
            disabled={activeIndex <= 0}
          >
            <ChevronLeft size={16} />
            上一段
          </button>

          <LightBeamButton href={activeClip.download_url} download fullWidth>
            <Download size={15} />
            导出精确 MP4
          </LightBeamButton>

          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setLightboxOpen(true)}
          >
            <Maximize2 size={15} />
            代表帧检测大图
          </button>

          <button
            type="button"
            className="btn btn-secondary"
            onClick={onNext}
            disabled={activeIndex >= totalCount - 1}
          >
            下一段
            <ChevronRight size={16} />
          </button>
        </div>

        {/* 4 格单行元信息 */}
        <div className="meta-grid">
          <div className="meta-cell">
            <div className="meta-cell-label">时间区间</div>
            <div className="meta-cell-val">
              {formatTimecode(activeClip.start)}–{formatTimecode(activeClip.end)}
            </div>
          </div>
          <div className="meta-cell">
            <div className="meta-cell-label">持续时长</div>
            <div className="meta-cell-val">{formatDuration(activeClip.duration)}</div>
          </div>
          <div className="meta-cell">
            <div className="meta-cell-label">峰值时刻</div>
            <div className="meta-cell-val">{formatTimecode(activeClip.peak)}</div>
          </div>
          <div className="meta-cell">
            <div className="meta-cell-label">峰值置信度</div>
            <div className="meta-cell-val">{activeClip.score.toFixed(2)}</div>
            <div className="conf-track">
              <div className="conf-fill" style={{ width: `${scorePct}%` }} />
            </div>
          </div>
        </div>

        {/* 交互式双轨时间轴 */}
        <InteractiveTimeline
          duration={timeline?.duration ?? activeClip.video_duration ?? activeClip.end}
          clips={timeline?.clips ?? [activeClip]}
          activeClip={activeClip}
          currentTimeSec={globalTime}
          onSelectClip={onSelectFromTimeline}
        />
      </motion.div>

      {/* 代表帧检测框高清灯箱弹窗 */}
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
              className="glass-panel lightbox-card"
              initial={{ opacity: 0, scale: 0.94, y: 14 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 10 }}
              transition={{ duration: 0.22 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: "0.75rem",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                  <strong>🖼️ 代表帧 YOLO 检测框预览</strong>
                  <span
                    className={`badge ${
                      activeClip.label === "person" ? "badge-person" : "badge-car"
                    }`}
                  >
                    {activeClip.label_zh}
                  </span>
                  <span className="mono-tc">
                    峰值 {formatTimecode(activeClip.peak)} · 置信度{" "}
                    {activeClip.score.toFixed(2)}
                  </span>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setLightboxOpen(false)}
                  aria-label="关闭大图预览"
                >
                  <X size={18} />
                </button>
              </div>
              <img
                src={activeClip.thumb_url}
                alt={`${activeClip.name} 代表帧`}
                style={{
                  width: "100%",
                  maxHeight: "72vh",
                  objectFit: "contain",
                  borderRadius: "10px",
                  background: "#020617",
                }}
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
