"""Prepare a label-selected, sequence-disjoint BDD100K MOT validation subset."""

import argparse
import csv
import json
import subprocess
import zipfile
from pathlib import Path

import imageio_ffmpeg

FPS = 5
FRAMES_PER_CLIP = 40


def runs(flags):
    start = None
    for i, visible in enumerate([*flags, False]):
        if visible and start is None:
            start = i
        if not visible and start is not None:
            yield start, i
            start = None


def choose(labels, final_set=False, recall_set=False, interior_set=False, second_interior=False):
    videos = {}
    for path in sorted(labels.namelist()):
        if "/val/" not in path or not path.endswith(".json"):
            continue
        rows = sorted(json.loads(labels.read(path)), key=lambda r: r["frameIndex"])
        if len(rows) >= FRAMES_PER_CLIP:
            videos[Path(path).stem] = rows
    used = set()

    def short_windows(count, categories, arm):
        picked = []
        for name, rows in videos.items():
            if name in used:
                continue
            present = [{item["category"] for item in row["labels"]} for row in rows]
            begins = [
                a
                for category in categories
                for a, b in runs([category in labels for labels in present])
                if 0 < a < b < len(rows) and b - a <= 10
            ]
            if begins:
                lead = 8 + len(picked) % 5 if arm == "phase-varied" else 10
                start = min(len(rows) - FRAMES_PER_CLIP, max(0, min(begins) - lead))
                picked.append((name, rows[start : start + FRAMES_PER_CLIP], arm))
                used.add(name)
            if len(picked) == count:
                break
        return picked

    def controls(count):
        picked = [
            (name, rows[:FRAMES_PER_CLIP], "unselected")
            for name, rows in videos.items()
            if name not in used
        ][:count]
        used.update(name for name, _, _ in picked)
        return picked

    first = short_windows(12, ("pedestrian", "car"), "short-enriched")
    first.extend(controls(8))
    first.extend(short_windows(20, ("pedestrian",), "short-pedestrian"))
    if not (final_set or recall_set or interior_set or second_interior):
        return first
    final = short_windows(16, ("pedestrian",), "short-pedestrian")
    final.extend(controls(4))
    if recall_set or interior_set or second_interior:
        recall = short_windows(16, ("pedestrian",), "short-pedestrian") + controls(4)
        if interior_set or second_interior:
            interior = short_windows(12, ("pedestrian",), "short-pedestrian") + controls(4)
            if second_interior:
                return short_windows(16, ("pedestrian",), "phase-varied") + controls(4)
            return interior
        return recall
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


def prepare(out, labels_path, images_path, final_set=False, recall_set=False, interior_set=False, second_interior=False):
    out.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(labels_path) as labels:
        selected = choose(labels, final_set, recall_set, interior_set, second_interior)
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
    parser.add_argument("--out", type=Path)
    parser.add_argument("--labels", type=Path, required=True)
    parser.add_argument("--images", type=Path, required=True)
    parser.add_argument("--final-set", action="store_true")
    parser.add_argument("--recall-set", action="store_true")
    parser.add_argument("--interior-set", action="store_true")
    parser.add_argument("--second-interior", action="store_true")
    args = parser.parse_args()
    out = args.out or Path(
        ".cache/bdd-interior2" if args.second_interior else ".cache/bdd-interior" if args.interior_set else ".cache/bdd-recall" if args.recall_set else ".cache/bdd-final" if args.final_set else ".cache/bdd-street"
    )
    prepare(out, args.labels, args.images, args.final_set, args.recall_set, args.interior_set, args.second_interior)
