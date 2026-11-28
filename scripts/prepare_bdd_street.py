"""Prepare a label-selected, sequence-disjoint BDD100K MOT validation subset."""

import argparse
import csv
import json
import subprocess
import zipfile
from pathlib import Path

import imageio_ffmpeg

FPS = 5
COUNT = 40


def runs(flags):
    start = None
    for i, visible in enumerate([*flags, False]):
        if visible and start is None:
            start = i
        if not visible and start is not None:
            yield start, i
            start = None


def choose(labels, final_set=False):
    videos = {}
    for path in sorted(labels.namelist()):
        if "/val/" not in path or not path.endswith(".json"):
            continue
        rows = sorted(json.loads(labels.read(path)), key=lambda r: r["frameIndex"])
        if len(rows) >= COUNT:
            videos[Path(path).stem] = rows
    picked = []
    for name, rows in videos.items():
        classes = [{obj["category"] for obj in r["labels"]} for r in rows]
        short = sorted(
            (a, b)
            for cat in ("pedestrian", "car")
            for a, b in runs([cat in v for v in classes])
            if 0 < a < b < len(rows) and b - a <= 10
        )
        if short:
            start = min(len(rows) - COUNT, max(0, short[0][0] - 10))
            picked.append((name, rows[start : start + COUNT], "short-enriched"))
        if len(picked) == 12:
            break
    used = {name for name, _, _ in picked}
    picked.extend(
        [
            (name, rows[:COUNT], "unselected")
            for name, rows in videos.items()
            if name not in used
        ][:8]
    )
    used = {name for name, _, _ in picked}
    for name, rows in videos.items():
        if name in used:
            continue
        flags = [
            any(o["category"] == "pedestrian" for o in row["labels"]) for row in rows
        ]
        short = [a for a, b in runs(flags) if 0 < a < b < len(rows) and b - a <= 10]
        if short:
            start = min(len(rows) - COUNT, max(0, short[0] - 10))
            picked.append((name, rows[start : start + COUNT], "short-pedestrian"))
        if len(picked) == 40:
            break
    if not final_set:
        return picked
    used = {name for name, _, _ in picked}
    final = []
    for name, rows in videos.items():
        if name in used:
            continue
        flags = [any(o["category"] == "pedestrian" for o in row["labels"]) for row in rows]
        short = [a for a,b in runs(flags) if 0<a<b<len(rows) and b-a<=10]
        if short:
            start = min(len(rows)-COUNT, max(0, short[0]-10))
            final.append((name, rows[start:start+COUNT], "short-pedestrian"))
        if len(final) == 16:
            break
    used.update(name for name,_,_ in final)
    final.extend([(name,rows[:COUNT],"unselected") for name,rows in videos.items() if name not in used][:4])
    return final


def encode_video(output, frames, image_archive, by_name):
    command = [
        imageio_ffmpeg.get_ffmpeg_exe(),
        "-loglevel",
        "error",
        "-y",
        "-f",
        "image2pipe",
        "-framerate",
        "5",
        "-vcodec",
        "mjpeg",
        "-i",
        "-",
        "-vf",
        "scale=960:-2",
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        str(output),
    ]
    subprocess.run(
        command,
        input=b"".join(image_archive.read(by_name[r["name"]]) for r in frames),
        check=True,
    )


def prepare(out, labels_path, images_path, final_set=False):
    out.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(labels_path) as labels:
        selected = choose(labels, final_set)
    with zipfile.ZipFile(images_path) as images:
        by_name = {
            Path(i.filename).name: i
            for i in images.infolist()
            if i.filename.endswith(".jpg")
        }
        for name, frames, _ in selected:
            encode_video(out / (name + ".mp4"), frames, images, by_name)
    truth, manifest = [], []
    for name, frames, arm in selected:
        output = out / (name + ".mp4")
        manifest.append((output.name, arm, frames[0]["frameIndex"], len(frames)))
        for source, label in [("pedestrian", "person"), ("car", "car")]:
            flags = [
                any(o["category"] == source for o in row["labels"]) for row in frames
            ]
            truth.extend(
                (output.name, arm, label, a / FPS, b / FPS) for a, b in runs(flags)
            )
        print(output.name, flush=True)
    for filename, columns, rows in [
        ("truth.csv", ["video", "split", "label", "start", "end"], truth),
        ("manifest.csv", ["video", "arm", "source_frame", "frames"], manifest),
    ]:
        with (out / filename).open("w", newline="", encoding="utf-8") as f:
            writer = csv.writer(f)
            writer.writerow(columns)
            writer.writerows(rows)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", type=Path, default=Path(".cache/bdd-street"))
    parser.add_argument("--labels", type=Path, required=True)
    parser.add_argument("--images", type=Path, required=True)
    parser.add_argument("--final-set", action="store_true")
    args = parser.parse_args()
    prepare(args.out, args.labels, args.images, args.final_set)
