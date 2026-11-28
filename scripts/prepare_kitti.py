"""Download individual KITTI left-camera frames using ZIP byte ranges."""
import argparse
import concurrent.futures
import csv
import io
import struct
import time
import zipfile
import zlib
from pathlib import Path

import requests

BASE = "https://s3.eu-central-1.amazonaws.com/avg-kitti/"
IMAGES = BASE + "data_tracking_image_2.zip"
LABELS = BASE + "data_tracking_label_2.zip"
# sequence, first source frame, number of source frames, partition
CLIPS = [(0, 80, 60, "dev"), (2, 40, 60, "dev"), (3, 0, 60, "dev"),
         (12, 0, 60, "test"), (17, 0, 60, "test"), (18, 0, 60, "test")]
CHECK_CLIPS = [(1, 100, 80, "check"), (4, 160, 80, "check"), (14, 0, 80, "check"),
               (5, 0, 80, "blind"), (9, 0, 80, "blind"), (11, 0, 80, "blind")]
SHORT_CLIPS = [(seq, start, 120, "short_holdout") for seq, start in
               [(6, 0), (7, 54), (8, 0), (10, 102), (13, 0), (15, 0),
                (16, 0), (19, 0), (20, 0)]]


def get_range(start, length):
    for attempt in range(4):
        try:
            end = start + length - 1
            response = requests.get(IMAGES, params={"r": f"{start}-{end}"},
                                    headers={"Range": f"bytes={start}-{end}"}, timeout=50, stream=True)
            with response:
                response.raise_for_status()
                if response.status_code != 206 or not response.headers["Content-Range"].startswith(f"bytes {start}-{end}/"):
                    raise ValueError("Server did not honor range")
                data = response.content
            if len(data) != length:
                raise ValueError("Incomplete range")
            return data
        except (requests.RequestException, ValueError):
            if attempt == 3:
                raise
            time.sleep(1 + attempt)


class RemoteArchive(io.RawIOBase):
    def __init__(self):
        r = requests.head(IMAGES, timeout=30)
        r.raise_for_status()
        self.size = int(r.headers["Content-Length"])
        self.pos = 0

    def seek(self, offset, whence=0):
        self.pos = (0, self.pos, self.size)[whence] + offset
        return self.pos

    def tell(self):
        return self.pos

    def seekable(self):
        return True

    def read(self, n=-1):
        length = self.size - self.pos if n < 0 else min(n, self.size - self.pos)
        if length <= 0:
            return b""
        data = get_range(self.pos, length)
        self.pos += len(data)
        return data


def extract_frame(job):
    info, path = job
    if path.exists():
        return
    # PNG payload follows the variable-length ZIP local header.
    header = get_range(info.header_offset, 30)
    name_len, extra_len = struct.unpack_from("<HH", header, 26)
    payload = get_range(info.header_offset + 30 + name_len + extra_len, info.compress_size)
    data = zlib.decompress(payload, -15) if info.compress_type == zipfile.ZIP_DEFLATED else payload
    if zlib.crc32(data) != info.CRC:
        raise ValueError(f"Bad CRC: {path}")
    path.write_bytes(data)


def prepare(cache, out, download_only=False, clips=CLIPS):
    cache.mkdir(parents=True, exist_ok=True)
    out.mkdir(parents=True, exist_ok=True)
    label_file = cache / "labels.zip"
    if not label_file.exists():
        r = requests.get(LABELS, timeout=60)
        r.raise_for_status()
        label_file.write_bytes(r.content)
    jobs = []
    with zipfile.ZipFile(RemoteArchive()) as archive:
        for seq, start, length, _ in clips:
            directory = cache / f"{seq:04}"
            directory.mkdir(exist_ok=True)
            for frame in range(start, start + length, 2):
                info = archive.getinfo(f"training/image_02/{seq:04}/{frame:06}.png")
                jobs.append((info, directory / f"{frame:06}.png"))
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        list(pool.map(extract_frame, jobs))
    if download_only:
        return
    encode(cache, out, clips)


def encode(cache, out, clips=CLIPS):
    import subprocess
    import imageio_ffmpeg
    truth = []
    with zipfile.ZipFile(cache / "labels.zip") as labels:
        for seq, start, length, split in clips:
            name = f"kitti_{seq:04}.mp4"
            frames = list(range(start, start + length, 2))
            args = [imageio_ffmpeg.get_ffmpeg_exe(), "-loglevel", "error", "-y",
                    "-f", "image2pipe", "-framerate", "5", "-vcodec", "png", "-i", "-",
                    "-vf", "scale=960:-2", "-c:v", "libx264", "-pix_fmt", "yuv420p",
                    "-movflags", "+faststart", str(out / name)]
            data = b"".join((cache / f"{seq:04}/{f:06}.png").read_bytes() for f in frames)
            subprocess.run(args, input=data, check=True)
            lines = labels.read(f"training/label_02/{seq:04}.txt").decode().splitlines()
            present = {(int(parts[0]), parts[2]) for line in lines if (parts := line.split())}
            for category, target in [("Car", "car"), ("Pedestrian", "person")]:
                begin = None
                for i, frame in enumerate(frames + [-1]):
                    hit = (frame, category) in present
                    if hit and begin is None:
                        begin = i / 5
                    if not hit and begin is not None:
                        truth.append((name, split, target, begin, i / 5))
                        begin = None
    with (out / "truth.csv").open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["video", "split", "label", "start", "end"])
        w.writerows(truth)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--cache", type=Path, default=Path(".cache/kitti"))
    parser.add_argument("--out", type=Path)
    subset = parser.add_mutually_exclusive_group()
    subset.add_argument("--check-set", action="store_true", help="prepare the separate algorithm comparison set")
    subset.add_argument("--short-set", action="store_true", help="prepare the nine unseen short-interval evaluation sequences")
    parser.add_argument("--download-only", action="store_true")
    opts = parser.parse_args()
    if opts.short_set:
        prepare(opts.cache, opts.out or Path(".cache/short"), opts.download_only, SHORT_CLIPS)
    else:
        out = opts.out or Path(".cache/check" if opts.check_set else "demo")
        prepare(opts.cache, out, opts.download_only, CHECK_CLIPS if opts.check_set else CLIPS)

