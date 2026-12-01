import hashlib
import os
import sqlite3
import tempfile
from pathlib import Path

from detector import scan_video
from vocabulary import PAIRS
from indexer import SegmentBuilder, ShotSegments
from selective_probe import selective_records

ROOT = Path(__file__).resolve().parent


def connect(home):
    home = Path(home)
    home.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(home / "index.sqlite", timeout=30)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys=ON")
    db.executescript("""
       CREATE TABLE IF NOT EXISTS videos(
         id TEXT PRIMARY KEY, name TEXT NOT NULL, path TEXT NOT NULL, status TEXT NOT NULL,
         duration REAL DEFAULT 0, hz INTEGER, misses INTEGER, error TEXT DEFAULT '');
       CREATE TABLE IF NOT EXISTS clips(
         video_id TEXT REFERENCES videos(id), label TEXT, start REAL, end REAL,
         score REAL, peak REAL, thumb BLOB, PRIMARY KEY(video_id,label,start));
       CREATE TABLE IF NOT EXISTS video_topics(
         video_id TEXT REFERENCES videos(id), topic TEXT, PRIMARY KEY(video_id,topic));
       CREATE INDEX IF NOT EXISTS by_label ON clips(label,video_id,start);
    """)
    # Keep old results searchable while the new segment rule awaits a rebuild.
    version = db.execute("PRAGMA user_version").fetchone()[0]
    if version < 7:
        with db:
            db.execute("UPDATE videos SET status='待更新' WHERE hz IS NOT NULL")
            db.execute("PRAGMA user_version=7")
    return db


def ingest(db, home, name, stream):
    folder = Path(home) / "media"
    folder.mkdir(parents=True, exist_ok=True)
    digest = hashlib.sha256()
    with tempfile.NamedTemporaryFile(dir=folder, delete=False) as f:
        temp = Path(f.name)
        try:
            while chunk := stream.read(1024 * 1024):
                f.write(chunk)
                digest.update(chunk)
        except BaseException:
            f.close()
            temp.unlink(missing_ok=True)
            raise
    key = digest.hexdigest()
    dest = folder / (key + ".mp4")
    try:
        if not dest.exists():
            os.replace(temp, dest)
        with db:
            db.execute("INSERT OR IGNORE INTO videos(id,name,path,status) VALUES(?,?,?,'待分析')",
                       (key, Path(name).name, str(dest.resolve())))
    finally:
        temp.unlink(missing_ok=True)
    return key


def pedestrian_gap_records(path, probe, records, duration, cuts):
    """Look between regular 2 Hz samples for short, otherwise unindexed pedestrian events."""
    people = sorted((r["start"], r["end"]) for r in records if r["label"] == "person")
    position = 0

    def missing(t):
        nonlocal position
        while position < len(people) and people[position][1] <= t:
            position += 1
        return position == len(people) or t < people[position][0]

    builder = SegmentBuilder(2, 0, midpoint_people=True)
    first = last = None

    def consume(sample):
        nonlocal first, last
        t, hits, thumb = sample
        if first is None:
            first = t
        last = t
        builder.add((t, [h for h in hits if h[0] == "person"], thumb))

    scan_video(path, probe, 2, consume, confidence=.35, phase=.25, include_time=missing)
    result = []
    for r in builder.finish(duration):
        start, end = r["start"], r["end"]
        if r["score"] < .90 or end-start > 2 or start <= first or end > last:
            continue
        if any(start <= t <= end for t in cuts):
            continue
        if any(start < b and a < end for a, b in people):
            continue
        result.append(r)
    return result


def build(db, key, detector, hz, misses, *, street_layout=False, midpoint_people=None, person_probe=None, selective=False):
    row = db.execute("SELECT * FROM videos WHERE id=?", (key,)).fetchone()
    if midpoint_people is None:
        midpoint_people = hz == 2 and misses == 1 and not street_layout
    try:
        builder = ShotSegments(hz, misses, estimate_person_start=street_layout, midpoint_people=midpoint_people)
        pair_builder = SegmentBuilder(hz, 0, labels=PAIRS)
        joint_records = []
        cuts = []
        def cut(t):
            nonlocal pair_builder
            joint_records.extend(pair_builder.finish(t))
            pair_builder = SegmentBuilder(hz, 0, labels=PAIRS)
            cuts.append(t)
            builder.cut(t)

        hints = []
        def regular(sample):
            builder.add(sample)
            t, hits, thumb = sample
            best = {}
            for label, score, _ in hits:
                best[label] = max(best.get(label, 0), score)
            joint = []
            for pair, (a,b) in PAIRS.items():
                if a in best and b in best:
                    joint.append((pair, min(best[a], best[b]), None))
            pair_builder.add((t, joint, thumb))
            if selective:
                hints.append((t, detector.person_hints))

        duration = scan_video(row["path"], detector, hz, regular, on_cut=cut,
                              street_layout=street_layout)
        records = builder.finish(duration)
        if person_probe is not None and hz == 2 and misses == 1:
            if selective:
                records.extend(selective_records(row["path"], person_probe, records, duration, cuts, hints))
            else:
                records.extend(pedestrian_gap_records(row["path"], person_probe, records, duration, cuts))
        records.extend(joint_records + pair_builder.finish(duration))
        with db:
            db.execute("DELETE FROM clips WHERE video_id=?", (key,))
            db.executemany("INSERT INTO clips VALUES(?,?,?,?,?,?,?)",
                           [(key,r["label"],r["start"],r["end"],r["score"],r["peak"],r["thumb"]) for r in records])
            db.execute("UPDATE videos SET status='已索引',duration=?,hz=?,misses=?,error='' WHERE id=?",
                       (duration,hz,misses,key))
    except Exception as exc:
        with db:
            db.execute("UPDATE videos SET error=?,status=CASE WHEN hz IS NULL THEN '失败' ELSE status END WHERE id=?",
                       (str(exc),key))
        raise


def search(db, label):
    return db.execute("""SELECT v.id,v.name,v.path,c.* FROM clips c JOIN videos v ON v.id=c.video_id
                      WHERE c.label=? ORDER BY v.name,v.id,c.start""", (label,)).fetchall()

