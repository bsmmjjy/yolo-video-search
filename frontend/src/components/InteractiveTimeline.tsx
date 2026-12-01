import { AnimatePresence, motion } from "framer-motion";
import { useMemo, useState } from "react";
import type { ClipItem } from "../api/types";
import { clamp, formatDuration, formatTimecode } from "../utils/format";

interface InteractiveTimelineProps {
  duration: number;
  clips: ClipItem[];
  activeClip: ClipItem;
  currentTimeSec: number;
  onSelectClip: (clip: ClipItem) => void;
}

const TRACK_COLORS: Record<string, { bar: string; text: string; defaultTitle: string }> = {
  person: { bar: "#D9A05B", text: "#D9A05B", defaultTitle: "行人" },
  car: { bar: "#7D9BB2", text: "#9DB7CB", defaultTitle: "汽车" },
  "person+car": { bar: "#E5322D", text: "#E86E6A", defaultTitle: "同框" },
};

const EXTRA_PALETTE = [
  { bar: "#A68B6B", text: "#C2AA8D" },
  { bar: "#7C9A7F", text: "#9DB8A0" },
  { bar: "#B07C72", text: "#C99A91" },
  { bar: "#8C82A6", text: "#ADA4C4" },
];

/**
 * 剪辑台风格多轨交互时间轴（低饱和电影轨色、钨丝橙播放指针、悬停预览帧）。
 */
