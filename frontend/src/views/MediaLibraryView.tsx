import type { LibrarySummary, VideoItem } from "../api/types";
import {
  IndexEnginePanel,
  type StreamProgressState,
} from "../components/IndexEnginePanel";
import { KpiRibbon } from "../components/KpiRibbon";
import { MediaGrid } from "../components/MediaGrid";
import { UploadDropzone } from "../components/UploadDropzone";

interface MediaLibraryViewProps {
  summary: LibrarySummary;
  videos: VideoItem[];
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
}

export function MediaLibraryView({
  summary,
  videos,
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

      <MediaGrid videos={videos} onJumpSearchVideo={onJumpSearchVideo} />
    </div>
  );
}
