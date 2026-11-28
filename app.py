"""ClipPulse · 基于 YOLO 的视频素材智能检索工作台主入口。"""
from contextlib import closing
from pathlib import Path
import os

import streamlit as st

from storage import ROOT, connect
from ui.data import fetch_library_summary, fetch_videos_with_counts
from ui.styles import inject_global_styles
from ui.views_library import render_library_view
from ui.views_search import render_search_view

HOME = Path(os.environ.get("VIDEO_SEARCH_HOME", ROOT / ".local"))

st.set_page_config(
    page_title="ClipPulse · YOLO 视频素材检索",
    page_icon="🎬",
    layout="wide",
    initial_sidebar_state="collapsed",
)

inject_global_styles()


def _render_header(summary: dict) -> None:
    st.markdown(
        '<div class="studio-hero">'
        '<div class="studio-brand">'
        '<div class="studio-title-row">'
        '<span class="studio-logo-mark">CP</span>'
        '<h1 class="studio-title">ClipPulse 视频素材智能检索</h1>'
        '</div>'
        '<p class="studio-subtitle">基于 YOLOv8n 与切镜感知的离线多视频物体检索与剪辑台</p>'
        '</div>'
        '<div class="studio-pills">'
        f'<span class="status-pill">素材 <strong>{summary["total_videos"]}</strong></span>'
        f'<span class="status-pill">已索引 <strong>{summary["indexed_videos"]}</strong></span>'
        f'<span class="status-pill">检出片段 <strong>{summary["total_clips"]}</strong></span>'
        '</div>'
        '</div>',
        unsafe_allow_html=True,
    )


with closing(connect(HOME)) as db:
    summary = fetch_library_summary(db)
    videos = fetch_videos_with_counts(db)

    if "active_view" not in st.session_state:
        st.session_state["active_view"] = "search" if summary["indexed_videos"] > 0 else "library"

    _render_header(summary)

    # 双工作区状态导航条
    nav_search, nav_lib, _ = st.columns([1.15, 1.15, 3.2])
    active = st.session_state["active_view"]
    if nav_search.button(
        f"🎬 检索工作台 ({summary['total_clips']})",
        type="primary" if active == "search" else "secondary",
        use_container_width=True,
    ):
        st.session_state["active_view"] = "search"
        st.rerun()

    if nav_lib.button(
        f"📂 素材库与索引 ({summary['total_videos']})",
        type="primary" if active == "library" else "secondary",
        use_container_width=True,
    ):
        st.session_state["active_view"] = "library"
        st.rerun()

    if st.session_state["active_view"] == "search":
        render_search_view(db, HOME, summary, videos)
    else:
        render_library_view(db, HOME, summary, videos)
