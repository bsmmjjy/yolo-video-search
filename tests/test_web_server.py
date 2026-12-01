"""web_server.py 接口适配层的单元测试（不依赖外部 HTTP 测试库）。"""
import asyncio
import io
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from storage import build, connect, ingest
from web_server import create_app, is_short_shot, parse_label_query, query_clips


async def _call_asgi(
    app,
    method: str,
    path: str,
    *,
    query_string: str = "",
    body: bytes = b"",
    headers: list[tuple[bytes, bytes]] | None = None,
):
    scope = {
        "type": "http",
        "asgi": {"version": "3.0", "spec_version": "2.4"},
        "http_version": "1.1",
        "method": method,
        "scheme": "http",
        "path": path,
        "raw_path": path.encode("ascii"),
        "query_string": query_string.encode("utf-8"),
        "headers": headers or [],
        "client": ("127.0.0.1", 12345),
        "server": ("127.0.0.1", 8000),
    }
    sent = False
    status_code = 500
    resp_headers = []
    chunks = []

    async def receive():
        nonlocal sent
        if not sent:
            sent = True
            return {"type": "http.request", "body": body, "more_body": False}
        return {"type": "http.disconnect"}

    async def send(message):
        nonlocal status_code, resp_headers
        if message["type"] == "http.response.start":
            status_code = message["status"]
            resp_headers = message.get("headers", [])
        elif message["type"] == "http.response.body":
            chunks.append(message.get("body", b""))

    await app(scope, receive, send)
    return status_code, dict(resp_headers), b"".join(chunks)


