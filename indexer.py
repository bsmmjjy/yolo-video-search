"""Merge sampled class presence into intervals and retain one preview per interval."""
from detector import ZH


class SegmentBuilder:
    def __init__(self, hz, misses, singleton_confidence=0.5):
        self.step = 1 / hz
        self.singleton_confidence = singleton_confidence
        self.misses = misses
        self.active = {}
        self.skipped = {}
        self.closed = []

    def add(self, sample):
        t, hits, thumb = sample
        for label in ZH:
            score = max((s for name, s, _ in hits if name == label), default=None)
            if score is None:
                if label in self.active:
                    self.skipped[label] += 1
                    if self.skipped[label] > self.misses:
                        self.closed.append(self.active.pop(label))
                continue
            self.skipped[label] = 0
            if label not in self.active:
                self.active[label] = dict(label=label, start=t, score=score, thumb=thumb, peak=t, hits=0)
            interval = self.active[label]
            interval["hits"] += 1
            if score > interval["score"]:
                interval.update(score=score, thumb=thumb, peak=t)
            interval["end"] = t + self.step

    def finish(self, duration):
        intervals = self.closed + list(self.active.values())
        kept = []
        for interval in intervals:
            if interval["hits"] == 1 and interval["score"] < self.singleton_confidence:
                continue
            record = interval.copy()
            del record["hits"]
            record["end"] = min(duration, record["end"])
            kept.append(record)
        return sorted(kept, key=lambda s: (s["start"], s["label"]))


def segments(samples, duration, hz, misses=1, singleton_confidence=0.5):
    builder = SegmentBuilder(hz, misses, singleton_confidence)
    for sample in samples:
        builder.add(sample)
    return builder.finish(duration)
