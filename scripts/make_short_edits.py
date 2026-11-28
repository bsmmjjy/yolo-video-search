"""Make controlled hard cuts from annotated 5 fps KITTI clips, using labels only."""
import argparse
import csv
import random
import subprocess
from pathlib import Path

import cv2
import imageio_ffmpeg


def load_sources(directories):
    sources = {}
    for directory in directories:
        with (directory / "truth.csv").open(encoding="utf-8") as file:
            truth = list(csv.DictReader(file))
        for path in sorted(directory.glob("*.mp4")):
            cap = cv2.VideoCapture(str(path))
            frames = []
            while True:
                ok, frame = cap.read()
                if not ok:
                    break
                frames.append(cv2.resize(frame, (960, 288)))
            cap.release()
            labels = [set() for _ in frames]
            for row in truth:
                if row["video"] == path.name:
                    for i in range(round(float(row["start"]) * 5), round(float(row["end"]) * 5)):
                        labels[i].add(row["label"])
            sources[path.stem] = frames, labels
    return sources


def windows(sources, label, length, present):
    return [(name, i, length) for name, (_, labels) in sources.items()
            for i in range(len(labels) - length + 1)
            if all((label in frame) == present for frame in labels[i:i+length])]


def make_edits(directories, out):
    out.mkdir(parents=True, exist_ok=True)
    sources = load_sources(directories)
    rng = random.Random(3802)
    truth, manifest = [], []
    for label in ("person", "car"):
        # 12 positive inserts per class, plus four target-absent control edits.
        for i, length in enumerate([1, 2, 3, 4, 6, 8] * 2 + [2, 3, 4, 6]):
            control = i >= 12
            lead = 6 + i % 4
            backgrounds = windows(sources, label, lead + 8, False)
            inserts = windows(sources, label, length, not control)
            eligible = [bg for bg in backgrounds if any(ins[0] != bg[0] for ins in inserts)]
            if not eligible:
                continue
            name, start, _ = rng.choice(eligible)
            middle = rng.choice([ins for ins in inserts if ins[0] != name])
            shots = [(name, start, lead), middle, (name, start + lead, 8)]
            filename = f"{label}_{i:02d}.mp4"
            frames, labels = [], []
            for source, first, count in shots:
                manifest.append((filename, label, control, len(frames)/5, source, first, count))
                pixels, classes = sources[source]
                frames.extend(pixels[first:first+count])
                labels.extend(classes[first:first+count])
            subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), "-loglevel", "error", "-y",
                            "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", "960x288", "-r", "5",
                            "-i", "-", "-c:v", "libx264", "-crf", "16", "-pix_fmt", "yuv420p",
                            str(out / filename)], input=b"".join(f.tobytes() for f in frames), check=True)
            for category in ("person", "car"):
                begin = None
                for j, classes in enumerate(labels + [set()]):
                    if category in classes and begin is None:
                        begin = j
                    if category not in classes and begin is not None:
                        truth.append((filename, "edited", category, begin/5, j/5))
                        begin = None
    for name, header, rows in [
        ("truth.csv", ("video","split","label","start","end"), truth),
        ("edits.csv", ("video","target","control","start_s","source","source_frame","frames"), manifest),
    ]:
        with (out / name).open("w", newline="", encoding="utf-8") as file:
            writer = csv.writer(file)
            writer.writerow(header)
            writer.writerows(rows)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("sources", nargs="+", type=Path)
    parser.add_argument("--out", required=True, type=Path)
    args = parser.parse_args()
    make_edits(args.sources, args.out)
