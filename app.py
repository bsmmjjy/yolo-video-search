from contextlib import closing
from pathlib import Path

import streamlit as st
import os
from preview import excerpt

from detector import Detector, ZH
from storage import ROOT, build, connect, ingest, search

HOME = Path(os.environ.get("VIDEO_SEARCH_HOME", ROOT / ".local"))
st.set_page_config(page_title="视频素材检索", layout="wide")
st.title("视频素材检索")
library, query = st.tabs(["素材库", "搜索片段"])


def import_files(db, uploaded, demos=False):
    for item in uploaded:
        if demos:
            with item.open("rb") as f:
                ingest(db, HOME, item.name, f)
        else:
            item.seek(0)
            ingest(db, HOME, item.name, item)
    st.success("已加入素材库，相同内容只保留一份。")


with closing(connect(HOME)) as db:
    with library:
        files = st.file_uploader("导入 MP4 视频（建议使用 H.264 编码）", type=["mp4"], accept_multiple_files=True)
        a,b = st.columns(2)
        if a.button("加入素材库", disabled=not files):
            import_files(db, files)
        if b.button("载入 KITTI 示例"):
            import_files(db, sorted((ROOT / "demo").glob("*.mp4")), True)
        videos = db.execute("SELECT * FROM videos ORDER BY name,id").fetchall()
        if videos:
            st.dataframe([{"素材":v["name"],"编号":v["id"][:8],"状态":v["status"],
                           "时长（秒）":round(v["duration"],2),"错误":v["error"]} for v in videos],
                         hide_index=True)
            a,b = st.columns(2)
            hz = a.selectbox("每秒采样帧数", [1,2,5])
            misses = b.selectbox("允许连续漏检的采样点", [0,1])
            if st.button("建立或更新索引", type="primary"):
                queue = [v for v in videos if v["status"] != "已索引" or v["hz"] != hz or v["misses"] != misses or v["error"]]
                if not queue:
                    st.info("素材已按当前参数建立索引。")
                else:
                    net = Detector()
                    progress = st.progress(0)
                    for i,v in enumerate(queue):
                        progress.progress(i/len(queue),text=f"正在分析 {v['name']}")
                        try:
                            build(db, v["id"], net, hz, misses)
                        except Exception as exc:
                            st.warning(f"{v['name']}：{exc}")
                    st.rerun()
    with query:
        word = st.text_input("物体类别", value="行人", help="支持行人、人、汽车、轿车、person、car").strip().lower()
        aliases = {"行人":"person","人":"person","汽车":"car","轿车":"car","person":"person","car":"car"}
        label = aliases.get(word)
        hits = search(db,label) if label else []
        if not label:
            st.info("可输入行人或汽车。")
        elif not hits:
            st.info("未找到匹配片段。请确认素材已建立索引，或更换查询类别。")
        else:
            st.write(f"共 {len(hits)} 个片段")
            choices = [f"{r['name']} · {r['id'][:6]} · {r['start']:.1f}–{r['end']:.1f} 秒" for r in hits]
            pending = st.session_state.pop("next_clip", None)
            if pending in choices:
                st.session_state["clip_choice"] = pending
            selected = st.selectbox("选择片段播放", choices, key="clip_choice")
            hit = hits[choices.index(selected)]
            st.video(str(excerpt(HOME, hit)))
            with st.expander("查看原片上下文"):
                st.video(hit["path"],start_time=int(hit["start"]))
            st.caption(f"命中区间 {hit['start']:.2f}–{hit['end']:.2f} 秒 · 类别 {ZH[label]}")
            for i, r in enumerate(hits):
                image, detail = st.columns([1,2])
                image.image(r["thumb"])
                detail.write(choices[i])
                detail.caption(f"代表帧 {r['peak']:.2f} 秒 · 置信度 {r['score']:.2f}")
                if detail.button("播放此处",key=f"jump-{label}-{r['id']}-{r['start']}"):
                    st.session_state["next_clip"] = choices[i]
                    st.rerun()

