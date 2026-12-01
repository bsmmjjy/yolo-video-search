import type { ClipItem, LibrarySummary, VideoItem } from "../api/types";
import {
  IndexEnginePanel,
  type StreamProgressState,
} from "../components/IndexEnginePanel";
import { KpiRibbon } from "../components/KpiRibbon";
import { MediaGrid } from "../components/MediaGrid";
import { ScrollReveal } from "../components/ScrollReveal";
import { StackedFrameDeck } from "../components/StackedFrameDeck";
import { UploadDropzone } from "../components/UploadDropzone";

interface MediaLibraryViewProps {
  summary: LibrarySummary;
  videos: VideoItem[];
  featuredClips: ClipItem[];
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
  onSelectFeaturedClip: (clip: ClipItem) => void;
}

export function MediaLibraryView({
  summary,
  videos,
  featuredClips,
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
  onSelectFeaturedClip,
}: MediaLibraryViewProps) {
  return (
    <div>
      <ScrollReveal>
        <KpiRibbon summary={summary} />
      </ScrollReveal>

      <ScrollReveal delay={0.04}>
        <div className="library-top-grid">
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
        </div>
      </ScrollReveal>

      <ScrollReveal mask>
        <StackedFrameDeck
          clips={featuredClips}
          onSelectClip={onSelectFeaturedClip}
        />
      </ScrollReveal>

      <ScrollReveal>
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
