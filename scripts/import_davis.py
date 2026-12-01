"""Import a compact set of DAVIS 2017 real video sequences into the ClipPulse library."""
import argparse
import subprocess
import sys
import tempfile
from contextlib import closing
from pathlib import Path

import imageio_ffmpeg

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from detector import Detector
from storage import ROOT, build, connect, ingest
from vocabulary import TOPICS

SCENES = ("bike-packing", "bmx-trees", "blackswan", "flamingo", "dog", "dog-agility", "bus", "train")


EXTRA_SCENES = (
    "bear", "boat", "cat-girl", "cows", "elephant", "sheep", "horsejump-high", "horsejump-low",
    "planes-water", "skate-park", "longboard", "snowboard", "surf", "miami-surf", "tennis",
    "soccerball", "kid-football", "kite-surf", "kite-walk", "mbike-trick", "motorbike",
    "motocross-jump", "dogs-jump", "dog-gooses", "bmx-bumps", "car-roundabout", "classic-car",
    "drift-turn", "color-run", "breakdance", "boxing-fisheye", "dance-twirl", "judo",
    "parkour", "paragliding", "swing", "hike", "rollerblade", "soapbox", "mallard-water", "mallard-fly",
)


def prepare(root, home, extended=False):
    net = Detector()
    with closing(connect(home)) as db, tempfile.TemporaryDirectory() as tmp:
        for name in (SCENES + EXTRA_SCENES if extended else SCENES):
            video = Path(tmp) / f"davis-{name}.mp4"
            subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), "-hide_banner", "-loglevel", "error",
                            "-framerate", "24", "-i", str(root/"JPEGImages/480p"/name/"%05d.jpg"),
                            "-vf", "pad=ceil(iw/2)*2:ceil(ih/2)*2", "-c:v", "libx264",
                            "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(video)], check=True)
            with video.open("rb") as f:
                key = ingest(db,home,video.name,f)
            build(db,key,net,2,1)
            with db:
                tags = [(key, topic) for topic, (_, scenes) in TOPICS.items() if name in scenes.split()]
                db.executemany("INSERT OR IGNORE INTO video_topics VALUES (?,?)", tags)
            print(video.name,flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("davis", type=Path)
    parser.add_argument("--home", type=Path, default=ROOT/".local")
    parser.add_argument("--extended", action="store_true", help="include the wider animal, transport and sports collection")
    args = parser.parse_args()
    prepare(args.davis,args.home,args.extended)
