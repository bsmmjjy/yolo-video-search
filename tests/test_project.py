import io
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from evaluate import metrics
from indexer import segments
from storage import build, connect, ingest, search


def sample(t, hit=True):
    return (t, [("person",0.9,(0,0,10,10))] if hit else [], b"jpeg")


class ProjectTests(unittest.TestCase):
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
                def scan(path, detector, hz, consume):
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

