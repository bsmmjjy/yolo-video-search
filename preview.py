"""Cache browser-compatible, frame-accurate excerpts without changing the original."""
import os
import subprocess
import tempfile
from pathlib import Path

import imageio_ffmpeg


def excerpt(home, hit):
    folder = Path(home) / "previews"
    folder.mkdir(parents=True, exist_ok=True)
    dest = folder / f"{hit['id']}-{hit['start']:.6f}-{hit['end']:.6f}.mp4"
    if dest.exists():
        return dest
    with tempfile.NamedTemporaryFile(dir=folder, suffix=".mp4", delete=False) as f:
        temp = Path(f.name)
    try:
        subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), "-hide_banner", "-loglevel", "error",
                        "-y", "-ss", str(hit["start"]), "-i", hit["path"],
                        "-t", str(hit["end"]-hit["start"]), "-map","0:v:0","-map","0:a?",
                        "-vf","pad=ceil(iw/2)*2:ceil(ih/2)*2","-c:v","libx264","-preset","veryfast",
                        "-pix_fmt","yuv420p","-c:a","aac","-movflags","+faststart",str(temp)],
                       capture_output=True, check=True)
        os.replace(temp,dest)
    finally:
        temp.unlink(missing_ok=True)
    return dest

