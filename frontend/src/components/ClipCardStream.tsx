import { motion } from "framer-motion";
import { ChevronLeft, ChevronRight, Play, Zap } from "lucide-react";
import { useEffect, useState } from "react";
import type { ClipItem } from "../api/types";
import { formatDuration, formatTimecode } from "../utils/format";

interface ClipCardStreamProps {
  clips: ClipItem[];
  activeKey: string;
  onSelect: (clip: ClipItem) => void;
}

const PAGE_SIZE = 20;

export function ClipCardStream({
  clips,
  activeKey,
  onSelect,
}: ClipCardStreamProps) {
  const [page, setPage] = useState(0);
  const totalPages = Math.max(1, Math.ceil(clips.length / PAGE_SIZE));

  // 结果集变化或页码越界时自动修正
  useEffect(() => {
    if (page >= totalPages) {
      setPage(Math.max(0, totalPages - 1));
    }
  }, [page, totalPages]);

  // 当前播放卡片切到别的页时自动跟随翻页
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
    <aside className="glass-panel stream-panel">
      <div className="stream-header">
        <strong style={{ fontSize: "0.95rem" }}>
          🎯 命中结果流（共 {clips.length} 段）
        </strong>
        {totalPages > 1 && (
          <div style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ padding: "0.28rem 0.45rem" }}
              disabled={page === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
            >
              <ChevronLeft size={14} />
            </button>
            <span className="mono-tc" style={{ fontSize: "0.74rem" }}>
              {page + 1}/{totalPages}
            </span>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ padding: "0.28rem 0.45rem" }}
              disabled={page >= totalPages - 1}
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
            >
              <ChevronRight size={14} />
            </button>
          </div>
        )}
      </div>

      <div className="stream-list">
        {visible.map((clip, i) => {
          const isActive = clip.key === activeKey;
          return (
            <motion.div
              key={clip.key}
              role="button"
              tabIndex={0}
              className={`clip-card ${isActive ? "active" : ""}`}
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.24, delay: Math.min(i * 0.03, 0.28) }}
              whileHover={{ x: 2 }}
              onClick={() => onSelect(clip)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelect(clip);
                }
              }}
            >
              <div className="clip-thumb-box">
                <img
                  src={clip.thumb_url}
                  alt={`${clip.name} ${clip.label_zh}`}
                  className="clip-thumb-img"
                  loading="lazy"
                />
                <span
                  className={`thumb-overlay-tl ${
                    clip.label === "person" ? "person" : "car"
                  }`}
                >
                  {clip.label_zh}
                </span>
                <span className="thumb-overlay-tr">{clip.score.toFixed(2)}</span>
              </div>

              <div className="clip-info">
                <div>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: "0.35rem",
                      marginBottom: "0.28rem",
                    }}
                  >
                    <span
                      style={{
                        fontWeight: 600,
                        fontSize: "0.86rem",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {clip.name}
                    </span>
                    <span style={{ fontSize: "0.72rem", color: "var(--text-dim)", fontFamily: "var(--font-mono)" }}>
                      #{clip.id.slice(0, 6)}
                    </span>
                  </div>

                  <div style={{ display: "flex", flexWrap: "wrap", gap: "0.34rem", alignItems: "center" }}>
                    <span
                      className={`badge ${
                        clip.label === "person" ? "badge-person" : "badge-car"
                      }`}
                    >
                      {clip.label_zh}
                    </span>
                    {clip.is_short && (
                      <span className="badge badge-short">
                        <Zap size={10} /> 短镜头
                      </span>
                    )}
                    <span className="mono-tc" style={{ fontSize: "0.72rem" }}>
                      {formatTimecode(clip.start)}–{formatTimecode(clip.end)}
                    </span>
                  </div>
                </div>

                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    fontSize: "0.75rem",
                    color: "var(--text-muted)",
                  }}
                >
                  <span>
                    时长 {formatDuration(clip.duration)} · 置信度{" "}
                    <strong style={{ color: "var(--text-primary)" }}>
                      {clip.score.toFixed(2)}
                    </strong>
                  </span>
                  {isActive ? (
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "0.35rem",
                        color: "#38BDF8",
                        fontWeight: 700,
                      }}
                    >
                      <span className="eq-bars" aria-hidden="true">
                        <span className="eq-bar" />
                        <span className="eq-bar" />
                        <span className="eq-bar" />
                      </span>
                      播放中
                    </span>
                  ) : (
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "0.2rem" }}>
                      <Play size={12} /> 播放
                    </span>
                  )}
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>
    </aside>
  );
}
