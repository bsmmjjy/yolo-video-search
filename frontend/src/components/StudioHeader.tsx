import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useScroll,
  useSpring,
} from "framer-motion";
import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ClipsQueryParams, LibrarySummary, VideoItem } from "../api/types";
import { useAnimatedNumber } from "../hooks/useAnimatedNumber";
import { useRouter } from "../router/RouterContext";

interface StudioHeaderProps {
  summary: LibrarySummary;
  videos: VideoItem[];
  onQuickSearch: (next: Partial<ClipsQueryParams>) => void;
}

type HoverMenuKey = "workbench" | "library" | null;

function formatClockNow(): string {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, "0");
  const m = String(now.getMinutes()).padStart(2, "0");
  const s = String(now.getSeconds()).padStart(2, "0");
  return `${h}:${m}:${s}`;
}

/**
 * 极简 1px 细线吸顶导航栏 + 钨丝橙滚动进度细线 + 实底编目悬停菜单 + 实时时间码。
 */
export function StudioHeader({
  summary,
  videos,
  onQuickSearch,
}: StudioHeaderProps) {
  const { routeName, navigate } = useRouter();
  const [scrolled, setScrolled] = useState(false);
  const [openMenu, setOpenMenu] = useState<HoverMenuKey>(null);
  const [clockText, setClockText] = useState<string>(() => formatClockNow());
  const closeTimerRef = useRef<number | null>(null);

  const { scrollY, scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 260,
    damping: 32,
    restDelta: 0.001,
  });

  useMotionValueEvent(scrollY, "change", (latest) => {
    setScrolled(latest > 24);
  });

  useEffect(() => {
    const timer = window.setInterval(() => {
      setClockText(formatClockNow());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const animVideos = Math.round(useAnimatedNumber(summary.total_videos));
  const animClips = Math.round(useAnimatedNumber(summary.total_clips));

  const openHover = (key: HoverMenuKey) => {
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setOpenMenu(key);
  };

  const scheduleClose = () => {
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = window.setTimeout(() => {
      setOpenMenu(null);
    }, 140);
  };

  const recentVideos = videos.filter((v) => v.total_clips > 0).slice(0, 5);

  return (
    <header className={`editorial-header ${scrolled ? "is-scrolled" : ""}`}>
      <motion.div
        className="header-progress-line"
        style={{ scaleX: smoothProgress }}
        aria-hidden="true"
      />

      <div className="header-row">
        <button
          type="button"
          className="header-brand"
          onClick={() => {
            setOpenMenu(null);
            navigate("/");
          }}
          title="回到首页"
        >
          <span className="rec-dot" aria-hidden="true" />
          <span>ClipPulse</span>
        </button>

        <nav className="header-nav" aria-label="主导航">
          <div className="nav-item-wrap">
            <button
              type="button"
              className={`nav-text-btn ${routeName === "home" ? "active" : ""}`}
              onClick={() => {
                setOpenMenu(null);
                navigate("/");
              }}
            >
              <span>首页</span>
              {routeName === "home" && (
                <motion.span
                  layoutId="editorial-nav-line"
                  className="nav-underline"
                  transition={{ type: "spring", stiffness: 440, damping: 36 }}
                />
              )}
            </button>
          </div>

          <div
            className="nav-item-wrap"
            onMouseEnter={() => openHover("workbench")}
            onMouseLeave={scheduleClose}
          >
            <button
              type="button"
              className={`nav-text-btn ${routeName === "workbench" ? "active" : ""}`}
              onClick={() => {
                setOpenMenu(null);
                navigate("/workbench");
              }}
            >
              <span>工作台</span>
              <span className="nav-count">{animClips}</span>
              <ChevronDown size={12} style={{ opacity: 0.6 }} />
              {routeName === "workbench" && (
                <motion.span
                  layoutId="editorial-nav-line"
                  className="nav-underline"
                  transition={{ type: "spring", stiffness: 440, damping: 36 }}
                />
              )}
            </button>

            <AnimatePresence>
              {openMenu === "workbench" && (
                <motion.div
                  className="editorial-dropdown"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 4 }}
                  transition={{ duration: 0.16 }}
                >
                  <div className="dropdown-section-label">QUICK FILTER</div>
                  <button
                    type="button"
                    className="dropdown-row"
                    onClick={() => {
                      setOpenMenu(null);
                      onQuickSearch({ q: "全部", videoId: "ALL", shot: "all" });
                      navigate("/workbench");
                    }}
                  >
                    <strong>全部片段</strong>
                    <span>{summary.total_clips} 段</span>
                  </button>
                  <button
                    type="button"
                    className="dropdown-row"
                    onClick={() => {
                      setOpenMenu(null);
                      onQuickSearch({ q: "行人", videoId: "ALL", shot: "all" });
                      navigate("/workbench");
                    }}
                  >
                    <strong>行人片段</strong>
                    <span>{summary.person_clips} 段</span>
                  </button>
                  <button
                    type="button"
                    className="dropdown-row"
                    onClick={() => {
                      setOpenMenu(null);
                      onQuickSearch({ q: "汽车", videoId: "ALL", shot: "all" });
                      navigate("/workbench");
                    }}
                  >
                    <strong>汽车片段</strong>
                    <span>{summary.car_clips} 段</span>
                  </button>
                  <button
                    type="button"
                    className="dropdown-row"
                    onClick={() => {
                      setOpenMenu(null);
                      onQuickSearch({ q: "全部", videoId: "ALL", shot: "short" });
                      navigate("/workbench");
                    }}
                  >
                    <strong>短镜头</strong>
                    <span>2 秒以内</span>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div
            className="nav-item-wrap"
            onMouseEnter={() => openHover("library")}
            onMouseLeave={scheduleClose}
          >
            <button
              type="button"
              className={`nav-text-btn ${
                routeName === "library" || routeName === "video" ? "active" : ""
              }`}
              onClick={() => {
                setOpenMenu(null);
                navigate("/library");
              }}
            >
              <span>素材库</span>
              <span className="nav-count">{animVideos}</span>
              <ChevronDown size={12} style={{ opacity: 0.6 }} />
              {(routeName === "library" || routeName === "video") && (
                <motion.span
                  layoutId="editorial-nav-line"
                  className="nav-underline"
                  transition={{ type: "spring", stiffness: 440, damping: 36 }}
                />
              )}
            </button>

            <AnimatePresence>
              {openMenu === "library" && (
                <motion.div
                  className="editorial-dropdown align-right"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 4 }}
                  transition={{ duration: 0.16 }}
                >
                  <div className="dropdown-section-label">MEDIA ARCHIVE</div>
                  <button
                    type="button"
                    className="dropdown-row"
                    onClick={() => {
                      setOpenMenu(null);
                      navigate("/library");
                    }}
                  >
                    <strong>全部素材目录</strong>
                    <span>
                      {summary.indexed_videos} / {summary.total_videos}
                    </span>
                  </button>

                  {recentVideos.length > 0 && (
                    <>
                      <div className="dropdown-section-label">RECENT REELS</div>
                      {recentVideos.map((v, idx) => (
                        <button
                          key={v.id}
                          type="button"
                          className="dropdown-row"
                          onClick={() => {
                            setOpenMenu(null);
                            navigate(`/video/${encodeURIComponent(v.id)}`);
                          }}
                        >
                          <strong
                            style={{
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            <span
                              className="mono"
                              style={{
                                color: "var(--ink-dim)",
                                marginRight: "0.5rem",
                                fontSize: "0.72rem",
                              }}
                            >
                              {String(idx + 1).padStart(2, "0")}
                            </span>
                            {v.name}
                          </strong>
                          <span>{v.total_clips} 段</span>
                        </button>
                      ))}
                    </>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </nav>

        <div className="header-right-tc">
          <span>{clockText}</span>
          <span className="header-divider" aria-hidden="true" />
          <span style={{ color: "var(--ink-primary)" }}>
            {summary.indexed_videos}/{animVideos}
          </span>
          <span style={{ color: "var(--ink-dim)" }}>REELS</span>
        </div>
      </div>
    </header>
  );
}
