import { motion } from "framer-motion";
import { Film, FolderKanban, Sparkles } from "lucide-react";
import type { LibrarySummary, WorkspaceTab } from "../api/types";
import { useAnimatedNumber } from "../hooks/useAnimatedNumber";

interface StudioHeaderProps {
  summary: LibrarySummary;
  activeTab: WorkspaceTab;
  onTabChange: (tab: WorkspaceTab) => void;
}

export function StudioHeader({
  summary,
  activeTab,
  onTabChange,
}: StudioHeaderProps) {
  const animVideos = Math.round(useAnimatedNumber(summary.total_videos));
  const animIndexed = Math.round(useAnimatedNumber(summary.indexed_videos));
  const animClips = Math.round(useAnimatedNumber(summary.total_clips));

  return (
    <motion.header
      className="glass-panel studio-header"
      initial={{ opacity: 0, y: -12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="brand-group">
        <span className="brand-logo">
          <Sparkles size={19} strokeWidth={2.3} />
        </span>
        <div>
          <h1 className="brand-title">ClipPulse 视频素材智能检索</h1>
          <p className="brand-sub">
            基于 YOLOv8n 与切镜感知的多视频离线索引与剪辑工作台
          </p>
        </div>
      </div>

      <div className="header-right">
        <div className="pill-group">
          <span className="stat-pill">
            素材 <strong>{animVideos}</strong>
          </span>
          <span className="stat-pill">
            已索引 <strong>{animIndexed}</strong>
          </span>
          <span className="stat-pill">
            检出片段 <strong>{animClips}</strong>
          </span>
        </div>

        <nav className="nav-segmented" aria-label="工作区切换">
          <button
            type="button"
            className={`nav-tab ${activeTab === "search" ? "active" : ""}`}
            onClick={() => onTabChange("search")}
          >
            {activeTab === "search" && (
              <motion.span
                layoutId="studio-nav-pill"
                className="nav-tab-indicator"
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
              />
            )}
            <Film size={15} />
            <span>检索工作台 ({summary.total_clips})</span>
          </button>

          <button
            type="button"
            className={`nav-tab ${activeTab === "library" ? "active" : ""}`}
            onClick={() => onTabChange("library")}
          >
            {activeTab === "library" && (
              <motion.span
                layoutId="studio-nav-pill"
                className="nav-tab-indicator"
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
              />
            )}
            <FolderKanban size={15} />
            <span>素材库与索引 ({summary.total_videos})</span>
          </button>
        </nav>
      </div>
    </motion.header>
  );
}
