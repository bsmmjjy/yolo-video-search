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
  person: { bar: "#10B981", text: "#6EE7B7", defaultTitle: "行人" },
  car: { bar: "#38BDF8", text: "#7DD3FC", defaultTitle: "汽车" },
  "person+car": { bar: "#A78BFA", text: "#C4B5FD", defaultTitle: "同框" },
};

const EXTRA_PALETTE = [
  { bar: "#F59E0B", text: "#FCD34D" },
  { bar: "#F472B6", text: "#F9A8D4" },
  { bar: "#2DD4BF", text: "#5EEAD4" },
  { bar: "#FB7185", text: "#FDA4AF" },
];

/**
 * 真正可交互的多轨物体命中时间轴（兼容行人/汽车/同框及 12 类 COCO 物体）：
 * 1. Playhead 跟随视频播放进度实时移动；
 * 2. 悬停色块弹出带代表帧缩略图与置信度的预览浮窗；
 * 3. 点击任意色块瞬间切换播放对应片段；
 * 4. 底部附带数据驱动的信号脉冲波形轨。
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
    const count = 48;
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
        ? clamp(Math.round(32 + maxScore * 45 + (hitCount - 1) * 16), 28, 100)
        : 18;
      return {
        idx,
        active,
        heightPct,
        delaySec: ((idx % 9) * 0.16).toFixed(2),
      };
    });
  }, [clips, safeDuration]);

  return (
    <div className="timeline-card">
      <div className="timeline-head">
        <span>时间轴</span>
        <span className="mono-tc">总时长 {formatTimecode(safeDuration)}</span>
      </div>

      {/* 时间刻度标尺 */}
      <div className="timeline-ruler">
        {ticks.map((t) => (
          <span
            key={t.label + t.pct}
            className={`timeline-tick ${t.cls}`}
            style={{ left: `${t.pct}%` }}
          >
            {t.label}
          </span>
        ))}
      </div>

      {/* 悬停缩略图预览浮窗 */}
      <AnimatePresence>
        {hovered && (
          <motion.div
            key={hovered.clip.key}
            className="timeline-hover-card"
            style={{ left: `${clamp(hovered.centerPct, 16, 84)}%` }}
            initial={{ opacity: 0, y: 8, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.95 }}
            transition={{ duration: 0.16 }}
          >
            <img
              src={hovered.clip.thumb_url}
              alt={`${hovered.clip.label_zh} 代表帧`}
              className="timeline-hover-thumb"
            />
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "0.35rem",
                marginBottom: "0.28rem",
              }}
            >
              <span
                className={`badge ${
                  hovered.clip.label === "person" ? "badge-person" : "badge-car"
                }`}
              >
                {hovered.clip.label_zh}
              </span>
              {hovered.clip.is_short && (
                <span className="badge badge-short">⚡ 短镜头</span>
              )}
              <span className="mono-tc" style={{ fontSize: "0.7rem" }}>
                {hovered.clip.score.toFixed(2)}
              </span>
            </div>
            <div
              style={{
                fontSize: "0.72rem",
                color: "var(--text-secondary)",
                fontFamily: "var(--font-mono)",
              }}
            >
              {formatTimecode(hovered.clip.start)}–{formatTimecode(hovered.clip.end)} ·{" "}
              {formatDuration(hovered.clip.duration)}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 多轨区域 + 横跨所有物体轨的精准 Playhead 层 */}
      <div className="timeline-tracks-wrap">
        <div className="timeline-tracks-inner" style={{ position: "relative", display: "flex", flexDirection: "column", gap: 8 }}>
          {tracks.map((track) => {
            const trackClips = clips.filter((c) => c.label === track.key);
            return (
              <div key={track.key} className="timeline-track-row">
                <span
                  className="timeline-track-label"
                  style={{ color: track.textColor }}
                >
                  {track.title}
                </span>

                <div className="timeline-track-lane">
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
                        className={`timeline-seg ${isActive ? "active" : ""}`}
                        style={{
                          left: `${leftPct}%`,
                          width: `${widthPct}%`,
                          background: track.color,
                          opacity: isActive ? 1 : 0.78,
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
                          className="timeline-peak-dot"
                          style={{ left: `${peakRelPct}%` }}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {/* 贯穿全部物体轨道的 Playhead 覆盖层 */}
          <div
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              left: 58,
              right: 0,
              pointerEvents: "none",
            }}
          >
            <div
              className="timeline-playhead"
              style={{ left: `${playheadPct}%` }}
            >
              <span className="timeline-playhead-trail" />
            </div>
          </div>
        </div>

        {/* 信号活动波形轨 */}
        <div className="timeline-track-row">
          <span
            className="timeline-track-label"
            style={{ color: "var(--text-dim)", fontSize: "0.7rem" }}
          >
            信号波
          </span>
          <div className="timeline-wave-lane" aria-hidden="true">
            {waveBars.map((bar) => (
              <span
                key={bar.idx}
                className={`timeline-wave-bar ${bar.active ? "" : "idle"}`}
                style={{
                  height: `${bar.heightPct}%`,
                  animationDelay: bar.active ? `${bar.delaySec}s` : undefined,
                }}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="timeline-legend">
        {tracks.map((tr) => (
          <span key={tr.key}>
            <i
              style={{
                display: "inline-block",
                width: 9,
                height: 9,
                borderRadius: 99,
                background: tr.color,
                marginRight: 5,
              }}
            />
            {tr.title}
          </span>
        ))}
        <span>
          <i
            style={{
              display: "inline-block",
              width: 9,
              height: 9,
              borderRadius: 99,
              background: "#FFFFFF",
              marginRight: 5,
            }}
          />
          代表帧峰值
        </span>
        <span>
          <i
            style={{
              display: "inline-block",
              width: 9,
              height: 9,
              borderRadius: 99,
              background: "#F59E0B",
              marginRight: 5,
            }}
          />
          Playhead ({formatTimecode(currentTimeSec)})
        </span>
      </div>
    </div>
  );
}
