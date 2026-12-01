import { motion } from "framer-motion";
import { FolderKanban, Sparkles } from "lucide-react";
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

  // 拉取筛选后的命中片段列表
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

  // 自动保持选中有效片段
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

  // 根据当前播放片段拉取整段视频的双轨时间轴数据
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

  // 空状态引导
  if (summary.indexed_videos === 0 && summary.total_clips === 0) {
    return (
      <motion.section
        className="glass-panel"
        style={{
          padding: "2.6rem 1.8rem",
          textAlign: "center",
          maxWidth: 680,
          margin: "1.6rem auto",
        }}
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <h2 style={{ margin: "0 0 0.55rem", fontSize: "1.3rem" }}>
          {summary.total_videos === 0
            ? "🎬 欢迎来到 ClipPulse 视频检索工作台"
            : "⚙️ 素材已入库，尚未建立物体索引"}
        </h2>
        <p
          style={{
            margin: "0 auto 1.35rem",
            color: "var(--text-muted)",
            fontSize: "0.9rem",
            lineHeight: 1.65,
          }}
        >
          {summary.total_videos === 0
            ? "当前素材库为空。你可以前往「素材库与索引」上传本地 MP4，或立即载入内置 6 段 KITTI 示例体验毫秒级检索与双轨时间轴。"
            : `当前已有 ${summary.total_videos} 条素材待分析，请先前往「素材库与索引」启动 YOLOv8n 索引引擎。`}
        </p>
        <div style={{ display: "flex", justifyContent: "center", gap: "0.75rem", flexWrap: "wrap" }}>
          {summary.total_videos === 0 && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void onQuickLoadDemo()}
            >
              <Sparkles size={16} />
              一键载入 KITTI 示例并去建索引
            </button>
          )}
          <button type="button" className="btn btn-secondary" onClick={onGoLibrary}>
            <FolderKanban size={16} />
            前往素材库与索引
          </button>
        </div>
      </motion.section>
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
        <div className="glass-panel" style={{ padding: "1.4rem", textAlign: "center" }}>
          <p style={{ margin: "0 0 0.85rem", color: "#FCD34D" }}>
            暂不支持该类别关键词，请输入 <strong>全部</strong>、<strong>行人</strong>（person）或{" "}
            <strong>汽车</strong>（car）。
          </p>
          <button type="button" className="btn btn-secondary" onClick={onResetQuery}>
            恢复显示全部片段
          </button>
        </div>
      ) : clipsRes.items.length === 0 && !loading ? (
        <div className="glass-panel" style={{ padding: "1.6rem", textAlign: "center" }}>
          <p style={{ margin: "0 0 0.9rem", color: "var(--text-muted)" }}>
            当前筛选条件下暂无命中片段，可尝试调低最低置信度或重置筛选。
          </p>
          <button type="button" className="btn btn-primary" onClick={onResetQuery}>
            重置全部筛选条件
          </button>
        </div>
      ) : activeClip ? (
        <div className="workbench-split">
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
                // 若时间轴上点击了不在当前筛选里的另一类别/片段，自动切回全部并定位该片段
                onChangeQuery({ q: "全部", minScore: 0.25, shot: "all" });
                setActiveKey(clip.key);
              }
            }}
          />

          <ClipCardStream
            clips={clipsRes.items}
            activeKey={activeClip.key}
            onSelect={(clip) => setActiveKey(clip.key)}
          />
        </div>
      ) : null}
    </div>
  );
}
