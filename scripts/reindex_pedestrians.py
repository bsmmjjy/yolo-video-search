"""Reindex one library video with the optional pedestrian model for the React workbench."""
import argparse
import os
import sys
from contextlib import closing
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from detector import Detector
from storage import build, connect


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("video_id", help="full id from GET /api/videos")
    parser.add_argument("--home", type=Path, default=os.environ.get("VIDEO_SEARCH_HOME", ROOT / ".local"))
    parser.add_argument("--model", type=Path, default=ROOT / ".cache/street-probe.onnx")
    parser.add_argument("--hint-model", type=Path, help="enable selective crop verification with this shared-head ONNX")
    args = parser.parse_args()
    with closing(connect(args.home)) as db:
        video = db.execute("SELECT name FROM videos WHERE id=?", (args.video_id,)).fetchone()
        if video is None:
            parser.error("Video id not found in this library")
        probe = Detector(args.model, input_size=(832, 480))
        primary = Detector(args.hint_model) if args.hint_model else Detector()
        build(db, args.video_id, primary, 2, 1, person_probe=probe, selective=args.hint_model is not None)
        print(video["name"])


if __name__ == "__main__":
    main()
