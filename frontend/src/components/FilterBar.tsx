import { useEffect, useState } from "react";
import { fetchSearchFacets } from "../api/client";
import { RotateCcw } from "lucide-react";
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

/**
 * 剪辑工作台单行 NLE 细线工具条（零圆角、零胶囊、1px 底部分隔线）。
 */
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
  const [facets, setFacets] = useState<Record<string, Record<string, number>>>({});
  useEffect(() => {
    const request = new AbortController();
    // Free-text search also works when suggestions are unavailable.
    fetchSearchFacets(request.signal).then(setFacets).catch(() => {});
    return () => request.abort();
  }, [summary.indexed_videos, summary.total_clips]);
  const groups = Object.entries(facets).map(([group, counts]) => ({
    group, entries: Object.entries(counts).filter(([, count]) => count > 0),
  })).filter(({ entries }) => entries.length > 0);
  const terms = groups.flatMap(({ entries }) => entries.map(([term]) => term));

  const categories = [
    {
      id: "all",
      q: "全部",
      label: "全部",
      count: summary.total_clips,
      active: isValidQuery && activeLabel === null,
    },
    {
      id: "person",
      q: "行人",
      label: "行人",
      count: summary.person_clips,
      active: activeLabel === "person",
    },
    {
      id: "car",
      q: "汽车",
      label: "汽车",
      count: summary.car_clips,
      active: activeLabel === "car",
    },
  ];

  return (
    <section className="nle-toolbar" aria-label="检索筛选栏">
      <div className="nle-tabs" role="group" aria-label="快捷目标类别">
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            className={`nle-tab-btn ${cat.active ? "active" : ""}`}
            onClick={() => onChange({ q: cat.q })}
          >
            {cat.label}{" "}
            <span className="mono" style={{ fontSize: "0.72rem", color: "var(--ink-dim)" }}>
              {cat.count}
            </span>
          </button>
        ))}
      </div>

      <div className="nle-controls">
        <select
          className="nle-select"
          aria-label="浏览可检索词条"
          value={terms.includes(query.q) ? query.q : ""}
          onChange={(e) => onChange({ q: e.target.value || "全部" })}
        >
          <option value="">浏览词库（全部素材）</option>
          {groups.map(({ group, entries }) => (
            <optgroup key={group} label={group}>
              {entries.map(([term, count]) => (
                <option key={term} value={term}>{term} · {count} 段</option>
              ))}
            </optgroup>
          ))}
        </select>
        <input
          type="text"
          className="nle-input"
          style={{ width: 170 }}
          value={query.q === "全部" ? "" : query.q}
          onChange={(e) => {
            const v = e.target.value;
            onChange({ q: v.trim() === "" ? "全部" : v });
          }}
          list="indexed-object-terms"
          placeholder="输入目标或主题，如单车、冲浪…"
          aria-label="物体类别关键词"
        />

        <datalist id="indexed-object-terms">
          {terms.map((term) => <option key={term} value={term} />)}
        </datalist>

        <select
          className="nle-select"
          aria-label="来源视频"
          value={query.videoId}
          onChange={(e) => onChange({ videoId: e.target.value })}
        >
          <option value="ALL">全部素材</option>
          {videos.map((v) => (
            <option key={v.id} value={v.id}>
              {v.name}
            </option>
          ))}
        </select>

        <label
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "0.5rem",
            fontSize: "0.76rem",
            color: "var(--ink-muted)",
          }}
        >
          <span>阈值</span>
          <input
            type="range"
            className="nle-range"
            min={0.25}
            max={0.95}
            step={0.05}
            value={query.minScore}
            onChange={(e) => onChange({ minScore: Number(e.target.value) })}
          />
          <span className="mono" style={{ color: "var(--ink-primary)", minWidth: "2.2rem" }}>
            {query.minScore.toFixed(2)}
          </span>
        </label>

        <select
          className="nle-select"
          aria-label="镜头长度"
          value={query.shot}
          onChange={(e) => onChange({ shot: e.target.value as ShotFilter })}
        >
          <option value="all">全部镜头</option>
          <option value="short">短镜头 ≤2s</option>
          <option value="normal">常规 &gt;2s</option>
        </select>

        <select
          className="nle-select"
          aria-label="排序方式"
          value={query.sort}
          onChange={(e) => onChange({ sort: e.target.value as SortMode })}
        >
          <option value="time">时间顺序</option>
          <option value="score_desc">置信度优先</option>
          <option value="duration_desc">时长从长到短</option>
          <option value="duration_asc">短镜头优先</option>
        </select>

        <span
          className="mono"
          style={{
            fontSize: "0.74rem",
            color: "var(--ink-muted)",
            paddingLeft: "0.4rem",
            borderLeft: "1px solid var(--rule-hairline)",
            whiteSpace: "nowrap",
          }}
        >
          <strong style={{ color: "var(--accent-orange)" }}>{totalMatched}</strong> 段 · 短{" "}
          {shortCount} · 均 {avgScore.toFixed(2)}
        </span>

        <button
          type="button"
          className="action-link"
          style={{ fontSize: "0.78rem", padding: "0.2rem 0" }}
          onClick={onReset}
        >
          <RotateCcw size={12} />
          重置
        </button>
      </div>
    </section>
  );
}