export function InteractiveTimeline({
  duration,
  clips,
  activeClip,
  currentTimeSec,
  onSelectClip,
}: InteractiveTimelineProps) {
  const [hovered, setHovered] = useState<{
    clip: ClipItem;
    centerPct: number;
  } | null>(null);

  const safeDuration = useMemo(() => {
    const maxEnd = clips.reduce((acc, c) => Math.max(acc, c.end), 0);
    return Math.max(duration || 0, maxEnd, activeClip.end, 0.1);
  }, [duration, clips, activeClip]);

  const ticks = useMemo(() => {
    return [0, 0.25, 0.5, 0.75, 1].map((ratio, idx) => ({
      ratio,
      pct: ratio * 100,
      label: formatTimecode(safeDuration * ratio),
      cls: idx === 0 ? "first" : idx === 4 ? "last" : "",
    }));
  }, [safeDuration]);

  const tracks = useMemo(() => {
    const baseKeys = ["person", "car"];
    const extraKeys: string[] = [];
    for (const c of clips) {
      if (!baseKeys.includes(c.label) && !extraKeys.includes(c.label)) {
        extraKeys.push(c.label);
      }
    }
    const allKeys = [...baseKeys, ...extraKeys];
    return allKeys.map((key, idx) => {
      const preset = TRACK_COLORS[key];
      if (preset) {
        const matched = clips.find((c) => c.label === key);
        return {
          key,
          title: key === "person+car" ? "同框" : matched?.label_zh ?? preset.defaultTitle,
          color: preset.bar,
          textColor: preset.text,
        };
      }
      const matched = clips.find((c) => c.label === key);
      const pal = EXTRA_PALETTE[idx % EXTRA_PALETTE.length];
      return {
        key,
        title: matched?.label_zh ?? key,
        color: pal.bar,
        textColor: pal.text,
      };
    });
  }, [clips]);

  const playheadPct = clamp((currentTimeSec / safeDuration) * 100, 0, 100);

  const waveBars = useMemo(() => {
    const count = 56;
    const slotDuration = safeDuration / count;
    return Array.from({ length: count }, (_, idx) => {
      const slotStart = idx * slotDuration;
      const slotEnd = slotStart + slotDuration;
      let maxScore = 0;
      let hitCount = 0;
      for (const clip of clips) {
        if (clip.end > slotStart && clip.start < slotEnd) {
          hitCount += 1;
          maxScore = Math.max(maxScore, clip.score);
        }
      }
      const active = hitCount > 0;
      const heightPct = active
        ? clamp(Math.round(30 + maxScore * 48 + (hitCount - 1) * 15), 28, 100)
        : 16;
      return { idx, active, heightPct };
    });
  }, [clips, safeDuration]);

  return (
    <div className="nle-timeline">
      <div className="nle-timeline-head">
        <span>TIMELINE · TC {formatTimecode(currentTimeSec)}</span>
        <span>DURATION {formatTimecode(safeDuration)}</span>
      </div>

      <div className="nle-ruler">
        {ticks.map((t) => (
          <span
            key={t.label + t.pct}
            className={`nle-tick ${t.cls}`}
            style={{ left: `${t.pct}%` }}
          >
            {t.label}
          </span>
        ))}
      </div>

      <AnimatePresence>
        {hovered && (
          <motion.div
            key={hovered.clip.key}
            className="nle-hover-preview"
            style={{ left: `${clamp(hovered.centerPct, 16, 84)}%` }}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            transition={{ duration: 0.14 }}
          >
            <img
              src={hovered.clip.thumb_url}
              alt={`${hovered.clip.label_zh} 预览帧`}
            />
            <div
              className="mono"
              style={{
                display: "flex",
                justifyContent: "space-between",
                fontSize: "0.7rem",
                marginBottom: "0.18rem",
              }}
            >
              <span style={{ color: "var(--accent-orange)" }}>
                {hovered.clip.label_zh}
              </span>
              <span style={{ color: "var(--ink-primary)" }}>
                {hovered.clip.score.toFixed(2)}
              </span>
            </div>
            <div className="mono" style={{ fontSize: "0.68rem", color: "var(--ink-muted)" }}>
              {formatTimecode(hovered.clip.start)}–{formatTimecode(hovered.clip.end)} ·{" "}
              {formatDuration(hovered.clip.duration)}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
        <div style={{ position: "relative", display: "flex", flexDirection: "column", gap: "6px" }}>
          {tracks.map((track) => {
            const trackClips = clips.filter((c) => c.label === track.key);
            return (
              <div key={track.key} className="nle-track-row">
                <span className="nle-track-name" style={{ color: track.textColor }}>
                  {track.title}
                </span>

                <div className="nle-track-lane">
                  {trackClips.map((clip) => {
                    const leftPct = clamp((clip.start / safeDuration) * 100, 0, 99.2);
                    const rawWidthPct = ((clip.end - clip.start) / safeDuration) * 100;
                    const widthPct = clamp(Math.max(1.4, rawWidthPct), 1.4, 100 - leftPct);
                    const isActive =
                      clip.label === activeClip.label &&
                      Math.abs(clip.start - activeClip.start) < 1e-4;
                    const peakRelPct = clamp(
                      ((clip.peak - clip.start) / Math.max(0.01, clip.end - clip.start)) * 100,
                      6,
                      94,
                    );

                    return (
                      <div
                        key={clip.key}
                        role="button"
                        tabIndex={0}
                        className={`nle-track-seg ${isActive ? "active" : ""}`}
                        style={{
                          left: `${leftPct}%`,
                          width: `${widthPct}%`,
                          background: track.color,
                          opacity: isActive ? 1 : 0.72,
                        }}
                        aria-label={`播放 ${clip.label_zh} ${formatTimecode(clip.start)} 到 ${formatTimecode(clip.end)}`}
                        onMouseEnter={() =>
                          setHovered({
                            clip,
                            centerPct: leftPct + widthPct / 2,
                          })
                        }
                        onMouseLeave={() => setHovered(null)}
                        onClick={() => onSelectClip(clip)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            onSelectClip(clip);
                          }
                        }}
                      >
                        <span
                          className="nle-peak-tick"
                          style={{ left: `${peakRelPct}%` }}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}

          <div
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              left: 60,
              right: 0,
              pointerEvents: "none",
            }}
          >
            <div className="nle-playhead" style={{ left: `${playheadPct}%` }} />
          </div>
        </div>

        <div className="nle-track-row">
          <span className="nle-track-name" style={{ color: "var(--ink-dim)", fontSize: "0.68rem" }}>
            密度
          </span>
          <div className="nle-wave-lane" aria-hidden="true">
            {waveBars.map((bar) => (
              <span
                key={bar.idx}
                className={`nle-wave-bar ${bar.active ? "" : "idle"}`}
                style={{ height: `${bar.heightPct}%` }}
              />
            ))}
          </div>
        </div>
      </div>

      <div
        className="mono"
        style={{
          marginTop: "0.7rem",
          display: "flex",
          flexWrap: "wrap",
          gap: "1rem",
          fontSize: "0.68rem",
          color: "var(--ink-muted)",
        }}
      >
        {tracks.map((tr) => (
          <span key={tr.key} style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem" }}>
            <i style={{ display: "inline-block", width: 8, height: 8, background: tr.color }} />
            {tr.title}
          </span>
        ))}
        <span style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem" }}>
          <i style={{ display: "inline-block", width: 2, height: 9, background: "var(--ink-primary)" }} />
          峰值帧
        </span>
      </div>
    </div>
  );
}
