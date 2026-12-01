import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useState } from "react";
import {
  fetchClips,
  fetchSummary,
  fetchVideos,
  loadDemoVideos,
  streamIndex,
  uploadVideos,
} from "./api/client";
import type {
  ClipItem,
  ClipsQueryParams,
  LibrarySummary,
  VideoItem,
  WorkspaceTab,
} from "./api/types";
import { AmbientBackground } from "./components/AmbientBackground";
import type { StreamProgressState } from "./components/IndexEnginePanel";
import { StudioHeader } from "./components/StudioHeader";
import { ToastCenter } from "./components/ToastCenter";
import { useToast } from "./hooks/useToast";
import { MediaLibraryView } from "./views/MediaLibraryView";
import { SearchWorkbench } from "./views/SearchWorkbench";

const EMPTY_SUMMARY: LibrarySummary = {
  total_videos: 0,
  indexed_videos: 0,
  pending_videos: 0,
  needs_update_videos: 0,
  failed_videos: 0,
  total_duration: 0,
  total_clips: 0,
  person_clips: 0,
  car_clips: 0,
};

const DEFAULT_QUERY: ClipsQueryParams = {
  q: "全部",
  videoId: "ALL",
  minScore: 0.25,
  shot: "all",
  sort: "time",
};

export function App() {
  const [summary, setSummary] = useState<LibrarySummary>(EMPTY_SUMMARY);
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [featuredClips, setFeaturedClips] = useState<ClipItem[]>([]);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("library");
  const [initializedTab, setInitializedTab] = useState(false);

  const [query, setQuery] = useState<ClipsQueryParams>(DEFAULT_QUERY);
  const [jumpClipKey, setJumpClipKey] = useState<string>("");
  const [uploadBusy, setUploadBusy] = useState(false);
  const [hz, setHz] = useState(2);
  const [misses, setMisses] = useState(1);
  const [streamState, setStreamState] = useState<StreamProgressState>({
    running: false,
    total: 0,
    done: 0,
    currentName: "",
    items: [],
  });

  const { toasts, pushToast, dismissToast } = useToast();

  const refreshData = useCallback(async () => {
    const [sumRes, vidRes, topClipsRes] = await Promise.all([
      fetchSummary(),
      fetchVideos(),
      fetchClips({
        q: "全部",
        videoId: "ALL",
        minScore: 0.25,
        shot: "all",
        sort: "score_desc",
      }),
    ]);
    setSummary(sumRes);
    setVideos(vidRes);
    setFeaturedClips(topClipsRes.items.slice(0, 5));
    return { sumRes, vidRes };
  }, []);

  useEffect(() => {
    void refreshData()
      .then(({ sumRes }) => {
        if (!initializedTab) {
          setActiveTab(sumRes.indexed_videos > 0 ? "search" : "library");
          setInitializedTab(true);
        }
      })
      .catch((err: unknown) => {
        pushToast({
          kind: "error",
          title: "无法连接本地服务",
          detail: err instanceof Error ? err.message : String(err),
        });
      });
  }, [refreshData, initializedTab, pushToast]);

  const handleUpload = async (files: File[]) => {
    setUploadBusy(true);
    try {
      const res = await uploadVideos(files);
      await refreshData();
      pushToast({
        kind: "success",
        title: `成功导入 ${res.imported} 条本地视频`,
        detail: "相同视频内容已自动去重，可在右侧启动索引分析。",
      });
    } catch (err: unknown) {
      pushToast({
        kind: "error",
        title: "导入失败",
        detail: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setUploadBusy(false);
    }
  };

  const handleLoadDemo = async (redirectLibrary = false) => {
    setUploadBusy(true);
    try {
      const res = await loadDemoVideos();
      await refreshData();
      if (redirectLibrary) setActiveTab("library");
      pushToast({
        kind: "success",
        title: `已载入 ${res.imported} 段 KITTI 示例素材`,
        detail: "点击右侧「建立 / 更新索引」即可开始 YOLOv8n 智能分析。",
      });
    } catch (err: unknown) {
      pushToast({
        kind: "error",
        title: "载入示例失败",
        detail: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setUploadBusy(false);
    }
  };

  const handleStartIndex = () => {
    setStreamState({
      running: true,
      total: 0,
      done: 0,
      currentName: "正在初始化模型…",
      items: [],
    });

    void streamIndex(hz, misses, (ev) => {
      if (ev.type === "start") {
        setStreamState({
          running: true,
          total: ev.total,
          done: 0,
          currentName: ev.items[0]?.name ?? "",
          items: ev.items.map((it) => ({
            id: it.id,
            name: it.name,
            status: "queued",
          })),
        });
      } else if (ev.type === "progress") {
        setStreamState((prev) => ({
          ...prev,
          currentName: ev.name,
          items: prev.items.map((it) =>
            it.id === ev.id ? { ...it, status: "running" } : it,
          ),
        }));
      } else if (ev.type === "item_done") {
        setStreamState((prev) => ({
          ...prev,
          done: prev.done + 1,
          items: prev.items.map((it) =>
            it.id === ev.id
              ? {
                  ...it,
                  status: ev.ok ? "done" : "error",
                  error: ev.error,
                }
              : it,
          ),
        }));
      } else if (ev.type === "complete") {
        setStreamState((prev) => ({ ...prev, running: false }));
        void refreshData();
        if (ev.error_count > 0) {
          pushToast({
            kind: "error",
            title: `索引完成：成功 ${ev.ok_count} 条，失败 ${ev.error_count} 条`,
            detail: `耗时 ${ev.elapsed.toFixed(1)}s，可在下方素材卡片查看失败详情。`,
          });
        } else {
          pushToast({
            kind: "success",
            title: `已完成 ${ev.ok_count} 条素材索引（耗时 ${ev.elapsed.toFixed(1)}s）`,
            detail: `共检出 ${ev.summary.total_clips} 个命中片段，可立即前往检索工作台。`,
            actionLabel: "立即前往检索",
            onAction: () => setActiveTab("search"),
          });
        }
      }
    }).catch((err: unknown) => {
      setStreamState((prev) => ({ ...prev, running: false }));
      pushToast({
        kind: "error",
        title: "索引过程异常中断",
        detail: err instanceof Error ? err.message : String(err),
      });
    });
  };

  const runningVideoId = streamState.running
    ? streamState.items.find((it) => it.status === "running")?.id
    : undefined;

  return (
    <>
      <AmbientBackground scanning={streamState.running} />
      <ToastCenter toasts={toasts} onDismiss={dismissToast} />

      <div className="app-shell">
        <div className="app-container">
          <StudioHeader
            summary={summary}
            activeTab={activeTab}
            onTabChange={setActiveTab}
          />

          <AnimatePresence mode="wait">
            {activeTab === "search" ? (
              <motion.div
                key="view-search"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2 }}
              >
                <SearchWorkbench
                  summary={summary}
                  videos={videos}
                  query={query}
                  initialClipKey={jumpClipKey}
                  onConsumeInitialClipKey={() => setJumpClipKey("")}
                  onChangeQuery={(next) =>
                    setQuery((prev) => ({ ...prev, ...next }))
                  }
                  onResetQuery={() => setQuery(DEFAULT_QUERY)}
                  onGoLibrary={() => setActiveTab("library")}
                  onQuickLoadDemo={() => handleLoadDemo(true)}
                />
              </motion.div>
            ) : (
              <motion.div
                key="view-library"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2 }}
              >
                <MediaLibraryView
                  summary={summary}
                  videos={videos}
                  featuredClips={featuredClips}
                  runningVideoId={runningVideoId}
                  uploadBusy={uploadBusy}
                  hz={hz}
                  misses={misses}
                  streamState={streamState}
                  onUpload={handleUpload}
                  onLoadDemo={() => handleLoadDemo(false)}
                  onChangeHz={setHz}
                  onChangeMisses={setMisses}
                  onStartIndex={handleStartIndex}
                  onJumpSearchVideo={(videoId) => {
                    setJumpClipKey("");
                    setQuery({ ...DEFAULT_QUERY, videoId });
                    setActiveTab("search");
                  }}
                  onSelectFeaturedClip={(clip) => {
                    setQuery(DEFAULT_QUERY);
                    setJumpClipKey(clip.key);
                    setActiveTab("search");
                  }}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </>
  );
}
