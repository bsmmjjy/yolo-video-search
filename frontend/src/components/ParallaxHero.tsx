import { motion, useScroll, useTransform } from "framer-motion";
import { useRef } from "react";
import type { ClipItem, LibrarySummary } from "../api/types";
import { formatTimecode } from "../utils/format";
import { ActionLink } from "./ActionLink";
import { RevealText } from "./RevealText";

interface ParallaxHeroProps {
  summary: LibrarySummary;
  heroClip: ClipItem | null;
  onEnterWorkbench: () => void;
  onEnterLibrary: () => void;
  onPlayHeroClip: (clip: ClipItem) => void;
}

/**
 * 全屏电影海报式首屏：真实剧照铺满视口，随滚动轻微下移，左下衬线主标，右下剧照编目。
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

  const bgY = useTransform(scrollYProgress, [0, 1], ["0%", "14%"]);
  const bgScale = useTransform(scrollYProgress, [0, 1], [1.02, 1.1]);
  const copyY = useTransform(scrollYProgress, [0, 1], [0, -34]);
  const copyOpacity = useTransform(scrollYProgress, [0, 0.85], [1, 0.25]);

  return (
    <section ref={heroRef} className="cinema-hero">
      <motion.div
        className="cinema-hero-bg"
        style={{ y: bgY, scale: bgScale }}
        aria-hidden="true"
      >
        {heroClip ? (
          <img
            src={heroClip.thumb_url}
            alt={heroClip.name}
            className="cinema-hero-img"
          />
        ) : (
          <div className="cinema-hero-fallback" />
        )}
      </motion.div>

      <div className="cinema-hero-scrim" aria-hidden="true" />

      <motion.div
        className="cinema-hero-content"
        style={{ y: copyY, opacity: copyOpacity }}
      >
        <div>
          <div className="cinema-hero-kicker">
            <span className="rec-dot" aria-hidden="true" />
            <span>ARCHIVE · {String(summary.total_videos).padStart(2, "0")} REELS</span>
            <span style={{ color: "var(--ink-dim)" }}>/</span>
            <span>{String(summary.total_clips).padStart(2, "0")} CLIPS</span>
          </div>

          <RevealText
            as="h1"
            className="cinema-hero-title"
            lines={["快速找到", "你要的那几秒画面"]}
            delay={0.05}
          />

          <p className="cinema-hero-lead">
            导入本地视频素材，按画面中的目标自动切分为清晰区间，直接对照时间轴预览并导出所需片段。
          </p>

          <div className="cinema-hero-actions">
            <ActionLink variant="solid" arrow="right" onClick={onEnterWorkbench}>
              进入工作台
            </ActionLink>
            <ActionLink variant="link" arrow="up-right" onClick={onEnterLibrary}>
              浏览素材库
            </ActionLink>
          </div>
        </div>

        {heroClip && (
          <button
            type="button"
            className="cinema-hero-still-meta"
            onClick={() => onPlayHeroClip(heroClip)}
          >
            <span
              className="mono"
              style={{
                fontSize: "0.68rem",
                letterSpacing: "0.14em",
                color: "var(--ink-muted)",
              }}
            >
              FEATURED FRAME · {heroClip.label_zh}
            </span>
            <span
              className="mono still-meta-link"
              style={{
                fontSize: "0.86rem",
                color: "var(--ink-primary)",
                transition: "color 0.2s ease",
              }}
            >
              {heroClip.name}
            </span>
            <span
              className="mono"
              style={{ fontSize: "0.78rem", color: "var(--accent-orange)" }}
            >
              {formatTimecode(heroClip.start)} — {formatTimecode(heroClip.end)}
            </span>
          </button>
        )}
      </motion.div>
    </section>
  );
}
