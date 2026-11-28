/** 前后端接口公共 TypeScript 类型定义 */

export type WorkspaceTab = "search" | "library";
export type ShotFilter = "all" | "short" | "normal";
export type SortMode = "time" | "score_desc" | "duration_desc" | "duration_asc";

export interface LibrarySummary {
  total_videos: number;
  indexed_videos: number;
  pending_videos: number;
  needs_update_videos: number;
  failed_videos: number;
  total_duration: number;
  total_clips: number;
  person_clips: number;
  car_clips: number;
}

export interface VideoItem {
  id: string;
  name: string;
  status: string;
  duration: number;
  hz: number | null;
  misses: number | null;
  error: string;
  person_count: number;
  car_count: number;
  total_clips: number;
  cover_url: string | null;
}

export interface ClipItem {
  key: string;
  id: string;
  name: string;
  label: "person" | "car" | string;
  label_zh: string;
  start: number;
  end: number;
  duration: number;
  peak: number;
  score: number;
  is_short: boolean;
  video_duration?: number;
  thumb_url: string;
  excerpt_url: string;
  download_url: string;
  original_url: string;
}

export interface ClipsResponse {
  valid: boolean;
  label: string | null;
  total: number;
  short_count: number;
  avg_score: number;
  items: ClipItem[];
}

export interface ClipsQueryParams {
  q: string;
  videoId: string;
  minScore: number;
  shot: ShotFilter;
  sort: SortMode;
}

export interface TimelineResponse {
  video_id: string;
  name: string;
  duration: number;
  clips: ClipItem[];
}

export interface IndexStartEvent {
  type: "start";
  total: number;
  hz: number;
  misses: number;
  items: Array<{ id: string; name: string }>;
}

export interface IndexProgressEvent {
  type: "progress";
  index: number;
  total: number;
  id: string;
  name: string;
}

export interface IndexItemDoneEvent {
  type: "item_done";
  index: number;
  total: number;
  id: string;
  name: string;
  ok: boolean;
  error: string;
}

export interface IndexCompleteEvent {
  type: "complete";
  ok_count: number;
  error_count: number;
  elapsed: number;
  summary: LibrarySummary;
}

export type IndexStreamEvent =
  | IndexStartEvent
  | IndexProgressEvent
  | IndexItemDoneEvent
  | IndexCompleteEvent;

export interface ToastMessage {
  id: string;
  kind: "success" | "info" | "error";
  title: string;
  detail?: string;
  actionLabel?: string;
  onAction?: () => void;
}
