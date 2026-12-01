"""ClipPulse 轻量级 Web 接口适配层。

仅调用 Codex 后端稳定接口（storage / detector / preview）及只读 SQL 查询，
为 React + TypeScript 前端提供 REST API、SSE 实时索引流与视频流静态托管。
"""
from __future__ import annotations

import argparse
import asyncio
import json
import os
import re
import time
from contextlib import closing
from pathlib import Path
from typing import Any
from urllib.parse import quote

import uvicorn
from starlette.applications import Starlette
from starlette.middleware.cors import CORSMiddleware
from starlette.requests import Request
from starlette.responses import FileResponse, HTMLResponse, JSONResponse, Response, StreamingResponse
from starlette.routing import Mount, Route
from starlette.staticfiles import StaticFiles

from detector import Detector, PAIR, ZH
from preview import excerpt
from marked_video import marked_video
from storage import ROOT, build, connect, ingest

SHORT_SHOT_SECONDS = 2.0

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
    **{alias: label for label, zh in ZH.items() for alias in (zh, label)},
    "单车": "bicycle", "公交": "bus", "巴士": "bus", "小狗": "dog", "小猫": "cat",
    "书包": "backpack", "水瓶": "bottle", "飞鸟": "bird",
    "car": "car",
    "cars": "car",
    "vehicle": "car",
}


def parse_label_query(raw: str) -> tuple[str | None, bool]:
    """解析检索关键词，返回 (label_or_none, is_valid)。"""
    normalized = (raw or "").strip().lower()
    normalized = normalized.removesuffix("的片段").removesuffix("同时出现").removesuffix("同框").strip()
    if normalized in LABEL_ALIASES:
        return LABEL_ALIASES[normalized], True
    parts = re.split(r"\s*(?:和|与|\+|\band\b)\s*", normalized)
    if len(parts) == 2 and {LABEL_ALIASES.get(part) for part in parts} == {"person", "car"}:
        return PAIR, True
    return None, False


def is_short_shot(start: float, end: float, threshold: float = SHORT_SHOT_SECONDS) -> bool:
    """判断片段是否属于短镜头（<= 2.0 秒）。"""
    return max(0.0, float(end) - float(start)) <= threshold + 1e-6


def _clip_key(video_id: str, label: str, start: float) -> str:
    return f"{video_id}|{label}|{float(start):.6f}"


def _build_clip_urls(video_id: str, label: str, start: float) -> dict[str, str]:
    qs = f"video_id={quote(video_id)}&label={quote(label)}&start={float(start):.6f}"
    return {
        "thumb_url": f"/api/thumbs/{quote(video_id)}/{quote(label)}/{float(start):.6f}",
        "excerpt_url": f"/api/media/excerpt?{qs}",
        "download_url": f"/api/media/excerpt?{qs}&download=1",
        "original_url": f"/api/media/excerpt?{qs}&context=1",
        "clean_original_url": f"/api/media/original/{quote(video_id)}",
    }


def fetch_library_summary(db) -> dict[str, Any]:
    """只读统计素材库与检出片段总览。"""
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
        "total_duration": round(float(video_row["total_duration"]), 3),
        "total_clips": int(clip_row["total_clips"]),
        "person_clips": int(clip_row["person_clips"]),
        "car_clips": int(clip_row["car_clips"]),
    }


