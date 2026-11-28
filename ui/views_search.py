"""搜索与剪辑工作台视图。"""
from __future__ import annotations

import html
from pathlib import Path

import streamlit as st

from preview import excerpt
from ui.data import (
    clip_unique_key,
    fetch_hits,
    fetch_video_all_clips,
    filter_and_sort_hits,
    format_duration,
    format_timecode,
    is_short_shot,
    label_zh,
    parse_label_query,
)
from ui.timeline import render_timeline_html

_PAGE_SIZE = 20


def _set_query_word(word: str) -> None:
    st.session_state["search_word_input"] = word


def _reset_search_filters() -> None:
    st.session_state["search_word_input"] = "全部"
    st.session_state["search_video_filter"] = "ALL"
    st.session_state["search_min_score"] = 0.25
    st.session_state["search_shot_filter"] = "all"
    st.session_state["search_sort_by"] = "time"
    st.session_state["search_page"] = 0


def _render_empty_guide(summary: dict) -> None:
    if summary["total_videos"] == 0:
        st.markdown(
            '<div class="empty-hero">'
            '<h3>🎬 欢迎来到 ClipPulse 智能素材工作台</h3>'
            '<p>当前素材库还没有导入视频。你可以前往素材库上传本地 MP4 素材，'
            '或一键载入内置的 6 段 KITTI 街景示例并建立 YOLOv8n 索引。</p>'
            '</div>',
            unsafe_allow_html=True,
        )
    else:
        st.markdown(
            '<div class="empty-hero">'
            '<h3>⚙️ 素材已入库，尚未建立物体索引</h3>'
            f'<p>当前库中有 <strong>{summary["total_videos"]}</strong> 条素材正在等待分析。'
            '请先前往「素材库与索引」运行 YOLOv8n 检测，之后即可按行人或汽车毫秒级检索剪辑片段。</p>'
            '</div>',
            unsafe_allow_html=True,
        )
    _, mid, _ = st.columns([1.2, 1.4, 1.2])
    if mid.button("📂 前往素材库导入并建索引", type="primary", use_container_width=True):
        st.session_state["active_view"] = "library"
        st.rerun()


def _safe_excerpt_path(home: Path, hit: dict) -> tuple[Path | None, str | None]:
    try:
        return excerpt(home, hit), None
    except Exception as exc:
        return None, str(exc)


def _export_filename(hit: dict) -> str:
    stem = Path(hit["name"]).stem
    return f"{stem}_{hit['label']}_{float(hit['start']):.2f}s-{float(hit['end']):.2f}s.mp4"


