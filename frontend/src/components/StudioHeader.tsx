import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useScroll,
  useSpring,
} from "framer-motion";
import {
  ChevronDown,
  Compass,
  Film,
  FolderKanban,
  Play,
  Sparkles,
} from "lucide-react";
import { useRef, useState } from "react";
import type { ClipsQueryParams, LibrarySummary, VideoItem } from "../api/types";
import { useAnimatedNumber } from "../hooks/useAnimatedNumber";
import { useRouter } from "../router/RouterContext";

interface StudioHeaderProps {
  summary: LibrarySummary;
  videos: VideoItem[];
  onQuickSearch: (next: Partial<ClipsQueryParams>) => void;
}

type HoverMenuKey = "workbench" | "library" | null;

/**
 * 吸顶玻璃导航栏 + 滚动进度条 + 悬停快捷菜单。
 */
export function StudioHeader({
  summary,
  videos,
  onQuickSearch,
}: StudioHeaderProps) {
  const { routeName, navigate } = useRouter();
  const [scrolled, setScrolled] = useState(false);
  const [openMenu, setOpenMenu] = useState<HoverMenuKey>(null);
  const closeTimerRef = useRef<number | null>(null);

  const { scrollY, scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 240,
    damping: 30,
    restDelta: 0.001,
  });

  useMotionValueEvent(scrollY, "change", (latest) => {
    setScrolled(latest > 24);
  });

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
    }, 150);
  };

  const recentVideos = videos.filter((v) => v.total_clips > 0).slice(0, 4);

  return (
    <header className={`sticky-header-wrap ${scrolled ? "is-scrolled" : ""}`}>
      <motion.div
        className="header-scroll-progress"
        style={{ scaleX: smoothProgress }}
        aria-hidden="true"
      />

      <div className="app-container header-inner">
        <div className="glass-panel studio-header-bar">
          <button
            type="button"
            className="brand-group brand-link-btn"
            onClick={() => navigate("/")}
            title="回到首页"
          >
            <span className="brand-logo">
              <Sparkles size={18} strokeWidth={2.3} />
            </span>
            <div className="brand-title">ClipPulse</div>
          </button>

          <nav className="nav-segmented" aria-label="主导航">
            <button
              type="button"
              className={`nav-tab ${routeName === "home" ? "active" : ""}`}
              onClick={() => {
                setOpenMenu(null);
                navigate("/");
              }}
            >
              {routeName === "home" && (
                <motion.span
                  layoutId="studio-nav-pill"
                  className="nav-tab-indicator"
                  transition={{ type: "spring", stiffness: 420, damping: 32 }}
                />
              )}
              <Compass size={15} />
              <span>首页</span>
            </button>

            <div
              className="nav-dropdown-anchor"
              onMouseEnter={() => openHover("workbench")}
              onMouseLeave={scheduleClose}
            >
              <button
                type="button"
                className={`nav-tab ${routeName === "workbench" ? "active" : ""}`}
                onClick={() => {
                  setOpenMenu(null);
                  navigate("/workbench");
                }}
              >
                {routeName === "workbench" && (
                  <motion.span
                    layoutId="studio-nav-pill"
                    className="nav-tab-indicator"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                  />
                )}
                <Film size={15} />
                <span>检索工作台 ({animClips})</span>
                <ChevronDown size={13} style={{ opacity: 0.7 }} />
              </button>

              <AnimatePresence>
                {openMenu === "workbench" && (
                  <motion.div
                    className="glass-panel hover-mega-menu"
                    style={{ width: 300 }}
                    initial={{ opacity: 0, y: 10, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.97 }}
                    transition={{ duration: 0.18 }}
                  >
                    <div className="mega-menu-grid">
                      <button
                        type="button"
                        className="mega-menu-item"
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
                        className="mega-menu-item"
                        onClick={() => {
                          setOpenMenu(null);
                          onQuickSearch({ q: "行人", videoId: "ALL", shot: "all" });
                          navigate("/workbench");
                        }}
                      >
                        <strong style={{ color: "#6EE7B7" }}>行人</strong>
                        <span>{summary.person_clips} 段</span>
                      </button>

                      <button
                        type="button"
                        className="mega-menu-item"
                        onClick={() => {
                          setOpenMenu(null);
                          onQuickSearch({ q: "汽车", videoId: "ALL", shot: "all" });
                          navigate("/workbench");
                        }}
                      >
                        <strong style={{ color: "#7DD3FC" }}>汽车</strong>
                        <span>{summary.car_clips} 段</span>
                      </button>

                      <button
                        type="button"
                        className="mega-menu-item"
                        onClick={() => {
                          setOpenMenu(null);
                          onQuickSearch({ q: "全部", videoId: "ALL", shot: "short" });
                          navigate("/workbench");
                        }}
                      >
                        <strong style={{ color: "#FCD34D" }}>短镜头</strong>
                        <span>2 秒以内</span>
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <div
              className="nav-dropdown-anchor"
              onMouseEnter={() => openHover("library")}
              onMouseLeave={scheduleClose}
            >
              <button
                type="button"
                className={`nav-tab ${
                  routeName === "library" || routeName === "video" ? "active" : ""
                }`}
                onClick={() => {
                  setOpenMenu(null);
                  navigate("/library");
                }}
              >
                {(routeName === "library" || routeName === "video") && (
                  <motion.span
                    layoutId="studio-nav-pill"
                    className="nav-tab-indicator"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                  />
                )}
                <FolderKanban size={15} />
                <span>素材资产 ({animVideos})</span>
                <ChevronDown size={13} style={{ opacity: 0.7 }} />
              </button>

              <AnimatePresence>
                {openMenu === "library" && (
                  <motion.div
                    className="glass-panel hover-mega-menu"
                    style={{ right: 0, left: "auto", width: 320 }}
                    initial={{ opacity: 0, y: 10, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.97 }}
                    transition={{ duration: 0.18 }}
                  >
                    <button
                      type="button"
                      className="mega-menu-item"
                      style={{ width: "100%", marginBottom: recentVideos.length ? "0.45rem" : 0 }}
                      onClick={() => {
                        setOpenMenu(null);
                        navigate("/library");
                      }}
                    >
                      <strong>打开素材库</strong>
                      <span>
                        已就绪 {summary.indexed_videos} / {summary.total_videos}
                      </span>
                    </button>

                    {recentVideos.length > 0 && (
                      <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
                        {recentVideos.map((v) => (
                          <button
                            key={v.id}
                            type="button"
                            className="mega-video-row"
                            onClick={() => {
                              setOpenMenu(null);
                              navigate(`/video/${encodeURIComponent(v.id)}`);
                            }}
                          >
                            {v.cover_url ? (
                              <img src={v.cover_url} alt={v.name} />
                            ) : (
                              <span className="mega-video-fallback">
                                <Play size={12} />
                              </span>
                            )}
                            <div style={{ minWidth: 0, textAlign: "left", flex: 1 }}>
                              <div className="mega-video-name">{v.name}</div>
                              <div className="mega-video-sub">{v.total_clips} 段</div>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </nav>

          <div className="pill-group">
            <span className="stat-pill">
              已就绪 <strong>{summary.indexed_videos}/{animVideos}</strong>
            </span>
          </div>
        </div>
      </div>
    </header>
  );
}
