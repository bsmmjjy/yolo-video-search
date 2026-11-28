import { motion } from "framer-motion";
import { RotateCcw, Search } from "lucide-react";
import type {
  ClipsQueryParams,
  LibrarySummary,
  ShotFilter,
  SortMode,
  VideoItem,
} from "../api/types";

interface FilterBarProps {
  summary: LibrarySummary;
  videos: VideoItem[];
  query: ClipsQueryParams;
  activeLabel: string | null;
  isValidQuery: boolean;
  totalMatched: number;
  shortCount: number;
  avgScore: number;
  onChange: (next: Partial<ClipsQueryParams>) => void;
  onReset: () => void;
}

export function FilterBar({
  summary,
  videos,
  query,
  activeLabel,
  isValidQuery,
  totalMatched,
  shortCount,
  avgScore,
  onChange,
  onReset,
}: FilterBarProps) {
  const categories = [
    { id: "all", q: "全部", label: `全部 (${summary.total_clips})`, active: isValidQuery && activeLabel === null },
    { id: "person", q: "行人", label: `行人 (${summary.person_clips})`, active: activeLabel === "person" },
    { id: "car", q: "汽车", label: `汽车 (${summary.car_clips})`, active: activeLabel === "car" },
  ];

  return (
    <motion.section
      className="glass-panel filter-panel"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.34 }}
    >
      <div className="filter-top-row">
        <div className="cat-pills" role="group" aria-label="快捷物体类别">
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              className={`cat-pill ${cat.active ? "active" : ""}`}
              onClick={() => onChange({ q: cat.q })}
            >
              {cat.active && (
                <motion.span
                  layoutId="filter-cat-pill"
                  className="cat-pill-bg"
                  transition={{ type: "spring", stiffness: 420, damping: 32 }}
                />
              )}
              {cat.label}
            </button>
          ))}
        </div>

        <div className="search-input-wrap">
          <Search size={16} className="search-input-icon" />
          <input
            type="text"
            className="studio-input with-icon"
            value={query.q}
            onChange={(e) => onChange({ q: e.target.value })}
            placeholder="输入类别关键词：全部 / 行人 / 汽车 / person / car"
            aria-label="物体类别关键词"
          />
        </div>
      </div>

      <div className="filter-controls-row">
        <label className="control-group">
          <span className="control-label">来源视频</span>
          <select
            className="studio-select"
            value={query.videoId}
            onChange={(e) => onChange({ videoId: e.target.value })}
          >
            <option value="ALL">全部素材视频</option>
            {videos.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name} (#{v.id.slice(0, 6)})
              </option>
            ))}
          </select>
        </label>

        <label className="control-group">
          <span className="control-label">
            <span>最低置信度</span>
            <strong className="mono-tc" style={{ fontSize: "0.72rem" }}>
              {query.minScore.toFixed(2)}
            </strong>
          </span>
          <input
            type="range"
            className="studio-range"
            min={0.25}
            max={0.95}
            step={0.05}
            value={query.minScore}
            onChange={(e) => onChange({ minScore: Number(e.target.value) })}
          />
        </label>

        <label className="control-group">
          <span className="control-label">镜头长度</span>
          <select
            className="studio-select"
            value={query.shot}
            onChange={(e) => onChange({ shot: e.target.value as ShotFilter })}
          >
            <option value="all">全部镜头</option>
            <option value="short">仅短镜头 (≤2s)</option>
            <option value="normal">常规镜头 (&gt;2s)</option>
          </select>
        </label>

        <label className="control-group">
          <span className="control-label">排序方式</span>
          <select
            className="studio-select"
            value={query.sort}
            onChange={(e) => onChange({ sort: e.target.value as SortMode })}
          >
            <option value="time">按视频时间顺序</option>
            <option value="score_desc">按置信度从高到低</option>
            <option value="duration_desc">按时长从长到短</option>
            <option value="duration_asc">按短片段优先</option>
          </select>
        </label>
      </div>

      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "0.6rem",
          marginTop: "0.75rem",
          paddingTop: "0.65rem",
          borderTop: "1px solid rgba(148,163,184,0.12)",
          fontSize: "0.8rem",
          color: "var(--text-muted)",
        }}
      >
        <span>
          共命中 <strong style={{ color: "#38BDF8" }}>{totalMatched}</strong> 个片段 ·
          短镜头 (≤2s) <strong style={{ color: "#F59E0B" }}>{shortCount}</strong> 个 ·
          平均置信度 <strong style={{ color: "#34D399" }}>{avgScore.toFixed(2)}</strong>
        </span>
        <button type="button" className="btn btn-ghost" onClick={onReset} style={{ padding: "0.28rem 0.6rem", fontSize: "0.76rem" }}>
          <RotateCcw size={13} />
          重置筛选
        </button>
      </div>
    </motion.section>
  );
}