def render_search_view(db, home: Path, summary: dict, videos: list[dict]) -> None:
    """渲染检索与剪辑主工作台。"""
    if summary["indexed_videos"] == 0 and summary["total_clips"] == 0:
        _render_empty_guide(summary)
        return

    # 预先处理跳转与复位默认值（必须在渲染对应控件之前写入 session_state）
    st.session_state.setdefault("search_word_input", "全部")
    st.session_state.setdefault("search_video_filter", "ALL")
    st.session_state.setdefault("search_min_score", 0.25)
    st.session_state.setdefault("search_shot_filter", "all")
    st.session_state.setdefault("search_sort_by", "time")
    st.session_state.setdefault("search_page", 0)

    pending_word = st.session_state.pop("pending_search_word", None)
    if pending_word is not None:
        st.session_state["search_word_input"] = pending_word
    pending_vid = st.session_state.pop("pending_search_video", None)
    if pending_vid is not None:
        st.session_state["search_video_filter"] = pending_vid

    # 第 1 行：快捷类别切换 + 关键词输入框
    with st.container(border=True, key="panel_search_filters"):
        c_q1, c_q2, c_q3, c_input = st.columns([0.85, 0.9, 0.9, 2.35])
        current_label, is_valid = parse_label_query(st.session_state["search_word_input"])

        if c_q1.button(
            f"全部 ({summary['total_clips']})",
            type="primary" if is_valid and current_label is None else "secondary",
            use_container_width=True,
        ):
            st.session_state["pending_search_word"] = "全部"
            st.session_state["search_page"] = 0
            st.rerun()

        if c_q2.button(
            f"行人 ({summary['person_clips']})",
            type="primary" if current_label == "person" else "secondary",
            use_container_width=True,
        ):
            st.session_state["pending_search_word"] = "行人"
            st.session_state["search_page"] = 0
            st.rerun()

        if c_q3.button(
            f"汽车 ({summary['car_clips']})",
            type="primary" if current_label == "car" else "secondary",
            use_container_width=True,
        ):
            st.session_state["pending_search_word"] = "汽车"
            st.session_state["search_page"] = 0
            st.rerun()

        word = c_input.text_input(
            "物体类别关键词",
            key="search_word_input",
            label_visibility="collapsed",
            placeholder="输入类别：全部 / 行人 / 汽车 / person / car",
        )

        # 第 2 行：4 维紧凑筛选器
        video_options = ["ALL"] + [v["id"] for v in videos]
        video_labels = {"ALL": "全部素材视频"} | {
            v["id"]: f"{v['name']} ({v['id'][:6]})" for v in videos
        }
        if st.session_state["search_video_filter"] not in video_options:
            st.session_state["search_video_filter"] = "ALL"

        f1, f2, f3, f4 = st.columns([1.4, 1.15, 1.05, 1.05])
        selected_vid = f1.selectbox(
            "来源视频",
            options=video_options,
            format_func=lambda vid: video_labels.get(vid, vid),
            key="search_video_filter",
        )
        min_score = f2.slider(
            "最低置信度",
            min_value=0.25,
            max_value=0.95,
            step=0.05,
            key="search_min_score",
        )
        shot_options = {"all": "全部镜头", "short": "仅短镜头 (≤2s)", "normal": "常规镜头 (>2s)"}
        shot_filter = f3.selectbox(
            "镜头长度",
            options=list(shot_options.keys()),
            format_func=lambda k: shot_options[k],
            key="search_shot_filter",
        )
        sort_options = {
            "time": "按视频时间顺序",
            "score_desc": "按置信度从高到低",
            "duration_desc": "按时长从长到短",
            "duration_asc": "按短片段优先",
        }
        sort_by = f4.selectbox(
            "排序方式",
            options=list(sort_options.keys()),
            format_func=lambda k: sort_options[k],
            key="search_sort_by",
        )

    label, is_valid = parse_label_query(word)
    if not is_valid:
        st.warning("暂不支持该关键词。请输入 **全部**、**行人**（person）或 **汽车**（car）。")
        return

    raw_hits = fetch_hits(db, label)
    hits = filter_and_sort_hits(
        raw_hits,
        video_id=selected_vid,
        min_score=min_score,
        shot_filter=shot_filter,
        sort_by=sort_by,
    )

    if not hits:
        st.info("当前筛选条件下没有找到匹配片段，可尝试降低最低置信度或重置筛选。")
        if st.button("🔄 重置所有筛选条件", on_click=_reset_search_filters):
            st.rerun()
        return

    short_count = sum(1 for h in hits if is_short_shot(h["start"], h["end"]))
    avg_score = sum(float(h["score"]) for h in hits) / len(hits)
    st.caption(
        f"共命中 **{len(hits)}** 个片段 · 其中短镜头 (≤2s) **{short_count}** 个 · "
        f"平均置信度 **{avg_score:.2f}**"
    )

    # 同步选中片段（若筛选变更导致原片段消失，回落到第 1 条）
    hit_keys = [clip_unique_key(h) for h in hits]
    pending_key = st.session_state.pop("pending_clip_key", None)
    if pending_key in hit_keys:
        st.session_state["selected_clip_key"] = pending_key
    if st.session_state.get("selected_clip_key") not in hit_keys:
        st.session_state["selected_clip_key"] = hit_keys[0]

    active_idx = hit_keys.index(st.session_state["selected_clip_key"])
    active_hit = hits[active_idx]

    # 左右双栏工作台：左侧主预览监视器，右侧命中卡片流
    left_col, right_col = st.columns([1.38, 1.0], gap="large")

    with left_col:
        _render_monitor_pane(db, home, active_hit, active_idx, hits, hit_keys)

    with right_col:
        _render_results_stream(hits, hit_keys, active_idx)