class WebServerTests(unittest.TestCase):
    def test_label_query_and_short_shot(self):
        self.assertEqual(parse_label_query(""), (None, True))
        self.assertEqual(parse_label_query("全部"), (None, True))
        self.assertEqual(parse_label_query("行人"), ("person", True))
        self.assertEqual(parse_label_query("CAR"), ("car", True))
        self.assertEqual(parse_label_query("恐龙"), (None, False))

        self.assertTrue(is_short_shot(0.0, 0.2))
        self.assertTrue(is_short_shot(1.0, 3.0))
        self.assertFalse(is_short_shot(1.0, 3.1))

    def test_group_alias_and_curated_topic(self):
        self.assertEqual(parse_label_query("我想找有狗狗和人同框的镜头"), ("person+dog", True))
        self.assertEqual(parse_label_query("猫和马同时出现"), (None, False))
        with tempfile.TemporaryDirectory() as home:
            db = connect(home)
            try:
                source = ingest(db,home,"animals.mp4",io.BytesIO(b"test"))
                other = ingest(db,home,"drift-turn.mp4",io.BytesIO(b"other"))
                with db:
                    db.executemany("INSERT INTO clips VALUES(?,?,?,?,?,?,?)", [
                        (source,"dog",0,1,.9,0,None),(other,"car",0,1,.9,0,None)])
                    db.execute("INSERT INTO video_topics VALUES(?,?)",(source,"汽车漂移"))
                self.assertEqual([x["label"] for x in query_clips(db,q="动物")["items"]], ["dog"])
                self.assertEqual([x["id"] for x in query_clips(db,q="漂移")["items"]], [source])
                self.assertEqual(query_clips(db,q="漂移",video_id=other)["total"],0)
            finally:
                db.close()

    def test_joint_search_requires_same_frame_and_splits_on_missing_class(self):
        people = ("person", .90, (0, 0, 10, 20))
        car = ("car", .80, (20, 5, 40, 15))
        with tempfile.TemporaryDirectory() as home:
            db = connect(home)
            try:
                key = ingest(db, home, "joint.mp4", io.BytesIO(b"joint"))
                def scan(path, net, hz, consume, **kwargs):
                    for i, hits in enumerate(([people], [car], [people,car], [people], [people,car])):
                        consume((i/2, hits, b"thumb"))
                    return 2.5
                with patch("storage.scan_video", side_effect=scan):
                    build(db, key, None, 2, 1)
                rows = db.execute("SELECT start,end,score FROM clips WHERE label='person+car' ORDER BY start")
                self.assertEqual([tuple(r) for r in rows], [(1,1.5,.8), (2,2.5,.8)])
                for q in ("行人和汽车同时出现的片段", "车与人同框", "person and car", "car+person"):
                    self.assertEqual(parse_label_query(q), ("person+car", True))
                self.assertEqual(parse_label_query("书包"), ("backpack", True))
            finally:
                db.close()

    def test_uploaded_video_builds_and_streams_completion(self):
        with tempfile.TemporaryDirectory() as tmp:
            app = create_app(Path(tmp))
            payload = (b'--abc\r\nContent-Disposition: form-data; name="files"; filename="street.mp4"'
                       b'\r\nContent-Type: video/mp4\r\n\r\nvideo\r\n--abc--\r\n')
            status, _, body = asyncio.run(_call_asgi(
                app, "POST", "/api/videos/upload", body=payload,
                headers=[(b"content-type", b"multipart/form-data; boundary=abc")]))
            self.assertEqual(status, 200)
            self.assertEqual(json.loads(body)["imported"], 1)
            def scan(path, detector, hz, consume, **kwargs):
                consume((0.0, [("person", .9, (0, 0, 10, 20))], b"thumb"))
                return .5

            with patch("storage.scan_video", side_effect=scan), patch("web_server.Detector"):
                for expected in (1, 0):
                    status, _, body = asyncio.run(_call_asgi(
                        app, "POST", "/api/index/stream", body=b'{"hz":2,"misses":1}'))
                    self.assertEqual(status, 200)
                    events = [line[7:] for line in body.decode().splitlines() if line.startswith("event: ")]
                    self.assertEqual(events, ["start", "progress", "item_done", "complete"] if expected
                                     else ["start", "complete"])
                    result = json.loads(body.decode().strip().splitlines()[-1][6:])
                    self.assertEqual((result["ok_count"], result["error_count"]), (expected, 0))
                    self.assertEqual(result["summary"]["person_clips"], 1)

    def test_api_endpoints_and_filters(self):
        with tempfile.TemporaryDirectory() as tmp:
            home = Path(tmp)
            db = connect(home)
            try:
                k1 = ingest(db, home, "clip_a.mp4", io.BytesIO(b"video-a"))
                k2 = ingest(db, home, "clip_b.mp4", io.BytesIO(b"video-b"))

                def fake_scan(path, detector, hz, consume, *, on_cut, street_layout=False):
                    consume((0.0, [("person", 0.90, (0, 0, 10, 10))], b"jpeg-p"))
                    consume((0.5, [("car", 0.70, (0, 0, 20, 20))], b"jpeg-c"))
                    return 3.0

                with patch("storage.scan_video", side_effect=fake_scan):
                    build(db, k1, None, 2, 1)
            finally:
                db.close()

            app = create_app(home)

            code, _, body = asyncio.run(_call_asgi(app, "GET", "/api/health"))
            self.assertEqual(code, 200)
            self.assertEqual(json.loads(body), {"ok": True})

            code, _, body = asyncio.run(_call_asgi(app, "GET", "/api/summary"))
            self.assertEqual(code, 200)
            summary = json.loads(body)
            self.assertEqual(summary["total_videos"], 2)
            self.assertEqual(summary["indexed_videos"], 1)
            self.assertEqual(summary["total_clips"], 2)

            code, _, body = asyncio.run(_call_asgi(app, "GET", "/api/videos"))
            self.assertEqual(code, 200)
            videos = {v["id"]: v for v in json.loads(body)["videos"]}
            self.assertEqual(videos[k1]["person_count"], 1)
            self.assertEqual(videos[k1]["car_count"], 1)
            self.assertIsNotNone(videos[k1]["cover_url"])
            self.assertIsNone(videos[k2]["cover_url"])

            # 查询全部 + 按置信度排序
            code, _, body = asyncio.run(
                _call_asgi(app, "GET", "/api/clips", query_string="q=%E5%85%A8%E9%83%A8&sort=score_desc")
            )
            self.assertEqual(code, 200)
            clips = json.loads(body)
            self.assertTrue(clips["valid"])
            self.assertEqual(clips["total"], 2)
            self.assertEqual(clips["items"][0]["label"], "person")

            # 非法关键词
            code, _, body = asyncio.run(
                _call_asgi(app, "GET", "/api/clips", query_string="q=unknown")
            )
            self.assertEqual(code, 200)
            self.assertFalse(json.loads(body)["valid"])

            # 单视频时间轴接口与不存在的 404
            code, _, body = asyncio.run(_call_asgi(app, "GET", f"/api/videos/{k1}/clips"))
            self.assertEqual(code, 200)
            self.assertEqual(len(json.loads(body)["clips"]), 2)

            code, _, _ = asyncio.run(_call_asgi(app, "GET", "/api/videos/missing/clips"))
            self.assertEqual(code, 404)

            # 缩略图接口
            code, headers, body = asyncio.run(
                _call_asgi(app, "GET", f"/api/thumbs/{k1}/person/0.000000")
            )
            self.assertEqual(code, 200)
            self.assertEqual(headers.get(b"content-type"), b"image/jpeg")
            self.assertEqual(body, b"jpeg-p")

            # multipart 上传非 mp4 拦截
            boundary = "----TestBoundary"
            payload = (
                f"--{boundary}\r\n"
                f'Content-Disposition: form-data; name="files"; filename="bad.txt"\r\n'
                f"Content-Type: text/plain\r\n\r\nhello\r\n--{boundary}--\r\n"
            ).encode("utf-8")
            code, _, _ = asyncio.run(
                _call_asgi(
                    app,
                    "POST",
                    "/api/videos/upload",
                    body=payload,
                    headers=[(b"content-type", f"multipart/form-data; boundary={boundary}".encode("ascii"))],
                )
            )
            self.assertEqual(code, 400)


if __name__ == "__main__":
    unittest.main()
