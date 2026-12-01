import io
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
import cv2
import numpy as np

from evaluate import metrics
from detector import Detector, RoadsideDetector, scan_video
from selective_probe import selective_records
from indexer import ShotSegments, segments
from storage import build, connect, ingest, pedestrian_gap_records, search


def sample(t, hit=True):
    return (t, [("person",0.9,(0,0,10,10))] if hit else [], b"jpeg")


class ProjectTests(unittest.TestCase):
    def test_target_prefilter_preserves_other_classes_and_weak_person_hints(self):
        detector = Detector.__new__(Detector)
        detector.input_size = (64, 64)
        rows = np.zeros((4, 85), dtype=np.float32)
        rows[:, :4] = [(8, 8, 4, 4), (20, 20, 4, 4), (30, 30, 4, 4), (40, 40, 4, 4)]
        rows[0, 4] = .75                          # person
        rows[1, [4, 16]] = [.75, .90]             # unindexed parking meter beats person
        rows[2, [4, 6]] = [.30, .80]             # car beats person
        rows[3, [4, 84]] = [.10, .75]            # hint only
        with patch.object(detector, "net", create=True) as net:
            net.forward.return_value = rows.T[None]
            hits = detector.predict(np.zeros((64, 64, 3), dtype=np.uint8))
            self.assertEqual([(label, box) for label, _, box in hits],
                             [("person", (6, 6, 10, 10)), ("car", (28, 28, 32, 32))])
            self.assertEqual(detector.person_hints, [(.75, (38, 38, 42, 42))])
            self.assertEqual(detector.predict(np.zeros((64, 64, 3), dtype=np.uint8), .95), [])

    def test_street_layout_maps_views_and_runs_model_once(self):
        detector = Detector.__new__(Detector)
        detections = [
            ("person", .82, (320, 60, 340, 100)),       # top zoom strip
            ("person", .56, (176, 311, 187, 333)),      # same person in full view
            ("car", .88, (30, 234, 60, 264)),           # full view
            ("car", .91, (32, 61, 75, 99)),             # zoom cars are ignored
            ("person", .42, (30, 500, 50, 520)),        # weak zoom evidence
        ]
        with patch.object(detector, "predict", return_value=detections) as forward:
            result = detector.predict_street(np.zeros((288, 960, 3), dtype=np.uint8))
        forward.assert_called_once()
        self.assertEqual(forward.call_args.args[0].shape, (640, 640, 3))
        self.assertCountEqual(result, [("person", .82, (264, 130, 280, 163)),
                                       ("car", .88, (45, 15, 90, 60))])

    def test_roadside_strips_preserve_coordinates_and_classes(self):
        detector = RoadsideDetector.__new__(RoadsideDetector)
        # 960x540 -> full view 448x252, three 640x121 strips beginning at y=260.
        hits = [("person", .8, (0, 260, 64, 320)),
                ("person", .7, (146, 96, 157, 110)),
                ("car", .9, (0, 389, 64, 449)),
                ("car", .8, (0, 0, 112, 126)),
                ("person", .35, (250, 390, 300, 420))]
        with patch.object(Detector, "predict", return_value=hits) as forward:
            result = detector.predict(np.zeros((540, 960, 3), dtype=np.uint8))
        forward.assert_called_once()
        self.assertEqual(forward.call_args.args[0].shape, (640, 640, 3))
        self.assertCountEqual(result, [("person", .8, (0, 206, 33, 237)),
                                       ("person", .7, (312, 205, 336, 235)),
                                       ("car", .8, (0, 0, 240, 270))])

    def test_person_onset_estimate_uses_previous_observation(self):
        box = (0, 0, 10, 10)
        builder = ShotSegments(1, 0, estimate_person_start=True)
        builder.add((0, [], None))
        builder.add((1, [("car", .8, box), ("person", .8, box)], b"peak"))
        segments_by_label = {s["label"]:s for s in builder.finish(3)}
        self.assertEqual(segments_by_label["person"]["start"], .75)
        self.assertEqual(segments_by_label["person"]["peak"], 1)
        self.assertEqual(segments_by_label["car"]["start"], 1)

    def test_pedestrian_midpoints_use_actual_sample_times(self):
        builder = ShotSegments(2, 1, midpoint_people=True)
        box = (0, 0, 8, 20)
        for t, hits in [(0, []), (.6, [("person", .8, box), ("car", .8, box)]),
                        (1.0, []), (1.6, [])]:
            builder.add((t, hits, b"frame"))
        results = {r["label"]: r for r in builder.finish(2)}
        self.assertAlmostEqual(results["person"]["start"], .3)
        self.assertAlmostEqual(results["person"]["end"], .8)
        self.assertEqual(results["person"]["peak"], .6)
        self.assertEqual((results["car"]["start"], results["car"]["end"]), (.6, 1.0))

    def test_selective_probe_uses_a_neighbor_and_keeps_verified_thumbnail(self):
        frame = np.zeros((100, 200, 3), dtype=np.uint8)
        hint = (.8, (80,30,90,50))
        samples = [(0, []), (.5, []), (1, [hint]), (1.5, []), (2, [])]
        # For this box the crop begins at (35, 0).
        class Probe:
            def predict(self, crop, confidence):
                self.shape = crop.shape
                return [("person", .9, (45,30,55,50))]

        def scan(path, verifier, hz, consume, *, confidence, phase, include_time):
            for t in (.25,.75,1.25,1.75):
                hits = verifier.predict(frame, confidence) if include_time(t) else []
                consume((t,hits,b"verified" if hits else None))

        model = Probe()
        with patch("selective_probe.scan_video", side_effect=scan):
            found = selective_records("demo", model, [], 2, [], samples)
            self.assertEqual(len(found), 1)
            self.assertEqual(found[0]["thumb"], b"verified")
            self.assertEqual(found[0]["score"], .9)
            self.assertLess(model.shape[1], frame.shape[1])
            self.assertEqual(selective_records("demo", model, [dict(label="person",start=.6,end=1.4)], 2, [], samples), [])
        with patch("selective_probe.scan_video") as run:
            self.assertEqual(selective_records("demo", model, [], 2, [], [(0,[])]), [])
            run.assert_not_called()

    def test_probe_respects_existing_people_and_cuts(self):
        box = (4, 8, 20, 60)
        checked = []

        def scan(path, detector, hz, consume, *, confidence, phase, include_time):
            self.assertEqual((hz, phase, confidence), (2, .25, .35))
            for t in (.25, .75, 1.25, 1.75, 2.25, 2.75, 3.25, 3.75, 4.25):
                hits = []
                if include_time(t):
                    checked.append(t)
                    if t in (.75, 1.75, 2.75, 3.75):
                        hits = [("person", .94, box)]
                consume((t, hits, b"jpeg"))

        original = [dict(label="person", start=1.5, end=2)]
        with patch("storage.scan_video", side_effect=scan):
            added = pedestrian_gap_records("video", None, original, 4.5, [2.8])
        self.assertNotIn(1.75, checked)
        self.assertEqual([(r["start"], r["end"]) for r in added], [(.5, 1.0), (3.5, 4.0)])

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
                def scan(path, detector, hz, consume, *, on_cut, street_layout):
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
