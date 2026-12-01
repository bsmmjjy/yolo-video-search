import { ArrowLeft, Film, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { fetchVideoTimeline } from "../api/client";
import type { ClipItem, TimelineResponse, VideoItem } from "../api/types";
import { ScrollableFilmstrip } from "../components/HorizontalFilmstrip";
import { ScrollReveal } from "../components/ScrollReveal";
import { VideoMonitor } from "../components/VideoMonitor";
import { formatDuration } from "../utils/format";

interface VideoDetailViewProps {
  videoId: string;
  videos: VideoItem[];
  onBackLibrary: () => void;
  onOpenInWorkbench: (videoId: string, clipKey?: string) => void;
}

/**
 * `/video/:id` 单视频深度剖析二级页面：
 * 全宽大监视器 + 多轨交互时间轴 + 底部横向胶片分镜卷轴。
 */
export function VideoDetailView({
  videoId,
  videos,
  onBackLibrary,
  onOpenInWorkbench,
}: VideoDetailViewProps) {
  const [timeline, setTimeline] = useState<TimelineResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeKey, setActiveKey] = useState("");

  const videoMeta = useMemo(
    () => videos.find((v) => v.id === videoId) ?? null,
    [videos, videoId],
  );

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    fetchVideoTimeline(videoId)
      .then((res) => {
        if (cancelled) return;
        setTimeline(res);
        setActiveKey(res.clips[0]?.key ?? "");
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [videoId]);

  const clips = timeline?.clips ?? [];
  const activeIndex = useMemo(() => {
    if (!clips.length) return -1;
    const idx = clips.findIndex((c) => c.key === activeKey);
    return idx >= 0 ? idx : 0;
  }, [clips, activeKey]);

  const activeClip: ClipItem | null = activeIndex >= 0 ? clips[activeIndex] : null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
      <div className="glass-panel detail-top-bar">
        <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onBackLibrary}
          >
            <ArrowLeft size={15} />
            返回素材资产
          </button>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
              <Film size={16} color="#38BDF8" />
              <strong style={{ fontSize: "1.05rem" }}>
                {timeline?.name ?? videoMeta?.name ?? videoId}
              </strong>
              <span className="mono-tc" style={{ fontSize: "0.72rem" }}>
                #{videoId.slice(0, 8)}
              </span>
              {videoMeta && (
                <span className="badge badge-status-indexed">{videoMeta.status}</span>
              )}
            </div>
            <div style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginTop: "0.2rem" }}>
              总时长 {formatDuration(timeline?.duration ?? videoMeta?.duration ?? 0)} ·{" "}
              {clips.length} 段
            </div>
          </div>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          onClick={() => onOpenInWorkbench(videoId, activeClip?.key)}
        >
          <Search size={15} />
          在检索工作台打开
        </button>
      </div>

      {loading ? (
        <div className="glass-panel" style={{ padding: "2.4rem", textAlign: "center", color: "var(--text-muted)" }}>
          正在加载该视频的深度时间轴数据…
        </div>
      ) : error ? (
        <div className="glass-panel" style={{ padding: "2rem", textAlign: "center", color: "#FDA4AF" }}>
          加载失败：{error}
        </div>
      ) : activeClip ? (
        <>
          <ScrollReveal mask>
            <VideoMonitor
              activeClip={activeClip}
              activeIndex={activeIndex}
              totalCount={clips.length}
              timeline={timeline}
              onPrev={() => {
                if (activeIndex > 0) setActiveKey(clips[activeIndex - 1].key);
              }}
              onNext={() => {
                if (activeIndex < clips.length - 1) {
                  setActiveKey(clips[activeIndex + 1].key);
                }
              }}
              onSelectFromTimeline={(clip) => setActiveKey(clip.key)}
            />
          </ScrollReveal>

          <ScrollReveal>
            <ScrollableFilmstrip
              clips={clips}
              activeKey={activeClip.key}
              onSelectClip={(clip) => setActiveKey(clip.key)}
            />
          </ScrollReveal>
        </>
      ) : (
        <div className="glass-panel" style={{ padding: "2.2rem", textAlign: "center", color: "var(--text-muted)" }}>
          该视频暂无已检出片段，请先前往「素材资产」确认已完成索引。
        </div>
      )}
    </div>
  );
}
