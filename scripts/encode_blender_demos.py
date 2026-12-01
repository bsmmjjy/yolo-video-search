"""Encode three Blender-rendered PNG sequences and a nine-second search demo."""

import argparse
import subprocess
from pathlib import Path

import imageio_ffmpeg

SHOTS = ("citrus-bottles", "spindle-chair", "city-bicycle")


def encode(frames, output):
    output.mkdir(parents=True, exist_ok=True)
    ffmpeg = [imageio_ffmpeg.get_ffmpeg_exe(), "-hide_banner", "-loglevel", "error", "-y"]
    for shot in SHOTS:
        if not (frames / shot / "0072.png").exists():
            raise ValueError(f"Incomplete render: {shot}")
        subprocess.run(
            ffmpeg
            + [
                "-framerate",
                "24",
                "-start_number",
                "1",
                "-i",
                str(frames / shot / "%04d.png"),
                "-frames:v",
                "72",
                "-c:v",
                "libx264",
                "-crf",
                "18",
                "-pix_fmt",
                "yuv420p",
                "-movflags",
                "+faststart",
                str(output / f"{shot}.mp4"),
            ],
            check=True,
        )
    inputs = [arg for shot in SHOTS for arg in ("-i", str(output / f"{shot}.mp4"))]
    subprocess.run(
        ffmpeg
        + inputs
        + [
            "-filter_complex",
            "[0:v][1:v][2:v]concat=n=3:v=1:a=0[out]",
            "-map",
            "[out]",
            "-c:v",
            "libx264",
            "-crf",
            "18",
            "-pix_fmt",
            "yuv420p",
            "-movflags",
            "+faststart",
            str(output / "studio-reel.mp4"),
        ],
        check=True,
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("frames", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    encode(args.frames, args.output)
