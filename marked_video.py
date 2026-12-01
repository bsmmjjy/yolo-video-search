"""Burn selected YOLO detections into browser-compatible video at source frame times."""
import os
import subprocess
import tempfile
from pathlib import Path
from threading import Lock

import cv2
import imageio_ffmpeg

from detector import Detector

_RENDER = Lock()


def timestamp(t):
    centis = round(t * 100)
    return f"{centis // 360000}:{centis // 6000 % 60:02}:{centis // 100 % 60:02}.{centis % 100:02}"


def write_boxes(file, start, end, hits):
    for label, _, (x, y, right, bottom) in hits:
        # ASS colors are BGR. A transparent fill keeps the target visible.
        color = "33DDFF" if label == "car" else "5BF478"
        timing = f"Dialogue: 0,{timestamp(start)},{timestamp(end)},Default,,0,0,0,,"
        style = rf"{{\an7\pos({x},{y})\p1\bord2\shad0\1a&HFF&\3c&H{color}&}}"
        w, h = right-x, bottom-y
        file.write(f"{timing}{style}m 0 0 l {w} 0 {w} {h} 0 {h} 0 0\n")
        caption = rf"{{\an7\pos({x},{max(0,y-20)})\fs18\bord1\1c&H{color}&}}"
        file.write(f"{timing}{caption}{label}\n")


def annotations(path, start, stop, labels, destination):
    net = Detector()
    cap = cv2.VideoCapture(str(path))
    try:
        fps = cap.get(cv2.CAP_PROP_FPS)
        width, height = (int(cap.get(k)) for k in (cv2.CAP_PROP_FRAME_WIDTH, cv2.CAP_PROP_FRAME_HEIGHT))
        if start:
            cap.set(cv2.CAP_PROP_POS_MSEC, start*1000)
        with destination.open("w", encoding="utf-8") as file:
            file.write(f"[Script Info]\nScriptType: v4.00+\nPlayResX: {width}\nPlayResY: {height}\n"
                       "[V4+ Styles]\nFormat: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding\n"
                       "Style: Default,Arial,18,&H00FFFFFF,&H00000000,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,1,0,7,0,0,0,1\n"
                       "[Events]\nFormat: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text\n")
            previous, hits = None, []
            while cap.grab():
                t = cap.get(cv2.CAP_PROP_POS_MSEC)/1000
                if previous is not None and t <= previous:
                    t = previous + 1/fps
                if t < start - 1e-6:
                    continue
                if previous is not None:
                    write_boxes(file, max(0,previous-start), min(t,stop)-start, hits)
                if t >= stop - 1e-6:
                    break
                ok, frame = cap.retrieve()
                if not ok:
                    raise ValueError("标注视频帧解码失败")
                hits = [hit for hit in net.predict(frame) if hit[0] in labels]
                previous = t
            else:
                if previous is not None:
                    write_boxes(file, max(0,previous-start), min(stop,previous+1/fps)-start, hits)
    finally:
        cap.release()


def marked_video(home, hit, context=False):
    folder = (Path(home) / "previews").resolve()
    folder.mkdir(parents=True, exist_ok=True)
    window = "full" if context else f"{hit['start']:.6f}-{hit['end']:.6f}"
    target = folder / f"marked-v1-{hit['id']}-{hit['label']}-{window}.mp4"
    if target.exists():
        return target
    with _RENDER:
        if target.exists():
            return target
        start, stop = (0, float("inf")) if context else (hit["start"], hit["end"])
        with tempfile.TemporaryDirectory(dir=folder) as tmp:
            annotations(hit["path"], start, stop, hit["label"].split("+"), Path(tmp)/"boxes.ass")
            cmd = [imageio_ffmpeg.get_ffmpeg_exe(), "-hide_banner","-loglevel","error",
                   "-ss",str(start),"-i",str(Path(hit["path"]).resolve())]
            if not context:
                cmd.extend(["-t",str(stop-start)])
            subprocess.run(cmd + ["-map","0:v:0","-map","0:a?","-vf","ass=boxes.ass,pad=ceil(iw/2)*2:ceil(ih/2)*2",
                           "-c:v","libx264","-preset","veryfast","-pix_fmt","yuv420p","-c:a","aac",
                           "-movflags","+faststart","out.mp4"],cwd=tmp,check=True,capture_output=True)
            os.replace(Path(tmp)/"out.mp4",target)
    return target
