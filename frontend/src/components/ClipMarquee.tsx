import type { ClipItem } from "../api/types";
import { formatDuration, formatTimecode } from "../utils/format";
import { ActionLink } from "./ActionLink";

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

/**
 * 无框紧贴连续 16:9 胶片画格带：双排反向匀速流动，悬停暂停，点击直达工作台播放。
 */
export function ClipMarquee({
  clips,
  onSelectClip,
  onGoLibrary,
}: ClipMarqueeProps) {
  if (clips.length === 0) {
    return (
      <section className="strip-band-section">
        <div className="page-wrap" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem", flexWrap: "wrap" }}>
          <div>
            <div className="chapter-index">01 / FILM STRIP</div>
            <p style={{ margin: "0.45rem 0 0", color: "var(--ink-secondary)", fontSize: "0.92rem" }}>
              素材库尚未建立片段索引，前往导入视频后此处将呈现真实画面。
            </p>
          </div>
          <ActionLink variant="solid" arrow="right" onClick={onGoLibrary}>
            前往素材库
          </ActionLink>
        </div>
      </section>
    );
  }

  const rowA = buildLoopRow(clips, 0);
  const rowB = buildLoopRow(clips, Math.floor(clips.length / 2));

  const renderTrack = (items: ClipItem[], direction: "left" | "right") => (
    <div className="strip-viewport">
      <div className={`strip-track ${direction}`}>
        {items.map((clip, idx) => (
          <button
            key={`${direction}-${clip.key}-${idx}`}
            type="button"
            className="strip-cell"
            onClick={() => onSelectClip(clip)}
          >
            <img
              src={clip.thumb_url}
              alt={`${clip.name} ${clip.label_zh}`}
              loading="lazy"
            />
            <div className="strip-cell-caption">
              <span
                style={{
                  color: "var(--ink-primary)",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                <span
                  style={{
                    color: "var(--accent-orange)",
                    marginRight: "0.45rem",
                    fontWeight: 600,
                  }}
                >
                  {clip.label_zh}
                </span>
                {clip.name}
              </span>
              <span className="mono" style={{ color: "var(--ink-secondary)", fontSize: "0.68rem", flexShrink: 0 }}>
                {formatTimecode(clip.start)} · {formatDuration(clip.duration)}
              </span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <section className="strip-band-section">
      <div className="strip-band-header">
        <div>
          <div className="chapter-index">01 / SELECTED REELS</div>
          <h2 className="chapter-heading" style={{ marginTop: "0.35rem" }}>
            精选画面片段
          </h2>
        </div>
        <span className="mono" style={{ fontSize: "0.76rem", color: "var(--ink-muted)" }}>
          {String(clips.length).padStart(2, "0")} FRAMES INDEXED
        </span>
      </div>

      {renderTrack(rowA, "left")}
      {renderTrack(rowB, "right")}
    </section>
  );
}
