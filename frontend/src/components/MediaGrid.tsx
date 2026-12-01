import { useState } from "react";
import type { VideoItem } from "../api/types";
import { formatDuration } from "../utils/format";
import { ActionLink } from "./ActionLink";
import { CursorPreview, type CursorPreviewData } from "./CursorPreview";

interface MediaGridProps {
  videos: VideoItem[];
  runningVideoId?: string;
  onJumpSearchVideo: (videoId: string) => void;
  onOpenDetail: (videoId: string) => void;
}

function statusDotColor(status: string, isRunning: boolean): string {
  if (isRunning) return "var(--accent-orange)";
  switch (status) {
    case "已索引":
      return "var(--status-ok)";
    case "待更新":
      return "var(--accent-orange)";
    case "失败":
      return "var(--accent-red)";
    default:
      return "var(--ink-dim)";
  }
}

/**
 * 全宽电影杂志编目索引列表：零卡片网格，鼠标划过任意行跟随光标浮出封面预览图。
 */
export function MediaGrid({
  videos,
  runningVideoId,
  onJumpSearchVideo,
  onOpenDetail,
}: MediaGridProps) {
  const [preview, setPreview] = useState<CursorPreviewData | null>(null);
  const [cursorPos, setCursorPos] = useState({ x: 0, y: 0 });

  return (
    <section>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "baseline",
          marginBottom: "1rem",
        }}
      >
        <div>
          <div className="chapter-index" style={{ marginBottom: "0.25rem" }}>
            CATALOG
          </div>
          <h3 className="serif" style={{ margin: 0, fontSize: "1.45rem" }}>
            素材编目列表
          </h3>
        </div>
        <span className="mono" style={{ fontSize: "0.76rem", color: "var(--ink-muted)" }}>
          {String(videos.length).padStart(2, "0")} ITEMS
        </span>
      </div>

      {videos.length === 0 ? (
        <div
          style={{
            border: "1px solid var(--rule-hairline)",
            background: "var(--bg-surface)",
            padding: "2.4rem 1.5rem",
            textAlign: "center",
            color: "var(--ink-muted)",
            fontSize: "0.88rem",
          }}
        >
          暂无视频素材，请在上方拖入 MP4 文件或载入示例素材。
        </div>
      ) : (
        <div
          className="catalog-table"
          onMouseLeave={() => setPreview(null)}
        >
          <div className="catalog-head">
            <span>NO.</span>
            <span>素材名称</span>
            <span>状态</span>
            <span>时长</span>
            <span>检出统计</span>
            <span style={{ textAlign: "right" }}>操作</span>
          </div>

          {videos.map((v, idx) => {
            const isRunning = v.id === runningVideoId;
            return (
              <div
                key={v.id}
                className="catalog-row"
                onMouseEnter={(e) => {
                  setCursorPos({ x: e.clientX, y: e.clientY });
                  if (v.cover_url) {
                    setPreview({
                      src: v.cover_url,
                      title: v.name,
                      meta:
                        v.duration > 0
                          ? `${formatDuration(v.duration)} · ${v.total_clips} 段`
                          : v.status,
                    });
                  } else {
                    setPreview(null);
                  }
                }}
                onMouseMove={(e) => {
                  setCursorPos({ x: e.clientX, y: e.clientY });
                }}
                onMouseLeave={() => setPreview(null)}
              >
                <span className="mono" style={{ fontSize: "0.78rem", color: "var(--ink-dim)" }}>
                  {String(idx + 1).padStart(2, "0")}
                </span>

                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: "0.96rem",
                      fontWeight: 500,
                      color: "var(--ink-primary)",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {v.name}
                  </div>
                  <div className="mono" style={{ fontSize: "0.7rem", color: "var(--ink-dim)", marginTop: "0.18rem" }}>
                    #{v.id.slice(0, 8)}
                    {v.hz !== null ? ` · ${v.hz} Hz · 容忍 ${v.misses}` : ""}
                  </div>
                  {v.error && (
                    <div
                      style={{
                        marginTop: "0.3rem",
                        fontSize: "0.75rem",
                        color: "var(--accent-red)",
                      }}
                    >
                      {v.error}
                    </div>
                  )}
                </div>

                <div>
                  <span className="status-inline">
                    <span
                      className="status-dot"
                      style={{ background: statusDotColor(v.status, isRunning) }}
                    />
                    <span style={{ color: isRunning ? "var(--accent-orange)" : undefined }}>
                      {isRunning ? "分析中" : v.status}
                    </span>
                  </span>
                </div>

                <div className="mono" style={{ fontSize: "0.82rem", color: "var(--ink-secondary)" }}>
                  {v.duration > 0 ? formatDuration(v.duration) : "--"}
                </div>

                <div className="mono" style={{ fontSize: "0.78rem", color: "var(--ink-secondary)" }}>
                  行人 <strong style={{ color: "var(--ink-primary)" }}>{v.person_count}</strong>
                  <span style={{ color: "var(--ink-dim)", margin: "0 0.45rem" }}>/</span>
                  汽车 <strong style={{ color: "var(--ink-primary)" }}>{v.car_count}</strong>
                  <span style={{ color: "var(--ink-dim)", margin: "0 0.45rem" }}>·</span>
                  共 {v.total_clips} 段
                </div>

                <div
                  style={{
                    display: "flex",
                    justifyContent: "flex-end",
                    alignItems: "center",
                    gap: "1.1rem",
                  }}
                >
                  {v.total_clips > 0 ? (
                    <>
                      <ActionLink
                        variant="link"
                        arrow="right"
                        onClick={() => onOpenDetail(v.id)}
                      >
                        剖析
                      </ActionLink>
                      <ActionLink
                        variant="link"
                        arrow="up-right"
                        onClick={() => onJumpSearchVideo(v.id)}
                      >
                        检索
                      </ActionLink>
                    </>
                  ) : (
                    <span className="mono" style={{ fontSize: "0.74rem", color: "var(--ink-dim)" }}>
                      待索引
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <CursorPreview preview={preview} x={cursorPos.x} y={cursorPos.y} />
    </section>
  );
}
