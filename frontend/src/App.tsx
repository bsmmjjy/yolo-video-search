import { useCallback, useEffect, useState } from "react";
import {
  fetchClips,
  fetchSummary,
  fetchVideos,
  loadDemoVideos,
  streamIndex,
  uploadVideos,
} from "./api/client";
import type { ClipItem, ClipsQueryParams, LibrarySummary, VideoItem } from "./api/types";
import { AmbientBackground } from "./components/AmbientBackground";
import type { StreamProgressState } from "./components/IndexEnginePanel";
import { IntroCurtain } from "./components/IntroCurtain";
import { PageTransitionMask } from "./components/PageTransitionMask";
import { StudioHeader } from "./components/StudioHeader";
import { ToastCenter } from "./components/ToastCenter";
import { useToast } from "./hooks/useToast";
import { RouterProvider, useRouter } from "./router/RouterContext";
import { HomeShowcaseView } from "./views/HomeShowcaseView";
import { MediaLibraryView } from "./views/MediaLibraryView";
import { SearchWorkbench } from "./views/SearchWorkbench";
import { VideoDetailView } from "./views/VideoDetailView";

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

function AppShell() {
  const { path, routeName, videoId, navigate } = useRouter();
  const [summary, setSummary] = useState<LibrarySummary>(EMPTY_SUMMARY);
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [featuredClips, setFeaturedClips] = useState<ClipItem[]>([]);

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
    setFeaturedClips(topClipsRes.items.slice(0, 12));
    return { sumRes, vidRes };
  }, []);

  useEffect(() => {
    void refreshData().catch((err: unknown) => {
      pushToast({
        kind: "error",
        title: "无法连接本地服务",
        detail: err instanceof Error ? err.message : String(err),
      });
    });
  }, [refreshData, pushToast]);

  const handleUpload = async (files: File[]) => {
    setUploadBusy(true);
    try {
      const res = await uploadVideos(files);
      await refreshData();
      pushToast({
        kind: "success",
        title: `已导入 ${res.imported} 条视频`,
        detail: "点击「建立 / 更新索引」开始分析。",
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
      if (redirectLibrary) navigate("/library");
      pushToast({
        kind: "success",
        title: `已载入 ${res.imported} 段示例素材`,
        detail: "点击「建立 / 更新索引」即可开始分析。",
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
      currentName: "准备中…",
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
            onAction: () => navigate("/workbench"),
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

  const openClipInWorkbench = (clip: ClipItem) => {
    setQuery(DEFAULT_QUERY);
    setJumpClipKey(clip.key);
    navigate("/workbench");
  };

  return (
    <>
      <IntroCurtain />
      <AmbientBackground scanning={streamState.running} />
      <ToastCenter toasts={toasts} onDismiss={dismissToast} />

      <div className="app-shell">
        <StudioHeader
          summary={summary}
          videos={videos}
          onQuickSearch={(next) => {
            setJumpClipKey("");
            setQuery({ ...DEFAULT_QUERY, ...next });
          }}
        />

        <main className="app-container" style={{ paddingTop: "0.35rem" }}>
          <PageTransitionMask routeKey={path}>
            {routeName === "home" && (
              <HomeShowcaseView
                summary={summary}
                featuredClips={featuredClips}
                onEnterWorkbench={() => navigate("/workbench")}
                onEnterLibrary={() => navigate("/library")}
                onSelectClip={openClipInWorkbench}
              />
            )}

            {routeName === "workbench" && (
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
                onGoLibrary={() => navigate("/library")}
                onQuickLoadDemo={() => handleLoadDemo(true)}
              />
            )}

            {routeName === "library" && (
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
                onJumpSearchVideo={(vid) => {
                  setJumpClipKey("");
                  setQuery({ ...DEFAULT_QUERY, videoId: vid });
                  navigate("/workbench");
                }}
                onOpenDetail={(vid) => navigate(`/video/${encodeURIComponent(vid)}`)}
                onSelectFeaturedClip={openClipInWorkbench}
              />
            )}

            {routeName === "video" && videoId && (
              <VideoDetailView
                videoId={videoId}
                videos={videos}
                onBackLibrary={() => navigate("/library")}
                onOpenInWorkbench={(vid, cKey) => {
                  setQuery({ ...DEFAULT_QUERY, videoId: vid });
                  setJumpClipKey(cKey ?? "");
                  navigate("/workbench");
                }}
              />
            )}
          </PageTransitionMask>
        </main>
      </div>
    </>
  );
}

export function App() {
  return (
    <RouterProvider>
      <AppShell />
    </RouterProvider>
  );
}
