"""前端只读数据查询、检索条件解析与片段筛选排序模块。

仅调用后端 `storage.search` 接口以及针对 `videos` / `clips` 的只读 SQL 查询，
不修改任何后端表结构或索引写入逻辑。
"""
from __future__ import annotations

from detector import ZH
from storage import search

SHORT_SHOT_SECONDS = 2.0

# 检索关键词到后端类别（None 表示同时查询行人及汽车）的映射
LABEL_ALIASES: dict[str, str | None] = {
    "": None,
    "全部": None,
    "所有": None,
    "all": None,
    "行人": "person",
    "人": "person",
    "路人": "person",
    "person": "person",
    "people": "person",
    "pedestrian": "person",
    "汽车": "car",
    "车": "car",
    "轿车": "car",
    "车辆": "car",
    "car": "car",
    "cars": "car",
    "vehicle": "car",
}


def parse_label_query(raw: str) -> tuple[str | None, bool]:
    """解析用户输入的类别查询词。

    返回 `(label_or_none, is_valid)`：
    - `("person", True)` 或 `("car", True)`：精确筛选某一类；
    - `(None, True)`：空词或“全部”，表示检索所有支持类别；
    - `(None, False)`：无法识别的关键词。
    """
    normalized = (raw or "").strip().lower()
    if normalized in LABEL_ALIASES:
        return LABEL_ALIASES[normalized], True
    return None, False


def format_timecode(seconds: float) -> str:
    """将秒数格式化为等宽剪辑时间码（`MM:SS.ss` 或 `HH:MM:SS.ss`）。"""
    safe = max(0.0, float(seconds))
    total_centis = round(safe * 100)
    centis = total_centis % 100
    total_secs = total_centis // 100
    secs = total_secs % 60
    total_mins = total_secs // 60
    mins = total_mins % 60
    hours = total_mins // 60
    if hours > 0:
        return f"{hours:02d}:{mins:02d}:{secs:02d}.{centis:02d}"
    return f"{mins:02d}:{secs:02d}.{centis:02d}"