def _render_monitor_pane(
    db,
    home: Path,
    active_hit: dict,
    active_idx: int,
    hits: list[dict],
    hit_keys: list[str],
) -> None:
    dur = max(0.0, float(active_hit["end"]) - float(active_hit["start"]))
    short = is_short_shot(active_hit["start"], active_hit["end"])
    lbl_code = active_hit["label"]
    lbl_text = label_zh(lbl_code)
    badge_cls = "badge-person" if lbl_code == "person" else "badge-car"
    short_badge = '<span class="badge badge-short">⚡ 短镜头 ≤2s</span>' if short else ""

    st.markdown(
        '<div class="monitor-bar">'
        '<div>'
        f'<div class="monitor-title">🎬 {html.escape(active_hit["name"])}</div>'
        f'<div class="monitor-sub">素材 ID {html.escape(active_hit["id"][:8])} · 第 {active_idx + 1} / {len(hits)} 段</div>'
        '</div>'
        '<div class="clip-row" style="margin:0;">'
        f'<span class="badge {badge_cls}">{html.escape(lbl_text)}</span>'
        f'{short_badge}'
        '</div>'
        '</div>',
        unsafe_allow_html=True,
    )

    with st.spinner("正在加载帧级精确预览片段…"):
        clip_path, clip_err = _safe_excerpt_path(home, active_hit)

    if clip_err:
        st.error(f"精确片段裁切失败：{clip_err}")
    elif clip_path is not None:
        st.video(str(clip_path))

    # 导航与一键导出操作栏
    nav_prev, nav_dl, nav_next = st.columns([1, 1.3, 1])
    if nav_prev.button("⬅ 上一段", disabled=(active_idx == 0), use_container_width=True):
        st.session_state["pending_clip_key"] = hit_keys[active_idx - 1]
        st.rerun()

    if clip_path is not None and clip_path.exists():
        nav_dl.download_button(
            label="⬇ 导出精确 MP4",
            data=clip_path.read_bytes(),
            file_name=_export_filename(active_hit),
            mime="video/mp4",
            use_container_width=True,
        )
    else:
        nav_dl.button("⬇ 导出精确 MP4", disabled=True, use_container_width=True)

    if nav_next.button("下一段 ➡", disabled=(active_idx >= len(hits) - 1), use_container_width=True):
        st.session_state["pending_clip_key"] = hit_keys[active_idx + 1]
        st.rerun()

    # 4 格精炼元信息卡
    score = float(active_hit["score"])
    score_pct = max(0, min(100, round(score * 100)))
    tc_range = f"{format_timecode(active_hit['start'])}–{format_timecode(active_hit['end'])}"
    st.markdown(
        '<div class="meta-grid">'
        '<div class="meta-cell">'
        '<div class="meta-cell-label">时间区间</div>'
        f'<div class="meta-cell-val">{html.escape(tc_range)}</div>'
        '</div>'
        '<div class="meta-cell">'
        '<div class="meta-cell-label">持续时长</div>'
        f'<div class="meta-cell-val">{html.escape(format_duration(dur))}</div>'
        '</div>'
        '<div class="meta-cell">'
        '<div class="meta-cell-label">峰值时刻</div>'
        f'<div class="meta-cell-val">{html.escape(format_timecode(active_hit["peak"]))}</div>'
        '</div>'
        '<div class="meta-cell">'
        '<div class="meta-cell-label">峰值置信度</div>'
        f'<div class="meta-cell-val">{score:.2f}</div>'
        f'<div class="conf-track"><div class="conf-fill" style="width:{score_pct}%;"></div></div>'
        '</div>'
        '</div>',
        unsafe_allow_html=True,
    )

    # 双轨可视化时间轴
    all_clips = fetch_video_all_clips(db, active_hit["id"])
    st.markdown(
        render_timeline_html(active_hit.get("video_duration", 0.0), all_clips, active_hit),
        unsafe_allow_html=True,
    )

    # 展开器：原片上下文 + 代表帧检测框大图
    exp_orig, exp_thumb = st.tabs(["🎞️ 原片上下文播放", "🖼️ 代表帧检测框大图"])
    with exp_orig:
        st.caption(f"原片自动定位到命中起点第 {int(float(active_hit['start']))} 秒")
        st.video(active_hit["path"], start_time=int(float(active_hit["start"])))
    with exp_thumb:
        if active_hit.get("thumb"):
            st.image(
                active_hit["thumb"],
                caption=f"峰值时刻 {format_timecode(active_hit['peak'])} · 置信度 {score:.2f}",
                use_container_width=True,
            )
        else:
            st.info("该片段暂无代表帧缩略图。")


