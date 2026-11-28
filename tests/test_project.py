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

    def test_import_rebuild_and_failure(self):
        with tempfile.TemporaryDirectory() as tmp:
            db = connect(tmp)
            try:
                key = ingest(db,tmp,"same.mp4",io.BytesIO(b"one"))
                self.assertEqual(key,ingest(db,tmp,"changed-name.mp4",io.BytesIO(b"one")))
                self.assertNotEqual(key,ingest(db,tmp,"same.mp4",io.BytesIO(b"two")))
                with patch("storage.analyze",return_value=([sample(0)],0.5)):
                    build(db,key,None,2,1)
                    build(db,key,None,2,1)
                self.assertEqual(len(search(db,"person")),1)
                with patch("storage.analyze",side_effect=ValueError("decode")):
                    with self.assertRaises(ValueError):
                        build(db,key,None,5,1)
                self.assertEqual(len(search(db,"person")),1)
                self.assertFalse(search(db,"car"))
            finally:
                db.close()

