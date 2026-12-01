import { motion } from "framer-motion";
import { Clapperboard, Film, Search } from "lucide-react";
import type { VideoItem } from "../api/types";
import { formatDuration } from "../utils/format";

interface MediaGridProps {
  videos: VideoItem[];
  runningVideoId?: string;
  onJumpSearchVideo: (videoId: string) => void;
  onOpenDetail: (videoId: string) => void;
}

function statusBadgeClass(status: string): string {
  switch (status) {
    case "已索引":
      return "badge-status-indexed";
    case "待更新":
      return "badge-status-update";
    case "失败":
      return "badge-status-failed";
    default:
      return "badge-status-pending";
  }
}

export function MediaGrid({
  videos,
  runningVideoId,
  onJumpSearchVideo,
  onOpenDetail,
}: MediaGridProps) {
  return (
    <section>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "0.75rem",
        }}
      >
        <h3 style={{ margin: 0, fontSize: "1.02rem" }}>
          🎞️ 媒体素材库（{videos.length}）
        </h3>
      </div>

      {videos.length === 0 ? (
        <div
          className="glass-panel"
          style={{
            padding: "2rem",
            textAlign: "center",
            color: "var(--text-muted)",
            fontSize: "0.88rem",
          }}
        >
          暂无视频素材。请在上方拖入 MP4 视频或一键载入 KITTI 示例。
        </div>
      ) : (
        <div className="media-grid">
          {videos.map((v, idx) => (
            <motion.article
              key={v.id}
              className="glass-panel media-card"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: Math.min(idx * 0.04, 0.35) }}
              whileHover={{ y: -3 }}
            >
              <div className="media-cover-wrap">
                {v.cover_url ? (
                  <img
                    src={v.cover_url}
                    alt={`${v.name} 封面`}
                    className="media-cover-img"
                    loading="lazy"
                  />
                ) : (
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      gap: "0.35rem",
                      color: "var(--text-dim)",
                      fontSize: "0.78rem",
                    }}
                  >
                    <Film size={24} />
                    <span>{v.name}</span>
                  </div>
                )}
                <span
                  className={`thumb-overlay-tl ${
                    v.id === runningVideoId
                      ? "person"
                      : v.status === "已索引"
                        ? "car"
                        : ""
                  }`}
                >
                  {v.id === runningVideoId ? "⚡ 正在扫描" : v.status}
                </span>
                <span className="thumb-overlay-tr">
                  {v.duration > 0 ? formatDuration(v.duration) : "--"}
                </span>
                {v.id === runningVideoId && <div className="video-scanline loop" />}
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "0.5rem",
                }}
              >
                <strong
                  style={{
                    fontSize: "0.92rem",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {v.name}
                </strong>
                <span className={`badge ${statusBadgeClass(v.status)}`}>
                  {v.status}
                </span>
              </div>

              <div
                style={{
                  fontSize: "0.76rem",
                  color: "var(--text-muted)",
                  display: "flex",
                  alignItems: "center",
                  gap: "0.4rem",
                  flexWrap: "wrap",
                }}
              >
                <span className="mono-tc" style={{ fontSize: "0.72rem" }}>
                  #{v.id.slice(0, 8)}
                </span>
                <span>·</span>
                <span>
                  时长 {v.duration > 0 ? formatDuration(v.duration) : "--"}
                </span>
                <span>·</span>
                <span>
                  {v.hz !== null ? `${v.hz} Hz · 漏检 ${v.misses}` : "未配置采样"}
                </span>
              </div>

              <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap" }}>
                <span className="badge badge-person">行人 {v.person_count} 段</span>
                <span className="badge badge-car">汽车 {v.car_count} 段</span>
              </div>

              {v.error && (
                <div
                  style={{
                    padding: "0.45rem 0.6rem",
                    borderRadius: 8,
                    background: "rgba(251, 113, 133, 0.14)",
                    border: "1px solid rgba(251, 113, 133, 0.4)",
                    color: "#FDA4AF",
                    fontSize: "0.76rem",
                  }}
                >
                  {v.error}
                </div>
              )}

              {v.total_clips > 0 && (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: "0.45rem",
                    marginTop: "auto",
                  }}
                >
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ padding: "0.45rem 0.6rem", fontSize: "0.8rem" }}
                    onClick={() => onOpenDetail(v.id)}
                  >
                    <Clapperboard size={14} />
                    深度剖析
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ padding: "0.45rem 0.6rem", fontSize: "0.8rem" }}
                    onClick={() => onJumpSearchVideo(v.id)}
                  >
                    <Search size={14} />
                    检索片段
                  </button>
                </div>
              )}
            </motion.article>
          ))}
        </div>
      )}
    </section>
  );
}
