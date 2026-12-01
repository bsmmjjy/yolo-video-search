import type { LibrarySummary, VideoItem } from "../api/types";
import {
  IndexEnginePanel,
  type StreamProgressState,
} from "../components/IndexEnginePanel";
import { KpiRibbon } from "../components/KpiRibbon";
import { MediaGrid } from "../components/MediaGrid";
import { ScrollReveal } from "../components/ScrollReveal";
import { UploadDropzone } from "../components/UploadDropzone";

interface MediaLibraryViewProps {
  summary: LibrarySummary;
  videos: VideoItem[];
  runningVideoId?: string;
  uploadBusy: boolean;
  hz: number;
  misses: number;
  streamState: StreamProgressState;
  onUpload: (files: File[]) => Promise<void>;
  onLoadDemo: () => Promise<void>;
  onChangeHz: (hz: number) => void;
  onChangeMisses: (misses: number) => void;
  onStartIndex: () => void;
  onJumpSearchVideo: (videoId: string) => void;
  onOpenDetail: (videoId: string) => void;
}

/**
 * 素材资产中心 `/library`：一行竖线大号 KPI + 双栏细线控制台 + 全宽编目索引列表（悬停光标预览）。
 */
export function MediaLibraryView({
  summary,
  videos,
  runningVideoId,
  uploadBusy,
  hz,
  misses,
  streamState,
  onUpload,
  onLoadDemo,
  onChangeHz,
  onChangeMisses,
  onStartIndex,
  onJumpSearchVideo,
  onOpenDetail,
}: MediaLibraryViewProps) {
  return (
    <div className="page-wrap" style={{ paddingTop: "2.2rem", paddingBottom: "3.5rem" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "baseline",
          flexWrap: "wrap",
          gap: "1rem",
        }}
      >
        <div>
          <div className="chapter-index" style={{ marginBottom: "0.3rem" }}>
            MEDIA ARCHIVE
          </div>
          <h1 className="chapter-heading" style={{ fontSize: "clamp(1.8rem, 3.2vw, 2.5rem)" }}>
            素材资产库
          </h1>
        </div>
        <span className="mono" style={{ fontSize: "0.78rem", color: "var(--ink-muted)" }}>
          INDEXED {summary.indexed_videos} / {summary.total_videos}
        </span>
      </div>

      <ScrollReveal>
        <KpiRibbon summary={summary} />
      </ScrollReveal>

      <ScrollReveal delay={0.04}>
        <section className="library-console">
          <UploadDropzone
            busy={uploadBusy || streamState.running}
            onUpload={onUpload}
            onLoadDemo={onLoadDemo}
          />

          <IndexEnginePanel
            videos={videos}
            hz={hz}
            misses={misses}
            streamState={streamState}
            onChangeHz={onChangeHz}
            onChangeMisses={onChangeMisses}
            onStartIndex={onStartIndex}
          />
        </section>
      </ScrollReveal>

      <ScrollReveal delay={0.06}>
        <MediaGrid
          videos={videos}
          runningVideoId={runningVideoId}
          onJumpSearchVideo={onJumpSearchVideo}
          onOpenDetail={onOpenDetail}
        />
      </ScrollReveal>
    </div>
  );
}