def fetch_videos_list(db) -> list[dict[str, Any]]:
    """查询全部素材及其检出片段统计与封面路径。"""
    rows = db.execute(
        """
        SELECT
            v.id, v.name, v.status, v.duration, v.hz, v.misses, v.error,
            COALESCE(SUM(CASE WHEN c.label = 'person' THEN 1 ELSE 0 END), 0) AS person_count,
            COALESCE(SUM(CASE WHEN c.label = 'car' THEN 1 ELSE 0 END), 0) AS car_count,
            COUNT(c.video_id) AS total_clips,
            MAX(CASE WHEN c.thumb IS NOT NULL THEN 1 ELSE 0 END) AS has_cover
        FROM videos v
        LEFT JOIN clips c ON c.video_id = v.id
        GROUP BY v.id
        ORDER BY v.name, v.id
        """
    ).fetchall()
    result = []
    for r in rows:
        item = {
            "id": r["id"],
            "name": r["name"],
            "status": r["status"],
            "duration": float(r["duration"] or 0.0),
            "hz": r["hz"],
            "misses": r["misses"],
            "error": r["error"] or "",
            "person_count": int(r["person_count"]),
            "car_count": int(r["car_count"]),
            "total_clips": int(r["total_clips"]),
            "cover_url": f"/api/videos/{quote(r['id'])}/cover" if r["has_cover"] else None,
        }
        result.append(item)
    return result


def query_clips(
    db,
    *,
    q: str = "全部",
    video_id: str = "ALL",
    min_score: float = 0.25,
    shot: str = "all",
    sort_by: str = "time",
) -> dict[str, Any]:
    """查询、筛选并排序命中片段。"""
    label, valid = parse_label_query(q)
    if not valid:
        return {
            "valid": False,
            "label": None,
            "total": 0,
            "short_count": 0,
            "avg_score": 0.0,
            "items": [],
        }

    # The client loads thumbnails separately. Keep image blobs out of the list query.
    conditions = ["c.score >= ?"]
    params = [float(min_score) - 1e-9]
    if label:
        conditions.append("c.label = ?")
        params.append(label)
    if video_id and video_id != "ALL":
        conditions.append("v.id = ?")
        params.append(video_id)
    raw_rows = db.execute(
        "SELECT v.id,v.name,v.duration AS video_duration,c.label,c.start,c.end,c.score,c.peak "
        "FROM clips c JOIN videos v ON v.id=c.video_id WHERE " + " AND ".join(conditions)
        + " ORDER BY c.label DESC,v.name,v.id,c.start", params
    )

    items: list[dict[str, Any]] = []
    for r in raw_rows:
        score = float(r["score"])
        start = float(r["start"])
        end = float(r["end"])
        short = is_short_shot(start, end)
        if shot == "short" and not short:
            continue
        if shot == "normal" and short:
            continue
        urls = _build_clip_urls(r["id"], r["label"], start)
        items.append(
            {
                "key": _clip_key(r["id"], r["label"], start),
                "id": r["id"],
                "name": r["name"],
                "label": r["label"],
                "label_zh": ("行人和汽车" if r["label"] == PAIR else ZH[r["label"]]),
                "start": start,
                "end": end,
                "duration": max(0.0, end - start),
                "peak": float(r["peak"]),
                "score": score,
                "is_short": short,
                "video_duration": float(r["video_duration"] or 0.0),
                **urls,
            }
        )

    if sort_by == "score_desc":
        items.sort(key=lambda x: (-x["score"], x["name"], x["start"]))
    elif sort_by == "duration_desc":
        items.sort(key=lambda x: (-x["duration"], -x["score"], x["name"]))
    elif sort_by == "duration_asc":
        items.sort(key=lambda x: (x["duration"], -x["score"], x["name"]))
    else:
        items.sort(key=lambda x: (x["name"], x["id"], x["start"], x["label"]))

    total = len(items)
    short_count = sum(1 for x in items if x["is_short"])
    avg_score = round(sum(x["score"] for x in items) / total, 4) if total else 0.0
    return {
        "valid": True,
        "label": label,
        "total": total,
        "short_count": short_count,
        "avg_score": avg_score,
        "items": items,
    }


def _sse_pack(event: str, data: dict[str, Any]) -> bytes:
    payload = json.dumps(data, ensure_ascii=False)
    return f"event: {event}\ndata: {payload}\n\n".encode("utf-8")


