"""素材库管理与 YOLOv8n 索引控制视图。"""
from __future__ import annotations

import html
import time
from pathlib import Path

import streamlit as st

from detector import Detector
from storage import ROOT, build, ingest
from ui.data import format_duration


def _import_files(db, home: Path, items, *, demos: bool = False) -> int:
    count = 0
    for item in items:
        if demos:
            with item.open("rb") as f:
                ingest(db, home, item.name, f)
        else:
            item.seek(0)
            ingest(db, home, item.name, item)
        count += 1
    return count


def _status_badge(status: str) -> str:
    mapping = {
        "已索引": ("badge-indexed", "● 已索引"),
        "待分析": ("badge-pending", "○ 待分析"),
        "待更新": ("badge-update", "◐ 待更新"),
        "失败": ("badge-failed", "✕ 失败"),
    }
    cls, label = mapping.get(status, ("badge-pending", status))
    return f'<span class="badge {cls}">{html.escape(label)}</span>'


def _render_kpis(summary: dict) -> None:
    wait_count = summary["pending_videos"] + summary["needs_update_videos"]
    st.markdown(
        '<div class="kpi-grid">'
        '<div class="kpi-card">'
        '<div class="kpi-label">素材总数</div>'
        f'<div class="kpi-value">{summary["total_videos"]}</div>'
        '<div class="kpi-sub">基于 SHA-256 自动去重</div>'
        '</div>'
        '<div class="kpi-card">'
        '<div class="kpi-label">已索引就绪</div>'
        f'<div class="kpi-value">{summary["indexed_videos"]}</div>'
        '<div class="kpi-sub">可直接参与检索</div>'
        '</div>'
        '<div class="kpi-card">'
        '<div class="kpi-label">待分析 / 待更新</div>'
        f'<div class="kpi-value">{wait_count}</div>'
        f'<div class="kpi-sub">失败 {summary["failed_videos"]} 条</div>'
        '</div>'
        '<div class="kpi-card">'
        '<div class="kpi-label">已分析总时长</div>'
        f'<div class="kpi-value">{html.escape(format_duration(summary["total_duration"]))}</div>'
        '<div class="kpi-sub">原片按秒精准定位</div>'
        '</div>'
        '<div class="kpi-card">'
        '<div class="kpi-label">已检出片段</div>'
        f'<div class="kpi-value">{summary["total_clips"]}</div>'
        f'<div class="kpi-sub">行人 {summary["person_clips"]} · 汽车 {summary["car_clips"]}</div>'
        '</div>'
        '</div>',
        unsafe_allow_html=True,
    )


def _go_to_search_from_flash() -> None:
    """从素材库提示横幅一键切换到检索工作台，并清理横幅状态。"""
    st.session_state.pop("library_flash_success", None)
    st.session_state["active_view"] = "search"


