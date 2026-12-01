import { ArrowLeft } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { fetchVideoTimeline } from "../api/client";
import type { ClipItem, TimelineResponse, VideoItem } from "../api/types";
import { ActionLink } from "../components/ActionLink";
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
 * `/video/:id` 单视频剖析二级页：全宽黑框监视器 + 轨道时间轴 + 底部直角横滑画格条。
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
    <div className="page-wrap-fluid" style={{ paddingBottom: "3.5rem" }}>
      <div className="detail-header-bar">
        <div style={{ display: "flex", alignItems: "center", gap: "1.25rem", flexWrap: "wrap" }}>
          <ActionLink variant="link" onClick={onBackLibrary}>
            <ArrowLeft size={14} />
            返回素材库
          </ActionLink>

          <span style={{ width: 1, height: 18, background: "var(--rule-hairline)" }} aria-hidden="true" />

          <div>
            <div style={{ display: "flex", alignItems: "baseline", gap: "0.7rem", flexWrap: "wrap" }}>
              <h1 className="serif" style={{ margin: 0, fontSize: "1.3rem", fontWeight: 700 }}>
                {timeline?.name ?? videoMeta?.name ?? videoId}
              </h1>
              <span className="mono" style={{ fontSize: "0.74rem", color: "var(--ink-dim)" }}>
                #{videoId.slice(0, 8)}
              </span>
              {videoMeta && (
                <span className="status-inline mono" style={{ fontSize: "0.74rem" }}>
                  <span className="status-dot" style={{ background: "var(--status-ok)" }} />
                  {videoMeta.status}
                </span>
              )}
            </div>
            <div className="mono" style={{ fontSize: "0.74rem", color: "var(--ink-muted)", marginTop: "0.2rem" }}>
              片长 {formatDuration(timeline?.duration ?? videoMeta?.duration ?? 0)} · 检出{" "}
              {clips.length} 段
            </div>
          </div>
        </div>

        <ActionLink
          variant="solid"
          arrow="up-right"
          onClick={() => onOpenInWorkbench(videoId, activeClip?.key)}
        >
          在工作台打开
        </ActionLink>
      </div>

      {loading ? (
        <div
          className="mono"
          style={{
            border: "1px solid var(--rule-hairline)",
            background: "var(--bg-surface)",
            padding: "2.6rem",
            textAlign: "center",
            color: "var(--ink-muted)",
            fontSize: "0.84rem",
          }}
        >
          正在载入视频时间轴数据…
        </div>
      ) : error ? (
        <div
          style={{
            border: "1px solid var(--accent-red)",
            background: "var(--bg-surface)",
            padding: "2rem",
            textAlign: "center",
            color: "var(--accent-red)",
          }}
        >
          加载失败：{error}
        </div>
      ) : activeClip ? (
        <>
          <ScrollReveal mask>
            <div style={{ border: "1px solid var(--rule-hairline)" }}>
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
            </div>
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
        <div
          style={{
            border: "1px solid var(--rule-hairline)",
            background: "var(--bg-surface)",
            padding: "2.4rem",
            textAlign: "center",
            color: "var(--ink-muted)",
          }}
        >
          该视频暂无已检出片段，请返回素材库确认已完成分析。
        </div>
      )}
    </div>
  );
}