def create_app(home: Path | None = None) -> Starlette:
    """创建 ClipPulse Starlette 应用实例，便于测试与生产托管。"""
    resolved_home = Path(home) if home is not None else Path(
        os.environ.get("VIDEO_SEARCH_HOME", ROOT / ".local")
    )
    dist_dir = ROOT / "frontend" / "dist"

    async def api_health(_request: Request) -> JSONResponse:
        return JSONResponse({"ok": True})

    async def api_summary(_request: Request) -> JSONResponse:
        with closing(connect(resolved_home)) as db:
            return JSONResponse(fetch_library_summary(db))

    async def api_videos(_request: Request) -> JSONResponse:
        with closing(connect(resolved_home)) as db:
            return JSONResponse({"videos": fetch_videos_list(db)})

    async def api_video_cover(request: Request) -> Response:
        video_id = request.path_params["video_id"]
        with closing(connect(resolved_home)) as db:
            row = db.execute(
                """
                SELECT thumb FROM clips
                WHERE video_id = ? AND thumb IS NOT NULL
                ORDER BY score DESC LIMIT 1
                """,
                (video_id,),
            ).fetchone()
        if not row or not row["thumb"]:
            return JSONResponse({"error": "封面不存在"}, status_code=404)
        return Response(
            bytes(row["thumb"]),
            media_type="image/jpeg",
            headers={"Cache-Control": "public, max-age=300"},
        )

    async def api_upload_videos(request: Request) -> JSONResponse:
        form = await request.form()
        try:
            uploads = form.getlist("files")
            if not uploads:
                return JSONResponse({"error": "未收到上传文件"}, status_code=400)

            for item in uploads:
                filename = getattr(item, "filename", None) or ""
                if not filename.lower().endswith(".mp4"):
                    return JSONResponse({"error": f"仅支持 MP4 文件：{filename or '未命名'}"}, status_code=400)

            def import_files():
                imported = []
                with closing(connect(resolved_home)) as db:
                    for item in uploads:
                        key = ingest(db, resolved_home, item.filename, item.file)
                        imported.append({"id": key, "name": Path(item.filename).name})
                    return {"imported": len(imported), "items": imported, "summary": fetch_library_summary(db)}

            return JSONResponse(await asyncio.to_thread(import_files))
        finally:
            await form.close()

    async def api_load_demo(_request: Request) -> JSONResponse:
        demo_files = sorted((ROOT / "demo").glob("*.mp4"))
        if not demo_files:
            return JSONResponse({"error": "未找到内置 KITTI 示例素材"}, status_code=404)
        imported = []
        with closing(connect(resolved_home)) as db:
            for path in demo_files:
                with path.open("rb") as f:
                    key = ingest(db, resolved_home, path.name, f)
                imported.append({"id": key, "name": path.name})
            summary = fetch_library_summary(db)
        return JSONResponse({"imported": len(imported), "items": imported, "summary": summary})

    async def api_index_stream(request: Request) -> Response:
        try:
            body = await request.json()
        except Exception:
            body = {}
        hz = int(body.get("hz", 2))
        misses = int(body.get("misses", 1))
        if hz not in (1, 2, 5) or misses not in (0, 1):
            return JSONResponse({"error": "采样参数超出允许范围"}, status_code=400)

        with closing(connect(resolved_home)) as db:
            videos = db.execute("SELECT * FROM videos ORDER BY name, id").fetchall()
            queue = [
                dict(v)
                for v in videos
                if v["status"] != "已索引" or v["hz"] != hz or v["misses"] != misses or v["error"]
            ]

        async def event_generator():
            t0 = time.perf_counter()
            total = len(queue)
            yield _sse_pack(
                "start",
                {
                    "total": total,
                    "hz": hz,
                    "misses": misses,
                    "items": [{"id": v["id"], "name": v["name"]} for v in queue],
                },
            )
            if total == 0:
                with closing(connect(resolved_home)) as db:
                    summary = fetch_library_summary(db)
                yield _sse_pack(
                    "complete",
                    {"ok_count": 0, "error_count": 0, "elapsed": 0.0, "summary": summary},
                )
                return

            def build_video(key):
                with closing(connect(resolved_home)) as worker_db:
                    build(worker_db, key, net, hz, misses)

            net = await asyncio.to_thread(Detector)
            ok_count = 0
            error_count = 0
            with closing(connect(resolved_home)) as db:
                for idx, v in enumerate(queue):
                    yield _sse_pack(
                        "progress",
                        {
                            "index": idx,
                            "total": total,
                            "id": v["id"],
                            "name": v["name"],
                        },
                    )
                    try:
                        await asyncio.to_thread(build_video, v["id"])
                        ok_count += 1
                        yield _sse_pack(
                            "item_done",
                            {
                                "index": idx,
                                "total": total,
                                "id": v["id"],
                                "name": v["name"],
                                "ok": True,
                                "error": "",
                            },
                        )
                    except Exception as exc:
                        error_count += 1
                        yield _sse_pack(
                            "item_done",
                            {
                                "index": idx,
                                "total": total,
                                "id": v["id"],
                                "name": v["name"],
                                "ok": False,
                                "error": str(exc),
                            },
                        )
                summary = fetch_library_summary(db)
            yield _sse_pack(
                "complete",
                {
                    "ok_count": ok_count,
                    "error_count": error_count,
                    "elapsed": round(time.perf_counter() - t0, 2),
                    "summary": summary,
                },
            )

        return StreamingResponse(
            event_generator(),
            media_type="text/event-stream",
            headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
        )

    async def api_clips(request: Request) -> JSONResponse:
        qp = request.query_params
        q = qp.get("q", "全部")
        video_id = qp.get("video_id", "ALL")
        try:
            min_score = float(qp.get("min_score", "0.25"))
        except ValueError:
            min_score = 0.25
        shot = qp.get("shot", "all")
        sort_by = qp.get("sort", "time")
        with closing(connect(resolved_home)) as db:
            return JSONResponse(
                query_clips(db, q=q, video_id=video_id, min_score=min_score, shot=shot, sort_by=sort_by)
            )

    async def api_video_clips(request: Request) -> JSONResponse:
        video_id = request.path_params["video_id"]
        with closing(connect(resolved_home)) as db:
            video = db.execute("SELECT id, name, duration FROM videos WHERE id = ?", (video_id,)).fetchone()
            if not video:
                return JSONResponse({"error": "视频不存在"}, status_code=404)
            rows = db.execute(
                """
                SELECT video_id, label, start, end, score, peak
                FROM clips
                WHERE video_id = ?
                ORDER BY start, label
                """,
                (video_id,),
            ).fetchall()
        clips = []
        for r in rows:
            start = float(r["start"])
            end = float(r["end"])
            urls = _build_clip_urls(video_id, r["label"], start)
            clips.append(
                {
                    "key": _clip_key(video_id, r["label"], start),
                    "id": video_id,
                    "name": video["name"],
                    "label": r["label"],
                    "label_zh": ("行人和汽车" if r["label"] == PAIR else ZH[r["label"]]),
                    "start": start,
                    "end": end,
                    "duration": max(0.0, end - start),
                    "peak": float(r["peak"]),
                    "score": float(r["score"]),
                    "is_short": is_short_shot(start, end),
                    **urls,
                }
            )
        return JSONResponse(
            {
                "video_id": video["id"],
                "name": video["name"],
                "duration": float(video["duration"] or 0.0),
                "clips": clips,
            }
        )

    async def api_thumb(request: Request) -> Response:
        video_id = request.path_params["video_id"]
        label = request.path_params["label"]
        try:
            start = float(request.path_params["start"])
        except ValueError:
            return JSONResponse({"error": "起始时间参数无效"}, status_code=400)
        with closing(connect(resolved_home)) as db:
            row = db.execute(
                """
                SELECT thumb FROM clips
                WHERE video_id = ? AND label = ? AND ABS(start - ?) < 1e-4
                LIMIT 1
                """,
                (video_id, label, start),
            ).fetchone()
        if not row or not row["thumb"]:
            return JSONResponse({"error": "缩略图不存在"}, status_code=404)
        return Response(
            bytes(row["thumb"]),
            media_type="image/jpeg",
            headers={"Cache-Control": "public, max-age=3600"},
        )

    async def api_media_excerpt(request: Request) -> Response:
        qp = request.query_params
        video_id = qp.get("video_id", "")
        label = qp.get("label", "")
        try:
            start = float(qp.get("start", ""))
        except ValueError:
            return JSONResponse({"error": "缺少或无效的 start 参数"}, status_code=400)
        download = qp.get("download", "0") == "1"

        with closing(connect(resolved_home)) as db:
            row = db.execute(
                """
                SELECT v.id, v.name, v.path, c.label, c.start, c.end
                FROM clips c JOIN videos v ON v.id = c.video_id
                WHERE c.video_id = ? AND c.label = ? AND ABS(c.start - ?) < 1e-4
                LIMIT 1
                """,
                (video_id, label, start),
            ).fetchone()
        if not row:
            return JSONResponse({"error": "未找到对应片段"}, status_code=404)
        hit = dict(row)
        if download or qp.get("clean") == "1":
            clip_path = await asyncio.to_thread(excerpt, resolved_home, hit)
        else:
            clip_path = await asyncio.to_thread(marked_video, resolved_home, hit, qp.get("context") == "1")
        stem = Path(hit["name"]).stem
        export_name = f"{stem}_{hit['label']}_{hit['start']:.2f}s-{hit['end']:.2f}s.mp4"
        if download:
            return FileResponse(path=str(clip_path), media_type="video/mp4", filename=export_name)
        return FileResponse(path=str(clip_path), media_type="video/mp4")

    async def api_media_original(request: Request) -> Response:
        video_id = request.path_params["video_id"]
        with closing(connect(resolved_home)) as db:
            row = db.execute("SELECT path FROM videos WHERE id = ?", (video_id,)).fetchone()
        if not row or not Path(row["path"]).exists():
            return JSONResponse({"error": "原视频不存在"}, status_code=404)
        return FileResponse(path=row["path"], media_type="video/mp4")

    async def spa_fallback(request: Request) -> Response:
        index_html = dist_dir / "index.html"
        if index_html.exists():
            return FileResponse(str(index_html))
        return HTMLResponse(
            "<h2>ClipPulse 前端尚未构建</h2>"
            "<p>请在 <code>frontend/</code> 目录执行 <code>npm run build</code>，或启动 Vite 开发服务器。</p>",
            status_code=503,
        )

    async def api_labels(request: Request) -> JSONResponse:
        return JSONResponse({"labels": ZH, "combinations": {PAIR: ["person", "car"]}})

    routes: list[Route | Mount] = [
        Route("/api/labels", api_labels),
        Route("/api/health", api_health),
        Route("/api/summary", api_summary),
        Route("/api/videos", api_videos),
        Route("/api/videos/upload", api_upload_videos, methods=["POST"]),
        Route("/api/videos/demo", api_load_demo, methods=["POST"]),
        Route("/api/videos/{video_id}/cover", api_video_cover),
        Route("/api/videos/{video_id}/clips", api_video_clips),
        Route("/api/index/stream", api_index_stream, methods=["POST"]),
        Route("/api/clips", api_clips),
        Route("/api/thumbs/{video_id}/{label}/{start}", api_thumb),
        Route("/api/media/excerpt", api_media_excerpt),
        Route("/api/media/original/{video_id}", api_media_original),
    ]

    assets_dir = dist_dir / "assets"
    if assets_dir.exists():
        routes.append(Mount("/assets", app=StaticFiles(directory=str(assets_dir)), name="assets"))

    routes.append(Route("/", spa_fallback))
    routes.append(Route("/{path:path}", spa_fallback))

    app = Starlette(routes=routes)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
        allow_methods=["*"],
        allow_headers=["*"],
    )
    return app


app = create_app()


def main() -> None:
    parser = argparse.ArgumentParser(description="ClipPulse Web 服务启动器")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8000)
    args = parser.parse_args()
    uvicorn.run(app, host=args.host, port=args.port, log_level="info")


if __name__ == "__main__":
    main()