def render_library_view(db, home: Path, summary: dict, videos: list[dict]) -> None:
    """渲染素材库导入、索引引擎控制与视频卡片看板。"""
    _render_kpis(summary)

    # 展示最近一次操作反馈，并支持一键跳转检索页（使用回调避免提前 pop 导致按钮失灵）
    flash_msg = st.session_state.get("library_flash_success")
    if flash_msg:
        msg_col, go_col = st.columns([3.2, 1.0])
        msg_col.success(flash_msg)
        go_col.button(
            "🎬 立即前往检索",
            key="flash_go_search",
            type="primary",
            use_container_width=True,
            on_click=_go_to_search_from_flash,
        )

    # 上半部分双栏操作台：左导入、右索引控制
    col_import, col_engine = st.columns([1.05, 1.0], gap="large")

    with col_import:
        with st.container(border=True, key="panel_lib_import"):
            st.markdown("#### 📥 导入视频素材")
            st.caption("支持批量上传本地 MP4（建议 H.264 编码），或一键载入随库提供的 6 段 KITTI 街景样例。")
            uploaded = st.file_uploader(
                "选择或拖拽 MP4 视频文件",
                type=["mp4"],
                accept_multiple_files=True,
                key="library_uploader",
            )
            demo_files = sorted((ROOT / "demo").glob("*.mp4"))
            b1, b2 = st.columns(2)
            if b1.button("加入素材库", type="primary", disabled=not uploaded, use_container_width=True):
                n = _import_files(db, home, uploaded, demos=False)
                st.session_state["library_flash_success"] = f"已导入 {n} 条本地视频（相同内容自动去重）。"
                st.rerun()
            if b2.button(
                f"⚡ 载入 KITTI 示例 ({len(demo_files)} 段)",
                disabled=not demo_files,
                use_container_width=True,
            ):
                n = _import_files(db, home, demo_files, demos=True)
                st.session_state["library_flash_success"] = (
                    f"已载入 {n} 段 KITTI 示例素材，请点击右侧「建立 / 更新索引」。"
                )
                st.rerun()

    with col_engine:
        with st.container(border=True, key="panel_lib_engine"):
            st.markdown("#### ⚙️ YOLOv8n 索引引擎")
            st.caption("常规抽帧结合画面切镜自动补采（0.2s 复核），短镜头不漏检；索引失败时保留历史可用结果。")
            p1, p2 = st.columns(2)
            hz = p1.selectbox(
                "每秒常规采样帧数 (Hz)",
                options=[1, 2, 5],
                index=1,
                help="采样越高精度越细，分析耗时相应增加。",
                key="engine_hz",
            )
            misses = p2.selectbox(
                "允许连续漏检采样点",
                options=[0, 1],
                index=1,
                help="设为 1 时可容忍单帧短暂遮挡，避免同一片段被切碎。",
                key="engine_misses",
            )

            queue = [
                v for v in videos
                if v["status"] != "已索引" or v["hz"] != hz or v["misses"] != misses or v["error"]
            ]
            if videos:
                st.info(
                    f"当前参数（`{hz} Hz` · 漏检容忍 `{misses}`）下有 **{len(queue)}** / {len(videos)} 条素材需要分析或更新。"
                )
            else:
                st.info("请先在左侧导入视频或载入 KITTI 示例。")

            if st.button(
                "🚀 建立 / 更新索引",
                type="primary",
                disabled=not queue,
                use_container_width=True,
            ):
                t0 = time.perf_counter()
                net = Detector()
                progress = st.progress(0.0, text="正在加载 YOLOv8n 模型并准备队列…")
                ok_count = 0
                errors: list[str] = []
                for idx, v in enumerate(queue):
                    progress.progress(
                        idx / len(queue),
                        text=f"正在分析 ({idx + 1}/{len(queue)})：{v['name']}",
                    )
                    try:
                        build(db, v["id"], net, hz, misses)
                        ok_count += 1
                    except Exception as exc:
                        errors.append(f"{v['name']}：{exc}")
                progress.progress(1.0, text="索引队列处理完成")
                elapsed = time.perf_counter() - t0
                for err in errors:
                    st.warning(err)
                if ok_count:
                    st.session_state["library_flash_success"] = (
                        f"已完成 {ok_count} 条素材索引（耗时 {elapsed:.1f}s），现在可以前往检索工作台查看。"
                    )
                st.rerun()

    # 下半部分：素材卡片网格
    st.markdown(f"#### 🎞️ 媒体素材库（{len(videos)}）")
    if not videos:
        st.caption("暂无视频素材。载入示例或上传本地 MP4 后，这里将展示封面预览与检出统计。")
        return

    cols_per_row = 3
    for row_start in range(0, len(videos), cols_per_row):
        row_cols = st.columns(cols_per_row, gap="medium")
        for offset, col in enumerate(row_cols):
            idx = row_start + offset
            if idx >= len(videos):
                continue
            v = videos[idx]
            with col:
                with st.container(border=True, key=f"media_card_{idx}"):
                    if v.get("cover_thumb"):
                        st.image(v["cover_thumb"], use_container_width=True)
                    else:
                        st.markdown(
                            '<div class="media-placeholder">'
                            '<span style="font-size:1.5rem;">🎬</span>'
                            f'<span>{html.escape(v["name"])}</span>'
                            '</div>',
                            unsafe_allow_html=True,
                        )

                    hz_text = f"{v['hz']} Hz · 漏检 {v['misses']}" if v["hz"] is not None else "未配置采样"
                    dur_text = format_duration(v["duration"]) if v["duration"] else "--"
                    st.markdown(
                        '<div class="clip-row" style="justify-content:space-between;">'
                        f'<span class="clip-title" style="margin:0;">{html.escape(v["name"])}</span>'
                        f'{_status_badge(v["status"])}'
                        '</div>'
                        f'<div class="clip-meta-line" style="margin:0.35rem 0;">'
                        f'<span class="mono-tc">{html.escape(v["id"][:8])}</span> · '
                        f'时长 {html.escape(dur_text)} · {html.escape(hz_text)}'
                        '</div>'
                        '<div class="clip-row" style="margin-top:0.4rem;">'
                        f'<span class="badge badge-person">行人 {v["person_count"]} 段</span>'
                        f'<span class="badge badge-car">汽车 {v["car_count"]} 段</span>'
                        '</div>',
                        unsafe_allow_html=True,
                    )
                    if v["error"]:
                        st.error(v["error"])

                    if v["total_clips"] > 0:
                        if st.button(
                            "🔍 检索该视频片段",
                            key=f"jump-vid-{v['id']}",
                            use_container_width=True,
                        ):
                            st.session_state.pop("library_flash_success", None)
                            st.session_state["pending_search_video"] = v["id"]
                            st.session_state["pending_search_word"] = "全部"
                            st.session_state["search_page"] = 0
                            st.session_state["active_view"] = "search"
                            st.rerun()