def format_duration(seconds: float) -> str:
    """将时长格式化为易读字符串。"""
    safe = max(0.0, float(seconds))
    if safe < 10.0:
        return f"{safe:.2f}s"
    if safe < 60.0:
        return f"{safe:.1f}s"
    mins = int(safe // 60)
    rem = int(round(safe % 60))
    if rem == 60:
        mins += 1
        rem = 0
    return f"{mins}m {rem:02d}s"


def is_short_shot(start: float, end: float, threshold: float = SHORT_SHOT_SECONDS) -> bool:
    """判断片段是否属于短镜头（默认不超过 2.0 秒）。"""
    return max(0.0, float(end) - float(start)) <= threshold + 1e-6


def clip_unique_key(hit: dict) -> str:
    """生成片段在会话状态中的稳定唯一键。"""
    return f"{hit['id']}|{hit['label']}|{float(hit['start']):.6f}"


def label_zh(label: str) -> str:
    """返回类别对应的中文名称。"""
    return ZH.get(label, label)


def fetch_library_summary(db) -> dict:
    """只读统计素材库与片段总览指标。"""
    video_row = db.execute(
        """
        SELECT
            COUNT(*) AS total_videos,
            COALESCE(SUM(CASE WHEN status = '已索引' THEN 1 ELSE 0 END), 0) AS indexed_videos,
            COALESCE(SUM(CASE WHEN status = '待分析' THEN 1 ELSE 0 END), 0) AS pending_videos,
            COALESCE(SUM(CASE WHEN status = '待更新' THEN 1 ELSE 0 END), 0) AS needs_update_videos,
            COALESCE(SUM(CASE WHEN status = '失败' THEN 1 ELSE 0 END), 0) AS failed_videos,
            COALESCE(SUM(duration), 0.0) AS total_duration
        FROM videos
        """
    ).fetchone()
    clip_row = db.execute(
        """
        SELECT
            COUNT(*) AS total_clips,
            COALESCE(SUM(CASE WHEN label = 'person' THEN 1 ELSE 0 END), 0) AS person_clips,
            COALESCE(SUM(CASE WHEN label = 'car' THEN 1 ELSE 0 END), 0) AS car_clips
        FROM clips
        """
    ).fetchone()
    return {
        "total_videos": int(video_row["total_videos"]),
        "indexed_videos": int(video_row["indexed_videos"]),
        "pending_videos": int(video_row["pending_videos"]),
        "needs_update_videos": int(video_row["needs_update_videos"]),
        "failed_videos": int(video_row["failed_videos"]),
        "total_duration": float(video_row["total_duration"]),
        "total_clips": int(clip_row["total_clips"]),
        "person_clips": int(clip_row["person_clips"]),
        "car_clips": int(clip_row["car_clips"]),
    }


def fetch_videos_with_counts(db) -> list[dict]:
    """查询全部素材及每条素材的类别片段计数与最佳代表帧缩略图。"""
    rows = db.execute(
        """
        SELECT
            v.id, v.name, v.path, v.status, v.duration, v.hz, v.misses, v.error,
            COALESCE(SUM(CASE WHEN c.label = 'person' THEN 1 ELSE 0 END), 0) AS person_count,
            COALESCE(SUM(CASE WHEN c.label = 'car' THEN 1 ELSE 0 END), 0) AS car_count,
            COUNT(c.video_id) AS total_clips
        FROM videos v
        LEFT JOIN clips c ON c.video_id = v.id
        GROUP BY v.id
        ORDER BY v.name, v.id
        """
    ).fetchall()

    # 一次性提取每条视频置信度最高的代表帧作为素材卡片封面，避免 N+1 查询
    cover_rows = db.execute(
        """
        SELECT c.video_id, c.thumb
        FROM clips c
        INNER JOIN (
            SELECT video_id, MAX(score) AS max_score
            FROM clips
            WHERE thumb IS NOT NULL
            GROUP BY video_id
        ) best ON best.video_id = c.video_id AND best.max_score = c.score
        GROUP BY c.video_id
        """
    ).fetchall()
    covers = {row["video_id"]: row["thumb"] for row in cover_rows}

    result = []
    for r in rows:
        item = dict(r)
        item["cover_thumb"] = covers.get(item["id"])
        result.append(item)
    return result


def fetch_hits(db, label: str | None) -> list[dict]:
    """根据类别查询命中片段，并补充对应视频总时长字段。"""
    if label is None:
        raw_rows = list(search(db, "person")) + list(search(db, "car"))
    else:
        raw_rows = list(search(db, label))

    durations = {
        r["id"]: float(r["duration"] or 0.0)
        for r in db.execute("SELECT id, duration FROM videos").fetchall()
    }
    hits = []
    for row in raw_rows:
        item = dict(row)
        item["video_duration"] = durations.get(item["id"], 0.0)
        hits.append(item)
    hits.sort(key=lambda r: (r["name"], r["id"], float(r["start"]), r["label"]))
    return hits


def fetch_video_all_clips(db, video_id: str) -> list[dict]:
    """查询指定视频下的所有命中片段，供双轨时间轴渲染。"""
    rows = db.execute(
        """
        SELECT video_id, label, start, end, score, peak
        FROM clips
        WHERE video_id = ?
        ORDER BY start, label
        """,
        (video_id,),
    ).fetchall()
    return [dict(r) for r in rows]


def filter_and_sort_hits(
    hits: list[dict],
    *,
    video_id: str | None = None,
    min_score: float = 0.25,
    shot_filter: str = "all",
    sort_by: str = "time",
) -> list[dict]:
    """对命中片段列表执行视频来源、置信度、镜头类型筛选与排序。"""
    filtered = []
    for hit in hits:
        if video_id and video_id != "ALL" and hit["id"] != video_id:
            continue
        if float(hit["score"]) < float(min_score) - 1e-9:
            continue
        short = is_short_shot(hit["start"], hit["end"])
        if shot_filter == "short" and not short:
            continue
        if shot_filter == "normal" and short:
            continue
        filtered.append(hit)

    if sort_by == "score_desc":
        filtered.sort(key=lambda r: (-float(r["score"]), r["name"], float(r["start"])))
    elif sort_by == "duration_desc":
        filtered.sort(
            key=lambda r: (-(float(r["end"]) - float(r["start"])), -float(r["score"]), r["name"])
        )
    elif sort_by == "duration_asc":
        filtered.sort(
            key=lambda r: (float(r["end"]) - float(r["start"]), -float(r["score"]), r["name"])
        )
    else:
        filtered.sort(key=lambda r: (r["name"], r["id"], float(r["start"]), r["label"]))
    return filtered
