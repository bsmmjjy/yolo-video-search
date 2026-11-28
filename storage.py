import hashlib
import os
import sqlite3
import tempfile
from pathlib import Path

from detector import scan_video
from indexer import ShotSegments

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
       CREATE INDEX IF NOT EXISTS by_label ON clips(label,video_id,start);
    """)
    # Keep old results searchable while the new segment rule awaits a rebuild.
    version = db.execute("PRAGMA user_version").fetchone()[0]
    if version < 5:
        with db:
            if version < 2:
                db.execute("UPDATE videos SET status='待更新' WHERE hz IS NOT NULL")
            else:
                db.execute("UPDATE videos SET status='待更新' WHERE hz=2 AND misses=1")
            db.execute("PRAGMA user_version=5")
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


def build(db, key, detector, hz, misses, *, street_layout=False, midpoint_people=None):
    row = db.execute("SELECT * FROM videos WHERE id=?", (key,)).fetchone()
    if midpoint_people is None:
        midpoint_people = hz == 2 and misses == 1 and not street_layout
    try:
        builder = ShotSegments(hz, misses, estimate_person_start=street_layout, midpoint_people=midpoint_people)
        duration = scan_video(row["path"], detector, hz, builder.add, on_cut=builder.cut,
                              street_layout=street_layout)
        records = builder.finish(duration)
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

