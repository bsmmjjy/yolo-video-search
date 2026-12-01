import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";
import type { ClipItem } from "../api/types";
import { formatDuration, formatTimecode } from "../utils/format";

interface ClipCardStreamProps {
  clips: ClipItem[];
  activeKey: string;
  onSelect: (clip: ClipItem) => void;
}

const PAGE_SIZE = 20;

/**
 * 工作台左栏行式片段索引列表（零卡片外框，1px 水平细线分隔，选中行左侧 3px 钨丝橙竖标）。
 */
export function ClipCardStream({
  clips,
  activeKey,
  onSelect,
}: ClipCardStreamProps) {
  const [page, setPage] = useState(0);
  const totalPages = Math.max(1, Math.ceil(clips.length / PAGE_SIZE));

  useEffect(() => {
    if (page >= totalPages) {
      setPage(Math.max(0, totalPages - 1));
    }
  }, [page, totalPages]);

  useEffect(() => {
    const idx = clips.findIndex((c) => c.key === activeKey);
    if (idx >= 0) {
      const targetPage = Math.floor(idx / PAGE_SIZE);
      if (targetPage !== page) setPage(targetPage);
    }
  }, [activeKey, clips]);

  const start = page * PAGE_SIZE;
  const visible = clips.slice(start, start + PAGE_SIZE);

  return (
    <aside className="nle-bin" aria-label="命中片段索引">
      <div className="nle-bin-head">
        <span>CLIPS · {String(clips.length).padStart(2, "0")}</span>
        {totalPages > 1 && (
          <div style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem" }}>
            <button
              type="button"
              className="action-outline"
              style={{ padding: "0.2rem 0.35rem" }}
              disabled={page === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              aria-label="上一页"
            >
              <ChevronLeft size={13} />
            </button>
            <span className="mono" style={{ fontSize: "0.72rem", color: "var(--ink-secondary)" }}>
              {page + 1}/{totalPages}
            </span>
            <button
              type="button"
              className="action-outline"
              style={{ padding: "0.2rem 0.35rem" }}
              disabled={page >= totalPages - 1}
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              aria-label="下一页"
            >
              <ChevronRight size={13} />
            </button>
          </div>
        )}
      </div>

      <div className="nle-bin-rows">
        {visible.map((clip, i) => {
          const isActive = clip.key === activeKey;
          const seq = start + i + 1;
          return (
            <button
              key={clip.key}
              type="button"
              className={`nle-clip-row ${isActive ? "active" : ""}`}
              onClick={() => onSelect(clip)}
            >
              <div className="nle-clip-thumb">
                <img
                  src={clip.thumb_url}
                  alt={`${clip.name} ${clip.label_zh}`}
                  loading="lazy"
                />
              </div>

              <div className="nle-clip-meta">
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "baseline",
                    gap: "0.4rem",
                  }}
                >
                  <span
                    style={{
                      fontSize: "0.84rem",
                      fontWeight: isActive ? 600 : 500,
                      color: "var(--ink-primary)",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {clip.name}
                  </span>
                  <span className="mono" style={{ fontSize: "0.68rem", color: "var(--ink-dim)", flexShrink: 0 }}>
                    {String(seq).padStart(2, "0")}
                  </span>
                </div>

                <div
                  className="mono"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "0.45rem",
                    fontSize: "0.72rem",
                    color: "var(--ink-secondary)",
                  }}
                >
                  <span style={{ color: isActive ? "var(--accent-orange)" : "var(--ink-primary)" }}>
                    {clip.label_zh}
                  </span>
                  <span style={{ color: "var(--ink-dim)" }}>/</span>
                  <span>
                    {formatTimecode(clip.start)}–{formatTimecode(clip.end)}
                  </span>
                </div>

                <div
                  className="mono"
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    fontSize: "0.7rem",
                    color: "var(--ink-muted)",
                  }}
                >
                  <span>
                    {formatDuration(clip.duration)}
                    {clip.is_short ? " · 短镜头" : ""} · {clip.score.toFixed(2)}
                  </span>
                  {isActive && (
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "0.35rem",
                        color: "var(--accent-orange)",
                      }}
                    >
                      <span className="eq-bars" aria-hidden="true">
                        <span className="eq-bar" />
                        <span className="eq-bar" />
                        <span className="eq-bar" />
                      </span>
                      ON AIR
                    </span>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </aside>
  );
}
