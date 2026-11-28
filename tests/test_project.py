import io
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
import cv2
import numpy as np

from evaluate import metrics
from detector import scan_video
from pedestrian import PedestrianProbe, earlier_person
from indexer import ShotSegments, segments
from storage import build, connect, ingest, search


def sample(t, hit=True):
    return (t, [("person",0.9,(0,0,10,10))] if hit else [], b"jpeg")


class ProjectTests(unittest.TestCase):
    def test_temporal_probe_requires_matching_current_and_prior_boxes(self):
        frame = np.zeros((100, 200, 3), dtype=np.uint8)
        hit = ("person", .47, (95, 45, 105, 55))
        class Zoom:
            calls = 0
            def predict(self, pair, confidence):
                self.calls += 1
                return [("person", .62, (293, 133, 347, 187)),
                        ("person", .63, (293, 453, 347, 507))]
        net = Zoom()
        probe = PedestrianProbe(1)
        probe.remember(3.6, frame, 4)
        support = probe.check(4, frame, [hit], net)
        self.assertAlmostEqual(support[0], 3.6)
        self.assertEqual(support[2][2], hit[2])
        probe.check(5, frame, [], net)
        probe.remember(5.6, frame, 6)
        self.assertIsNone(probe.check(6, frame, [hit], net))
        self.assertEqual(net.calls, 1)
        probe.remember(9.6, frame, 10)
        probe.cut(9.8)
        self.assertIsNone(probe.check(10, frame, [hit], net))
        self.assertEqual(net.calls, 1)

    def test_pedestrian_support_does_not_split_a_car_segment(self):
        builder = ShotSegments(1, 0)
        box = (5, 5, 15, 25)
        builder.add((3, [("car", .8, box)], b"car"))
        builder.support_person(3.6, [("person", .62, box)], b"earlier")
        builder.add((4, [("car", .8, box), ("person", .47, box)], b"both"))
        result = {r["label"]: r for r in builder.finish(5)}
        self.assertEqual((result["car"]["start"], result["car"]["end"]), (3, 5))
        self.assertEqual(result["person"]["start"], 3.6)

    def test_zoom_of_neighbouring_person_does_not_confirm_the_candidate(self):
        frame = np.zeros((100, 200, 3), dtype=np.uint8)
        class Neighbour:
            def predict(self, pair, confidence):
                return [("person", .8, (293, 133, 347, 187)),
                        ("person", .9, (10, 453, 64, 507))]
        self.assertIsNone(earlier_person(Neighbour(), frame, frame, (95, 45, 105, 55)))

    def test_hard_cut_between_regular_samples(self):
        # At 1 Hz neither regular sample sees the white shot at 0.4–0.6 s.
        with tempfile.TemporaryDirectory() as tmp:
            video = Path(tmp) / "cut.avi"
            writer = cv2.VideoWriter(str(video), cv2.VideoWriter_fourcc(*"MJPG"), 5, (64, 48))
            for level in [0, 0, 255, 0, 0, 0]:
                writer.write(np.full((48, 64, 3), level, dtype=np.uint8))
            writer.release()
            class BrightFrame:
                def predict(self, frame, confidence):
                    return [("car", .8, (0, 0, 20, 20))] if frame.mean() > 128 else []
            builder = ShotSegments(1, 0)
            duration = scan_video(video, BrightFrame(), 1, builder.add, on_cut=builder.cut)
            result = builder.finish(duration)
            self.assertEqual(len(result), 1)
            self.assertAlmostEqual(result[0]["start"], .4)
            self.assertAlmostEqual(result[0]["end"], .6)

    def test_target_remains_visible_across_cut(self):
        builder = ShotSegments(1, 0)
        builder.add(sample(0))
        builder.cut(.4)
        builder.add(sample(.4))
        result = builder.finish(.8)
        self.assertEqual([(s["start"], s["end"]) for s in result], [(0, .8)])

    def test_short_shot_needs_temporal_support_or_a_strong_single_hit(self):
        box = (0, 0, 20, 20)
        builder = ShotSegments(1, 0)
        builder.cut(.4)
        builder.add((.4, [("car", .55, box), ("person", .45, box)], b"first"))
        builder.add((.6, [("person", .42, box)], b"second"))
        result = builder.finish(.8)
        self.assertEqual([(s["label"], s["start"], s["end"]) for s in result],
                         [("person", .4, .8)])

    def test_gap_and_half_open_end(self):
        frames = [sample(0),sample(.5,False),sample(1),sample(1.5,False),sample(2,False),sample(2.5)]
        for misses,expected in [(0,[(0,.5),(1,1.5),(2.5,2.8)]),(1,[(0,1.5),(2.5,2.8)])]:
            result = segments(frames,2.8,2,misses)
            self.assertEqual([(s["start"],s["end"]) for s in result],expected)

    def test_one_to_one(self):
        clip = dict(video="v",label="car",start=0,end=2)
        self.assertEqual(metrics([clip,clip],[clip])["precision"],0.5)
        self.assertEqual(metrics([],[])["matched"],0)

    def test_each_class_keeps_its_own_peak(self):
        box = (0, 0, 10, 10)
        frames = [(0, [("person", .8, box), ("car", .6, box)], b"first"),
                  (.5, [("person", .7, box), ("car", .9, box)], b"second")]
        result = {s["label"]: s for s in segments(frames, .8, 2)}
        self.assertEqual(result["car"]["thumb"], b"second")
        self.assertEqual(result["person"]["thumb"], b"first")
        self.assertEqual(result["car"]["end"], .8)

    def test_weak_singleton_requires_another_sample(self):
        box = (0, 0, 10, 10)
        frames = [(0, [("car", .4, box), ("car", .45, box), ("person", .5, box)], b"a")]
        result = segments(frames, .5, 2)
        self.assertEqual([s["label"] for s in result], ["person"])
        frames.append((.5, [("car", .3, box)], b"b"))
        result = segments(frames, 1, 2)
        self.assertEqual([s["label"] for s in result], ["car", "person"])

    def test_import_rebuild_and_failure(self):
        with tempfile.TemporaryDirectory() as tmp:
            db = connect(tmp)
            try:
                key = ingest(db,tmp,"same.mp4",io.BytesIO(b"one"))
                self.assertEqual(key,ingest(db,tmp,"changed-name.mp4",io.BytesIO(b"one")))
                self.assertNotEqual(key,ingest(db,tmp,"same.mp4",io.BytesIO(b"two")))
                def scan(path, detector, hz, consume, *, on_cut, on_person_support):
                    consume(sample(0))
                    return 0.5
                with patch("storage.scan_video",side_effect=scan):
                    build(db,key,None,2,1)
                    build(db,key,None,2,1)
                self.assertEqual(len(search(db,"person")),1)
                with patch("storage.scan_video",side_effect=ValueError("decode")):
                    with self.assertRaises(ValueError):
                        build(db,key,None,5,1)
                self.assertEqual(len(search(db,"person")),1)
                self.assertFalse(search(db,"car"))
            finally:
                db.close()
