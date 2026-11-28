"""前端数据辅助模块与双轨时间轴渲染器的单元测试。"""
import io
import tempfile
import unittest
from unittest.mock import patch

from storage import build, connect, ingest
from ui.data import (
    clip_unique_key,
    fetch_hits,
    fetch_library_summary,
    fetch_video_all_clips,
    fetch_videos_with_counts,
    filter_and_sort_hits,
    format_duration,
    format_timecode,
    is_short_shot,
    parse_label_query,
)
from ui.timeline import render_timeline_html


class UIHelpersTests(unittest.TestCase):
    def test_parse_label_query(self):
        self.assertEqual(parse_label_query(""), (None, True))
        self.assertEqual(parse_label_query("全部"), (None, True))
        self.assertEqual(parse_label_query(" ALL "), (None, True))
        self.assertEqual(parse_label_query("行人"), ("person", True))
        self.assertEqual(parse_label_query("Person"), ("person", True))
        self.assertEqual(parse_label_query("汽车"), ("car", True))
        self.assertEqual(parse_label_query("轿车"), ("car", True))
        self.assertEqual(parse_label_query("CAR"), ("car", True))
        self.assertEqual(parse_label_query("未知物体"), (None, False))

    def test_format_timecode_and_duration(self):
        self.assertEqual(format_timecode(-1.2), "00:00.00")
        self.assertEqual(format_timecode(0), "00:00.00")
        self.assertEqual(format_timecode(1.2), "00:01.20")
        self.assertEqual(format_timecode(65.432), "01:05.43")
        self.assertEqual(format_timecode(3661.5), "01:01:01.50")

        self.assertEqual(format_duration(0.2), "0.20s")
        self.assertEqual(format_duration(12.34), "12.3s")
        self.assertEqual(format_duration(84), "1m 24s")

    def test_is_short_shot_boundary(self):
        self.assertTrue(is_short_shot(0.0, 0.2))
        self.assertTrue(is_short_shot(1.0, 3.0))
        self.assertFalse(is_short_shot(1.0, 3.05))

    def test_filter_and_sort_hits(self):
        hits = [
            {"id": "v2", "name": "b.mp4", "label": "car", "start": 1.0, "end": 4.0, "score": 0.72},
            {"id": "v1", "name": "a.mp4", "label": "person", "start": 2.0, "end": 2.6, "score": 0.91},
            {"id": "v1", "name": "a.mp4", "label": "car", "start": 0.5, "end": 3.5, "score": 0.60},
        ]
        self.assertEqual(
            [clip_unique_key(x) for x in filter_and_sort_hits(hits, video_id="v1")],
            ["v1|car|0.500000", "v1|person|2.000000"],
        )
        self.assertEqual(
            len(filter_and_sort_hits(hits, min_score=0.75)),
            1,
        )
        self.assertEqual(
            [x["label"] for x in filter_and_sort_hits(hits, shot_filter="short")],
            ["person"],
        )
        self.assertEqual(
            [x["score"] for x in filter_and_sort_hits(hits, sort_by="score_desc")],
            [0.91, 0.72, 0.60],
        )
        self.assertEqual(
            [round(x["end"] - x["start"], 4) for x in filter_and_sort_hits(hits, sort_by="duration_asc")],
            [0.6, 3.0, 3.0],
        )

    def test_database_queries(self):
        with tempfile.TemporaryDirectory() as tmp:
            db = connect(tmp)
            try:
                k1 = ingest(db, tmp, "a.mp4", io.BytesIO(b"video-a"))
                k2 = ingest(db, tmp, "b.mp4", io.BytesIO(b"video-b"))

                def fake_scan(path, detector, hz, consume, *, on_cut):
                    consume((0.0, [("person", 0.88, (0, 0, 10, 10))], b"thumb-p"))
                    consume((0.5, [("car", 0.92, (0, 0, 20, 20))], b"thumb-c"))
                    return 3.0

                with patch("storage.scan_video", side_effect=fake_scan):
                    build(db, k1, None, 2, 1)

                summary = fetch_library_summary(db)
                self.assertEqual(summary["total_videos"], 2)
                self.assertEqual(summary["indexed_videos"], 1)
                self.assertEqual(summary["pending_videos"], 1)
                self.assertEqual(summary["total_clips"], 2)
                self.assertEqual(summary["person_clips"], 1)
                self.assertEqual(summary["car_clips"], 1)

                videos = {v["id"]: v for v in fetch_videos_with_counts(db)}
                self.assertEqual(videos[k1]["person_count"], 1)
                self.assertEqual(videos[k1]["car_count"], 1)
                self.assertEqual(videos[k1]["cover_thumb"], b"thumb-c")
                self.assertIsNone(videos[k2]["cover_thumb"])

                all_hits = fetch_hits(db, None)
                self.assertEqual(len(all_hits), 2)
                self.assertEqual(all_hits[0]["video_duration"], 3.0)

                timeline_clips = fetch_video_all_clips(db, k1)
                self.assertEqual(len(timeline_clips), 2)
            finally:
                db.close()

    def test_render_timeline_html(self):
        clips = [
            {"label": "person", "start": 0.2, "end": 0.4, "score": 0.85, "peak": 0.2},
            {"label": "car", "start": 1.0, "end": 3.5, "score": 0.90, "peak": 2.0},
        ]
        html_out = render_timeline_html(5.0, clips, active_hit=clips[0])
        self.assertIn("<svg", html_out)
        self.assertIn("行人", html_out)
        self.assertIn("汽车", html_out)
        self.assertIn("#F59E0B", html_out)

        # 空片段与特殊字符容错
        empty_html = render_timeline_html(0.0, [], active_hit=None)
        self.assertIn("<svg", empty_html)
        xss_clips = [{"label": "person", "start": 0.0, "end": 0.5, "score": 0.9, "peak": 0.1}]
        safe_html = render_timeline_html(1.0, xss_clips, active_hit=xss_clips[0])
        self.assertNotIn("<script>", safe_html)


if __name__ == "__main__":
    unittest.main()
