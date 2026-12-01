import { motion, useScroll, useTransform } from "framer-motion";
import { FolderKanban, Play } from "lucide-react";
import { useRef } from "react";
import type { ClipItem, LibrarySummary } from "../api/types";
import { formatTimecode } from "../utils/format";
import { LightBeamButton } from "./LightBeamButton";

interface ParallaxHeroProps {
  summary: LibrarySummary;
  heroClip: ClipItem | null;
  onEnterWorkbench: () => void;
  onEnterLibrary: () => void;
  onPlayHeroClip: (clip: ClipItem) => void;
}

/**
 * 视差滚动主视觉区块。
 */
export function ParallaxHero({
  summary,
  heroClip,
  onEnterWorkbench,
  onEnterLibrary,
  onPlayHeroClip,
}: ParallaxHeroProps) {
  const heroRef = useRef<HTMLElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"],
  });

  const leftY = useTransform(scrollYProgress, [0, 1], [0, -48]);
  const leftOpacity = useTransform(scrollYProgress, [0, 0.82], [1, 0.2]);
  const rightY = useTransform(scrollYProgress, [0, 1], [0, 62]);
  const rightRotate = useTransform(scrollYProgress, [0, 1], [0, -2.5]);
  const rightScale = useTransform(scrollYProgress, [0, 1], [1, 0.96]);

  return (
    <section ref={heroRef} className="parallax-hero">
      <div className="hero-grid">
        <motion.div
          className="hero-copy"
          style={{ y: leftY, opacity: leftOpacity }}
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
        >
          <h1 className="hero-headline">
            快速找到
            <br />
            <span className="hero-headline-accent">你要的那几秒画面</span>
          </h1>

          <p className="hero-lead">
            导入视频素材，按画面中的目标自动整理成片段，直接预览时间轴并导出所需区间。
          </p>

          <div className="hero-cta-row">
            <LightBeamButton onClick={onEnterWorkbench}>
              <Play size={15} />
              进入检索工作台 ({summary.total_clips})
            </LightBeamButton>

            <button
              type="button"
              className="btn btn-secondary"
              onClick={onEnterLibrary}
            >
              <FolderKanban size={15} />
              管理素材资产 ({summary.total_videos})
            </button>
          </div>
        </motion.div>

        <motion.div
          className="hero-monitor-wrap"
          style={{ y: rightY, rotateZ: rightRotate, scale: rightScale }}
          initial={{ opacity: 0, y: 30, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.62, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
        >
          <div className="glass-panel hero-monitor-card">
            <div className="hero-monitor-head">
              <span className="mono-tc">
                {heroClip ? heroClip.name : "CLIPPULSE"}
              </span>
              {heroClip && (
                <span className="mono-tc" style={{ fontSize: "0.72rem" }}>
                  {formatTimecode(heroClip.start)}–{formatTimecode(heroClip.end)}
                </span>
              )}
            </div>

            <div
              className="hero-monitor-stage"
              role={heroClip ? "button" : undefined}
              tabIndex={heroClip ? 0 : undefined}
              onClick={() => heroClip && onPlayHeroClip(heroClip)}
              onKeyDown={(e) => {
                if (heroClip && (e.key === "Enter" || e.key === " ")) {
                  e.preventDefault();
                  onPlayHeroClip(heroClip);
                }
              }}
            >
              {heroClip ? (
                <>
                  <img
                    src={heroClip.thumb_url}
                    alt={heroClip.name}
                    className="hero-monitor-img"
                  />
                  <span className="thumb-overlay-tl person">
                    {heroClip.label_zh}
                  </span>
                  <span className="thumb-overlay-tr">
                    {heroClip.score.toFixed(2)}
                  </span>
                  <div className="video-scanline loop" />
                  <div className="hero-play-chip">
                    <Play size={14} fill="currentColor" />
                    播放片段
                  </div>
                </>
              ) : (
                <div className="hero-monitor-empty">
                  <Play size={26} color="#38BDF8" />
                  <span>前往素材库导入视频即可预览</span>
                </div>
              )}
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
