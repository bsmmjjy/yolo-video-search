"""Confirm short pedestrian events by zooming only around cues from regular samples."""
from bisect import bisect_left, bisect_right

from detector import scan_video
from indexer import SegmentBuilder


def same_location(a, b):
    height = min(a[3] - a[1], b[3] - b[1])
    distance = 2 * max(12, .8 * height)
    return (max(a[3] - a[1], b[3] - b[1]) <= 2.5 * height
            and abs(a[0] + a[2] - b[0] - b[2]) < distance
            and abs(a[1] + a[3] - b[1] - b[3]) < distance)


class CropVerifier:
    def __init__(self, detector):
        self.detector = detector
        self.hints = []
        self.confirmed = []

    def predict(self, frame, confidence):
        _, _, box = max(self.hints, key=lambda h: h[1])
        height, width = frame.shape[:2]
        crop_w = min(width, max(round(width*.5), 4*(box[2]-box[0])))
        crop_h = min(height, max(round(crop_w*480/832), 4*(box[3]-box[1])))
        x = max(0, min(width-crop_w, (box[0]+box[2]-crop_w)//2))
        y = max(0, min(height-crop_h, (box[1]+box[3]-crop_h)//2))
        self.confirmed = []
        hits = []
        for label, score, (a,b,c,d) in self.detector.predict(frame[y:y+crop_h, x:x+crop_w], confidence):
            if label != "person":
                continue
            mapped = (a+x,b+y,c+x,d+y)
            times = [t for t, _, hint in self.hints if same_location(mapped, hint)]
            if times:
                self.confirmed.extend(times)
                hits.append((label, score, mapped))
        return hits


def selective_records(path, detector, records, duration, cuts, samples):
    if not any(score >= .55 for _, hints in samples for score, _ in hints):
        return []
    times = [t for t, _ in samples]
    people = sorted((r["start"],r["end"]) for r in records if r["label"] == "person")
    ends = [b for _, b in people]
    verifier = CropVerifier(detector)
    evidence = {}

    def choose(t):
        idx = bisect_right(ends, t)
        if idx < len(people) and people[idx][0] <= t:
            return False
        left, right = bisect_left(times,t-.41), bisect_right(times,t+.41)
        verifier.hints = [(tt,score,box) for tt,hints in samples[left:right]
                          if abs(tt-t)>1e-6 and bisect_right(cuts,tt)==bisect_right(cuts,t)
                          for score,box in hints]
        return any(score >= .55 for _,score,_ in verifier.hints)

    def remember(sample):
        t, hits, thumb = sample
        evidence.setdefault(t, ([],None))
        if hits:
            evidence[t] = (hits, thumb)
            for tt in verifier.confirmed:
                # The ordinary frame supplies timing only. The crop supplies the scored thumbnail.
                if tt not in evidence or not evidence[tt][0]:
                    evidence[tt] = ([("person",.1,None)],None)

    scan_video(path, verifier, 2, remember, confidence=.85, phase=.25, include_time=choose)
    builder = SegmentBuilder(4, 1, midpoint_people=True)
    for t in sorted(set(times).union(evidence)):
        hits, thumb = evidence.get(t, ([],None))
        builder.add((t,hits,thumb))
    result = []
    for r in builder.finish(duration):
        start, end = r["start"], r["end"]
        if r["score"] < .85 or start <= 0 or end >= duration or end-start > 2:
            continue
        if bisect_left(cuts,start) != bisect_right(cuts,end):
            continue
        i = bisect_right(ends,start)
        if i == len(people) or people[i][0] >= end:
            result.append(r)
    return result
