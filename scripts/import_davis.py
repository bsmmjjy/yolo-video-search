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

SCENES = ("bike-packing", "bmx-trees", "blackswan", "flamingo", "dog", "dog-agility", "bus", "train")


def prepare(root, home):
    net = Detector()
    with closing(connect(home)) as db, tempfile.TemporaryDirectory() as tmp:
        for name in SCENES:
            video = Path(tmp) / f"davis-{name}.mp4"
            subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), "-hide_banner", "-loglevel", "error",
                            "-framerate", "24", "-i", str(root/"JPEGImages/480p"/name/"%05d.jpg"),
                            "-vf", "pad=ceil(iw/2)*2:ceil(ih/2)*2", "-c:v", "libx264",
                            "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(video)], check=True)
            with video.open("rb") as f:
                key = ingest(db,home,video.name,f)
            build(db,key,net,2,1)
            print(video.name,flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("davis", type=Path)
    parser.add_argument("--home", type=Path, default=ROOT/".local")
    args = parser.parse_args()
    prepare(args.davis,args.home)
