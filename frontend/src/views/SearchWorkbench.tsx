import { useEffect, useMemo, useState } from "react";
import { fetchClips, fetchVideoTimeline } from "../api/client";
import type {
  ClipItem,
  ClipsQueryParams,
  ClipsResponse,
  LibrarySummary,
  TimelineResponse,
  VideoItem,
} from "../api/types";
import { ActionLink } from "../components/ActionLink";
import { ClipCardStream } from "../components/ClipCardStream";
import { FilterBar } from "../components/FilterBar";
import { VideoMonitor } from "../components/VideoMonitor";

interface SearchWorkbenchProps {
  summary: LibrarySummary;
  videos: VideoItem[];
  query: ClipsQueryParams;
  initialClipKey?: string;
  onConsumeInitialClipKey?: () => void;
  onChangeQuery: (next: Partial<ClipsQueryParams>) => void;
  onResetQuery: () => void;
  onGoLibrary: () => void;
  onQuickLoadDemo: () => Promise<void>;
}

/**
 * 剪辑检索工作台 `/workbench`：单行细线工具条 + 左栏行式片段列表 + 右栏黑框监视器。
 */
export function SearchWorkbench({
  summary,
  videos,
  query,
  initialClipKey,
  onConsumeInitialClipKey,
  onChangeQuery,
  onResetQuery,
  onGoLibrary,
  onQuickLoadDemo,
}: SearchWorkbenchProps) {
  const [clipsRes, setClipsRes] = useState<ClipsResponse>({
    valid: true,
    label: null,
    total: 0,
    short_count: 0,
    avg_score: 0,
    items: [],
  });
  const [loading, setLoading] = useState(false);
  const [activeKey, setActiveKey] = useState<string>(initialClipKey ?? "");
  const [timeline, setTimeline] = useState<TimelineResponse | null>(null);

  useEffect(() => {
    if (initialClipKey) {
      setActiveKey(initialClipKey);
      onConsumeInitialClipKey?.();
    }
  }, [initialClipKey, onConsumeInitialClipKey]);

  useEffect(() => {
    if (summary.indexed_videos === 0 && summary.total_clips === 0) return;
    let cancelled = false;
    setLoading(true);
    fetchClips(query)
      .then((res) => {
        if (cancelled) return;
        setClipsRes(res);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [query, summary.indexed_videos, summary.total_clips]);

  const activeIndex = useMemo(() => {
    if (!clipsRes.items.length) return -1;
    const found = clipsRes.items.findIndex((c) => c.key === activeKey);
    return found >= 0 ? found : 0;
  }, [clipsRes.items, activeKey]);

  const activeClip: ClipItem | null =
    activeIndex >= 0 ? clipsRes.items[activeIndex] : null;

  useEffect(() => {
    if (activeClip && activeClip.key !== activeKey) {
      setActiveKey(activeClip.key);
    }
  }, [activeClip, activeKey]);

  useEffect(() => {
    if (!activeClip) {
      setTimeline(null);
      return;
    }
    let cancelled = false;
    fetchVideoTimeline(activeClip.id).then((res) => {
      if (!cancelled) setTimeline(res);
    });
    return () => {
      cancelled = true;
    };
  }, [activeClip?.id]);

  if (summary.indexed_videos === 0 && summary.total_clips === 0) {
    return (
      <div className="page-wrap" style={{ paddingTop: "3.5rem", paddingBottom: "4rem" }}>
        <section
          style={{
            border: "1px solid var(--rule-hairline)",
            background: "var(--bg-surface)",
            padding: "2.6rem 2.2rem",
            maxWidth: 680,
            margin: "0 auto",
          }}
        >
          <div className="chapter-index" style={{ marginBottom: "0.65rem" }}>
            WORKBENCH / EMPTY
          </div>
          <h2 className="chapter-heading" style={{ fontSize: "1.65rem", marginBottom: "0.75rem" }}>
            {summary.total_videos === 0
              ? "尚未导入视频素材"
              : "素材已入库，尚未建立片段索引"}
          </h2>
          <p
            style={{
              margin: "0 0 1.6rem",
              color: "var(--ink-secondary)",
              fontSize: "0.92rem",
              lineHeight: 1.72,
            }}
          >
            {summary.total_videos === 0
              ? "前往素材库导入本地视频，或直接载入示例素材并建立索引，即可在此预览时间轴与导出片段。"
              : `当前有 ${summary.total_videos} 条素材等待分析，前往素材库完成索引后即可立即检索。`}
          </p>
          <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap", alignItems: "center" }}>
            {summary.total_videos === 0 && (
              <ActionLink variant="solid" arrow="right" onClick={() => void onQuickLoadDemo()}>
                载入示例素材
              </ActionLink>
            )}
            <ActionLink variant="link" arrow="up-right" onClick={onGoLibrary}>
              前往素材库
            </ActionLink>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div>
      <FilterBar
        summary={summary}
        videos={videos}
        query={query}
        activeLabel={clipsRes.label}
        isValidQuery={clipsRes.valid}
        totalMatched={clipsRes.total}
        shortCount={clipsRes.short_count}
        avgScore={clipsRes.avg_score}
        onChange={onChangeQuery}
        onReset={onResetQuery}
      />

      {!clipsRes.valid ? (
        <div className="page-wrap" style={{ paddingTop: "2.4rem", paddingBottom: "3rem" }}>
          <div
            style={{
              border: "1px solid var(--rule-hairline)",
              background: "var(--bg-surface)",
              padding: "1.8rem",
              textAlign: "center",
            }}
          >
            <p style={{ margin: "0 0 1rem", color: "var(--ink-secondary)", fontSize: "0.9rem" }}>
              暂未识别该目标关键词，可尝试输入「全部」「行人」「汽车」等常见类别。
            </p>
            <ActionLink variant="outline" onClick={onResetQuery}>
              恢复显示全部片段
            </ActionLink>
          </div>
        </div>
      ) : clipsRes.items.length === 0 && !loading ? (
        <div className="page-wrap" style={{ paddingTop: "2.4rem", paddingBottom: "3rem" }}>
          <div
            style={{
              border: "1px solid var(--rule-hairline)",
              background: "var(--bg-surface)",
              padding: "1.8rem",
              textAlign: "center",
            }}
          >
            <p style={{ margin: "0 0 1rem", color: "var(--ink-secondary)", fontSize: "0.9rem" }}>
              当前筛选条件下暂无命中片段，可调低阈值或重置筛选条件。
            </p>
            <ActionLink variant="solid" onClick={onResetQuery}>
              重置全部筛选
            </ActionLink>
          </div>
        </div>
      ) : activeClip ? (
        <div className="nle-workspace">
          <ClipCardStream
            clips={clipsRes.items}
            activeKey={activeClip.key}
            onSelect={(clip) => setActiveKey(clip.key)}
          />

          <VideoMonitor
            activeClip={activeClip}
            activeIndex={activeIndex}
            totalCount={clipsRes.items.length}
            timeline={timeline}
            onPrev={() => {
              if (activeIndex > 0) setActiveKey(clipsRes.items[activeIndex - 1].key);
            }}
            onNext={() => {
              if (activeIndex < clipsRes.items.length - 1) {
                setActiveKey(clipsRes.items[activeIndex + 1].key);
              }
            }}
            onSelectFromTimeline={(clip) => {
              const matched = clipsRes.items.find((x) => x.key === clip.key);
              if (matched) {
                setActiveKey(matched.key);
              } else {
                onChangeQuery({ q: "全部", minScore: 0.25, shot: "all" });
                setActiveKey(clip.key);
              }
            }}
          />
        </div>
      ) : null}
    </div>
  );
}
