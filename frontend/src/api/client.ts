import type {
  ClipsQueryParams,
  ClipsResponse,
  IndexStreamEvent,
  LibrarySummary,
  TimelineResponse,
  VideoItem,
} from "./types";

async function parseJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let msg = `请求失败 (${res.status})`;
    try {
      const body = (await res.json()) as { error?: string };
      if (body?.error) msg = body.error;
    } catch {
      // 忽略非 JSON 错误体
    }
    throw new Error(msg);
  }
  return (await res.json()) as T;
}

export async function fetchSearchTerms(signal: AbortSignal): Promise<string[]> {
  const { labels, combinations } = await parseJson<{
    labels: Record<string, string>;
    combinations: Record<string, string[]>;
  }>(await fetch("/api/labels", { signal }));
  return [
    ...Object.values(labels),
    ...Object.values(combinations).map((keys) => keys.map((key) => labels[key]).join("和") + "同时出现"),
  ];
}

export async function fetchSummary(): Promise<LibrarySummary> {
  return parseJson<LibrarySummary>(await fetch("/api/summary"));
}

export async function fetchVideos(): Promise<VideoItem[]> {
  const data = await parseJson<{ videos: VideoItem[] }>(await fetch("/api/videos"));
  return data.videos;
}

export async function uploadVideos(
  files: File[],
): Promise<{ imported: number; summary: LibrarySummary }> {
  const form = new FormData();
  for (const file of files) {
    form.append("files", file);
  }
  const res = await fetch("/api/videos/upload", {
    method: "POST",
    body: form,
  });
  return parseJson(res);
}

export async function loadDemoVideos(): Promise<{ imported: number; summary: LibrarySummary }> {
  const res = await fetch("/api/videos/demo", { method: "POST" });
  return parseJson(res);
}

export async function fetchClips(params: ClipsQueryParams): Promise<ClipsResponse> {
  const search = new URLSearchParams({
    q: params.q,
    video_id: params.videoId,
    min_score: params.minScore.toFixed(2),
    shot: params.shot,
    sort: params.sort,
  });
  return parseJson<ClipsResponse>(await fetch(`/api/clips?${search.toString()}`));
}

export async function fetchVideoTimeline(videoId: string): Promise<TimelineResponse> {
  return parseJson<TimelineResponse>(
    await fetch(`/api/videos/${encodeURIComponent(videoId)}/clips`),
  );
}

/**
 * 消费 POST /api/index/stream 返回的 SSE 事件流。
 */
export async function streamIndex(
  hz: number,
  misses: number,
  onEvent: (ev: IndexStreamEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const res = await fetch("/api/index/stream", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ hz, misses }),
    signal,
  });

  if (!res.ok || !res.body) {
    await parseJson(res);
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const chunks = buffer.split("\n\n");
    buffer = chunks.pop() ?? "";

    for (const chunk of chunks) {
      if (!chunk.trim()) continue;
      let eventType = "message";
      const dataLines: string[] = [];
      for (const line of chunk.split("\n")) {
        if (line.startsWith("event:")) {
          eventType = line.slice(6).trim();
        } else if (line.startsWith("data:")) {
          dataLines.push(line.slice(5).trim());
        }
      }
      if (!dataLines.length) continue;
      const parsed = JSON.parse(dataLines.join("\n")) as Record<string, unknown>;
      onEvent({ type: eventType, ...parsed } as IndexStreamEvent);
    }
  }
}
