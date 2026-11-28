"""Verify a newly appearing small pedestrian against an earlier, unsampled frame."""

import cv2
import numpy as np


def intersection_over_union(first, second):
    x, y, r, b = first
    xx, yy, rr, bb = second
    overlap = max(0, min(r, rr) - max(x, xx)) * max(0, min(b, bb) - max(y, yy))
    return overlap / ((r - x) * (b - y) + (rr - xx) * (bb - yy) - overlap)


def earlier_person(detector, previous, current, box):
    """One YOLO pass over two crops. Return a box in the earlier frame's coordinates."""
    h, w = current.shape[:2]
    x, y, right, bottom = box
    height = bottom - y
    width = min(w, 2 * h, max(96, 12 * height))
    crop_height = width // 2
    left = min(w - width, max(0, (x + right - width) // 2))
    top = min(h - crop_height, max(0, (y + bottom - crop_height) // 2))
    pair = np.vstack(
        [
            cv2.resize(f[top : top + crop_height, left : left + width], (640, 320))
            for f in (previous, current)
        ]
    )
    confirmed = False
    earlier = []
    for label, score, (a, b, c, d) in detector.predict(pair, 0.45):
        if label != "person" or b < 320 < d:
            continue
        second = b >= 320
        offset = 320 if second else 0
        rect = (
            left + round(a * width / 640),
            top + round((b - offset) * crop_height / 320),
            left + round(c * width / 640),
            top + round((d - offset) * crop_height / 320),
        )
        if second:
            confirmed = confirmed or (
                score >= 0.55 and intersection_over_union(box, rect) >= 0.30
            )
        else:
            a, b, c, d = rect
            if (
                0.45 * height <= d - b <= 2.2 * height
                and abs((a + c - x - right) / 2) <= 2.5 * height
                and abs((b + d - y - bottom) / 2) <= height
            ):
                earlier.append((label, score, rect))
    return max(earlier, key=lambda hit: hit[1]) if confirmed and earlier else None


class PedestrianProbe:
    def __init__(self, hz):
        self.lag = min(0.4, 0.5 / hz)
        self.last_probe = float("-inf")
        self.shot_start = 0.0
        self.previous_had_person = False
        self.reference = None

    def cut(self, t):
        self.shot_start = t
        self.reference = None
        self.previous_had_person = False

    def remember(self, t, frame, next_t):
        if self.reference is None and t >= next_t - self.lag - 1e-6:
            self.reference = t, frame

    def check(self, t, frame, hits, detector):
        reference, self.reference = self.reference, None
        people = [hit for hit in hits if hit[0] == "person"]
        appeared = bool(people) and not self.previous_had_person
        self.previous_had_person = bool(people)
        if (
            not appeared
            or reference is None
            or t - self.shot_start <= 2
            or t - self.last_probe < 5
        ):
            return None
        _, score, box = max(people, key=lambda hit: hit[1])
        if score > 0.65 or box[3] - box[1] > 0.25 * frame.shape[0]:
            return None
        self.last_probe = t
        prior_t, prior_frame = reference
        hit = earlier_person(detector, prior_frame, frame, box)
        return (prior_t, prior_frame, hit) if hit else None
