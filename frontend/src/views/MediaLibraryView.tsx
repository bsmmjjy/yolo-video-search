import type { ClipItem, LibrarySummary, VideoItem } from "../api/types";
import {
  IndexEnginePanel,
  type StreamProgressState,
} from "../components/IndexEnginePanel";
import { KpiRibbon } from "../components/KpiRibbon";
import { MediaGrid } from "../components/MediaGrid";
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
  onSelectFeaturedClip,
}: MediaLibraryViewProps) {
  return (
    <div>
      <KpiRibbon summary={summary} />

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

      <StackedFrameDeck
        clips={featuredClips}
        onSelectClip={onSelectFeaturedClip}
      />

      <MediaGrid
        videos={videos}
        runningVideoId={runningVideoId}
        onJumpSearchVideo={onJumpSearchVideo}
      />
    </div>
  );
}