def _render_results_stream(hits: list[dict], hit_keys: list[str], active_idx: int) -> None:
    total = len(hits)
    total_pages = max(1, (total + _PAGE_SIZE - 1) // _PAGE_SIZE)

    page = int(st.session_state.get("search_page", 0))
    page = max(0, min(total_pages - 1, page))

    if total_pages > 1:
        head_left, head_right = st.columns([2.0, 1])
        head_left.markdown(f"**🎯 命中结果流**（共 {total} 段）")
        p_col1, p_col2, p_col3 = head_right.columns([1, 1.2, 1])
        if p_col1.button("‹", key="page_prev", disabled=(page == 0), use_container_width=True):
            st.session_state["search_page"] = page - 1
            st.rerun()
        p_col2.markdown(
            f"<div style='text-align:center;padding-top:6px;font-size:0.8rem;color:#94A3B8;'>"
            f"{page + 1}/{total_pages}</div>",
            unsafe_allow_html=True,
        )
        if p_col3.button(
            "›", key="page_next", disabled=(page >= total_pages - 1), use_container_width=True
        ):
            st.session_state["search_page"] = page + 1
            st.rerun()
    else:
        st.markdown(f"**🎯 命中结果流**（共 {total} 段）")

    start_i = page * _PAGE_SIZE
    end_i = min(total, start_i + _PAGE_SIZE)

    with st.container(height=740, border=False):
        for i in range(start_i, end_i):
            r = hits[i]
            key = hit_keys[i]
            is_active = i == active_idx
            lbl_code = r["label"]
            badge_cls = "badge-person" if lbl_code == "person" else "badge-car"
            dur = max(0.0, float(r["end"]) - float(r["start"]))
            short = is_short_shot(r["start"], r["end"])
            short_html = '<span class="badge badge-short">⚡ 短镜头</span>' if short else ""
            tc = f"{format_timecode(r['start'])}–{format_timecode(r['end'])}"
            card_key = "active_clip_card" if is_active else f"clip_card_{i}"

            with st.container(border=True, key=card_key):
                c_img, c_info = st.columns([0.92, 1.65], gap="small")
                with c_img:
                    if r.get("thumb"):
                        st.image(r["thumb"], use_container_width=True)
                    else:
                        st.markdown('<div class="media-placeholder">无缩略图</div>', unsafe_allow_html=True)
                with c_info:
                    st.markdown(
                        f'<div class="clip-title">{html.escape(r["name"])} '
                        f'<span style="color:#64748B;font-weight:500;font-size:0.78rem;">#{html.escape(r["id"][:6])}</span></div>'
                        '<div class="clip-row">'
                        f'<span class="badge {badge_cls}">{html.escape(label_zh(lbl_code))}</span>'
                        f'{short_html}'
                        f'<span class="mono-tc">{html.escape(tc)}</span>'
                        '</div>'
                        f'<div class="clip-meta-line" style="white-space:nowrap;">时长 {html.escape(format_duration(dur))} · '
                        f'置信度 <strong>{float(r["score"]):.2f}</strong></div>',
                        unsafe_allow_html=True,
                    )
                    btn_text = "▶ 正在播放" if is_active else "播放片段"
                    if st.button(
                        btn_text,
                        key=f"play-{i}-{key}",
                        type="primary" if is_active else "secondary",
                        disabled=is_active,
                        use_container_width=True,
                    ):
                        st.session_state["pending_clip_key"] = key
                        st.rerun()
