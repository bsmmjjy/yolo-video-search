"""纯 SVG/HTML 视频双轨命中时间轴渲染器。"""
from __future__ import annotations

import html

from ui.data import format_duration, format_timecode, label_zh

_SVG_WIDTH = 800
_SVG_HEIGHT = 132
_TRACK_LEFT = 76
_TRACK_RIGHT = 782
_TRACK_SPAN = _TRACK_RIGHT - _TRACK_LEFT
_MIN_BAR_WIDTH = 6.0


def _infer_duration(duration: float, clips: list[dict]) -> float:
    """若视频总时长缺失，根据片段最大终点兜底计算时间轴范围。"""
    max_end = max((float(c["end"]) for c in clips), default=0.0)
    return max(float(duration or 0.0), max_end, 0.1)


def _is_active_clip(clip: dict, active_hit: dict | None) -> bool:
    if not active_hit:
        return False
    return (
        clip.get("label") == active_hit.get("label")
        and abs(float(clip.get("start", 0.0)) - float(active_hit.get("start", -1.0))) < 1e-4
    )


def render_timeline_html(
    duration: float,
    clips: list[dict],
    active_hit: dict | None = None,
) -> str:
    """渲染行人 / 汽车双轨 SVG 时间轴 HTML 字符串。"""
    safe_duration = _infer_duration(duration, clips)
    parts: list[str] = [
        '<div class="timeline-box">',
        '<div class="timeline-head">'
        '<span>🎞️ 全局物体命中时间轴（双轨分布）</span>'
        f'<span class="mono-tc">总时长 {html.escape(format_timecode(safe_duration))}</span>'
        '</div>',
        f'<svg viewBox="0 0 {_SVG_WIDTH} {_SVG_HEIGHT}" width="100%" '
        'style="display:block;height:auto;overflow:visible;" role="img" '
        'aria-label="视频双轨物体命中时间轴">',
        '<defs>'
        '<filter id="cpGlow" x="-20%" y="-20%" width="140%" height="140%">'
        '<feGaussianBlur stdDeviation="2.2" result="blur"/>'
        '<feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>'
        '</filter>'
        '</defs>',
    ]

    # 顶部时间标尺与纵向辅助网格线（5 等分）
    for idx in range(5):
        ratio = idx / 4
        x = _TRACK_LEFT + ratio * _TRACK_SPAN
        t_val = safe_duration * ratio
        anchor = "start" if idx == 0 else ("end" if idx == 4 else "middle")
        parts.append(
            f'<line x1="{x:.1f}" y1="24" x2="{x:.1f}" y2="118" '
            'stroke="rgba(148,163,184,0.14)" stroke-width="1" stroke-dasharray="3,3"/>'
        )
        parts.append(
            f'<text x="{x:.1f}" y="15" text-anchor="{anchor}" '
            'fill="#94A3B8" font-size="10.5" '
            'font-family="JetBrains Mono, Consolas, monospace">'
            f'{html.escape(format_timecode(t_val))}</text>'
        )

    tracks = [
        ("person", "行人", 34, "#10B981", "#6EE7B7"),
        ("car", "汽车", 80, "#38BDF8", "#7DD3FC"),
    ]

    for track_label, track_name, y_top, bar_color, text_color in tracks:
        parts.append(
            f'<text x="8" y="{y_top + 19}" fill="{text_color}" '
            'font-size="12" font-weight="700">'
            f'{html.escape(track_name)}</text>'
        )
        parts.append(
            f'<rect x="{_TRACK_LEFT}" y="{y_top}" width="{_TRACK_SPAN}" height="28" '
            'rx="6" fill="rgba(15,23,42,0.95)" stroke="rgba(148,163,184,0.18)" stroke-width="1"/>'
        )

        for clip in clips:
            if clip.get("label") != track_label:
                continue
            start = max(0.0, float(clip["start"]))
            end = min(safe_duration, max(start, float(clip["end"])))
            x = _TRACK_LEFT + (start / safe_duration) * _TRACK_SPAN
            raw_w = ((end - start) / safe_duration) * _TRACK_SPAN
            w = max(_MIN_BAR_WIDTH, raw_w)
            if x + w > _TRACK_RIGHT:
                x = max(_TRACK_LEFT, _TRACK_RIGHT - w)

            active = _is_active_clip(clip, active_hit)
            score = float(clip.get("score", 0.0))
            peak = float(clip.get("peak", start))
            tip = html.escape(
                f"{label_zh(track_label)} · {format_timecode(start)}–{format_timecode(end)} "
                f"({format_duration(end - start)}) · 置信度 {score:.2f} · 峰值 {format_timecode(peak)}"
            )
            stroke = "#F8FAFC" if active else "rgba(255,255,255,0.22)"
            stroke_w = "2" if active else "0.8"
            opacity = "1.0" if active else "0.78"
            filt = ' filter="url(#cpGlow)"' if active else ""

            parts.append(
                f'<rect x="{x:.1f}" y="{y_top + 3}" width="{w:.1f}" height="22" rx="4" '
                f'fill="{bar_color}" fill-opacity="{opacity}" stroke="{stroke}" '
                f'stroke-width="{stroke_w}"{filt}><title>{tip}</title></rect>'
            )

            # 峰值时刻白点标记
            px = _TRACK_LEFT + (min(safe_duration, max(0.0, peak)) / safe_duration) * _TRACK_SPAN
            px = max(_TRACK_LEFT + 3, min(_TRACK_RIGHT - 3, px))
            parts.append(
                f'<circle cx="{px:.1f}" cy="{y_top + 14}" r="2.6" fill="#FFFFFF" '
                f'fill-opacity="0.95"><title>{tip}</title></circle>'
            )

    # 当前选中片段的垂直 Playhead 指示线与时间标签
    if active_hit is not None:
        a_start = max(0.0, min(safe_duration, float(active_hit.get("start", 0.0))))
        playhead_x = _TRACK_LEFT + (a_start / safe_duration) * _TRACK_SPAN
        parts.append(
            f'<line x1="{playhead_x:.1f}" y1="20" x2="{playhead_x:.1f}" y2="122" '
            'stroke="#F59E0B" stroke-width="2"/>'
        )
        parts.append(
            f'<polygon points="{playhead_x - 4:.1f},20 {playhead_x + 4:.1f},20 {playhead_x:.1f},26" '
            'fill="#F59E0B"/>'
        )

    parts.append('</svg>')
    parts.append(
        '<div class="timeline-legend">'
        '<span><i class="legend-dot" style="background:#10B981;"></i>行人命中区间</span>'
        '<span><i class="legend-dot" style="background:#38BDF8;"></i>汽车命中区间</span>'
        '<span><i class="legend-dot" style="background:#FFFFFF;"></i>代表帧峰值时刻</span>'
        '<span><i class="legend-dot" style="background:#F59E0B;"></i>当前播放位置</span>'
        '</div>'
    )
    parts.append('</div>')
    return "".join(parts)
