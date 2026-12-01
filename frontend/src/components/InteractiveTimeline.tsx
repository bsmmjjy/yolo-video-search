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

/**
 * 真正可交互的双轨物体命中时间轴：
 * 1. Playhead 跟随视频播放进度实时移动；
 * 2. 悬停色块弹出带代表帧缩略图与置信度的预览浮窗；
 * 3. 点击任意色块瞬间切换播放对应片段。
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

  const playheadPct = clamp((currentTimeSec / safeDuration) * 100, 0, 100);

  // 依据时间轴 48 个采样槽内的命中数量与最高置信度，计算底部信号波形柱高度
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

  const tracks: Array<{
    key: "person" | "car";
    title: string;
    color: string;
    textColor: string;
  }> = [
    { key: "person", title: "行人", color: "#10B981", textColor: "#6EE7B7" },
    { key: "car", title: "汽车", color: "#38BDF8", textColor: "#7DD3FC" },
  ];

  return (
    <div className="timeline-card">
      <div className="timeline-head">
        <span>🎞️ 交互式双轨物体命中时间轴（点击色块切换片段 · 悬停预览代表帧）</span>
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

      {/* 双轨区域 */}
      <div className="timeline-tracks-wrap">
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

                {/* 仅在第一条轨道内定位一根贯穿双轨的 Playhead，避免双倍重影 */}
                {track.key === "person" && (
                  <div
                    className="timeline-playhead"
                    style={{
                      left: `${playheadPct}%`,
                      height: "calc(200% + 14px)",
                    }}
                  >
                    <span className="timeline-playhead-trail" />
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {/* 信号活动波形轨（源自 AI Video Editor Hero Luma） */}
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
        <span>
          <i
            style={{
              display: "inline-block",
              width: 9,
              height: 9,
              borderRadius: 99,
              background: "#10B981",
              marginRight: 5,
            }}
          />
          行人区间
        </span>
        <span>
          <i
            style={{
              display: "inline-block",
              width: 9,
              height: 9,
              borderRadius: 99,
              background: "#38BDF8",
              marginRight: 5,
            }}
          />
          汽车区间
        </span>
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
          代表帧峰值时刻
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
          实时 Playhead ({formatTimecode(currentTimeSec)})
        </span>
      </div>
    </div>
  );
}
