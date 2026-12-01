import { Play } from "lucide-react";
import type { ClipItem } from "../api/types";
import { formatDuration, formatTimecode } from "../utils/format";

interface ClipMarqueeProps {
  clips: ClipItem[];
  onSelectClip: (clip: ClipItem) => void;
  onGoLibrary: () => void;
}

function buildLoopRow(items: ClipItem[], offset: number): ClipItem[] {
  if (items.length === 0) return [];
  const rotated = [...items.slice(offset), ...items.slice(0, offset)];
  const filled: ClipItem[] = [];
  while (filled.length < 8) {
    filled.push(...rotated);
  }
  const base = filled.slice(0, Math.max(8, rotated.length));
  return [...base, ...base];
}

export function ClipMarquee({
  clips,
  onSelectClip,
  onGoLibrary,
}: ClipMarqueeProps) {
  if (clips.length === 0) {
    return (
      <section className="glass-panel marquee-empty-box">
        <div>
          <strong>暂无已分析片段</strong>
          <p style={{ margin: "0.2rem 0 0", fontSize: "0.84rem", color: "var(--text-muted)" }}>
            前往素材库导入视频并完成分析后，此处将展示片段预览。
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={onGoLibrary}>
          前往素材库
        </button>
      </section>
    );
  }

  const rowA = buildLoopRow(clips, 0);
  const rowB = buildLoopRow(clips, Math.floor(clips.length / 2));

  const renderTrack = (items: ClipItem[], direction: "left" | "right") => (
    <div className="marquee-viewport">
      <div className={`marquee-track marquee-${direction}`}>
        {items.map((clip, idx) => (
          <button
            key={`${direction}-${clip.key}-${idx}`}
            type="button"
            className="glass-panel marquee-card"
            onClick={() => onSelectClip(clip)}
          >
            <div className="marquee-thumb-wrap">
              <img
                src={clip.thumb_url}
                alt={`${clip.name} ${clip.label_zh}`}
                loading="lazy"
              />
              <span
                className={`thumb-overlay-tl ${
                  clip.label === "person" ? "person" : "car"
                }`}
              >
                {clip.label_zh}
              </span>
              <span className="thumb-overlay-tr">{clip.score.toFixed(2)}</span>
            </div>
            <div className="marquee-card-meta">
              <div className="marquee-card-title">
                <span>{clip.name}</span>
              </div>
              <div className="marquee-card-sub">
                <span className="mono-tc" style={{ fontSize: "0.68rem" }}>
                  {formatTimecode(clip.start)}–{formatTimecode(clip.end)}
                </span>
                <span>
                  <Play size={11} style={{ verticalAlign: "middle" }} />{" "}
                  {formatDuration(clip.duration)}
                </span>
              </div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <section className="marquee-section">
      <div className="section-head-row">
        <h2 className="section-title">精选片段</h2>
      </div>

      <div className="marquee-stack">
        {renderTrack(rowA, "left")}
        {renderTrack(rowB, "right")}
      </div>
    </section>
  );
}
