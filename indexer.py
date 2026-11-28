"""Merge sampled class presence into intervals and retain one preview per interval."""
from detector import ZH


class SegmentBuilder:
    def __init__(self, hz, misses, singleton_confidence=0.5, *, center_boundaries=False):
        self.step = 1 / hz
        self.singleton_confidence = singleton_confidence
        self.misses = misses
        self.active = {}
        self.skipped = {}
        self.closed = []
        self.center_boundaries = center_boundaries
        self.previous = {}

    def add(self, sample):
        t, hits, thumb = sample
        for label in ZH:
            self.add_label(t, hits, thumb, label)

    def add_label(self, t, hits, thumb, label):
        previous = self.previous.get(label)
        self.previous[label] = t
        boundary = (t+previous)/2 if self.center_boundaries and previous is not None else t
        score = max((s for name, s, _ in hits if name == label), default=None)
        if score is None:
            if label in self.active:
                self.active[label]["end"] = min(self.active[label]["end"], boundary)
                self.skipped[label] += 1
                if self.skipped[label] > self.misses:
                    self.closed.append(self.active.pop(label))
            return
        self.skipped[label] = 0
        if label not in self.active:
            self.active[label] = dict(label=label, start=boundary, score=score, thumb=thumb, peak=t, hits=0)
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


CUT_CONFIDENCE = 0.65
SHORT_SECONDS = 2.0


class ShotSegments:
    """Pool short-shot evidence; keep ordinary temporal indexing for longer shots."""
    def __init__(self, hz, misses, cut_confidence=CUT_CONFIDENCE, *, center_boundaries=False):
        self.hz = hz
        self.misses = misses
        self.cut_confidence = cut_confidence
        self.center_boundaries = center_boundaries
        self.start = 0.0
        self.has_cut = False
        self.early = []
        self.builder = SegmentBuilder(hz, misses, center_boundaries=center_boundaries)
        self.records = []

    def add(self, sample):
        self.builder.add(sample)
        if sample[0] - self.start < SHORT_SECONDS:
            self.early.append(sample)

    def support_person(self, t, hits, thumb):
        self.builder.add_label(t, hits, thumb, "person")

    def _close(self, end):
        if not self.has_cut or end - self.start > SHORT_SECONDS + 1e-6:
            self.records.extend(self.builder.finish(end))
            return
        for label in ZH:
            votes = []
            for t, hits, thumb in self.early:
                score = max((s for name, s, _ in hits if name == label), default=0)
                if score:
                    votes.append((score, t, thumb))
            if not votes or 2 * len(votes) < len(self.early):
                continue
            score, peak, thumb = max(votes, key=lambda vote: vote[0])
            if len(votes) > 1 or score >= self.cut_confidence:
                self.records.append(dict(label=label, start=self.start, end=end,
                                         score=score, peak=peak, thumb=thumb))

    def cut(self, t):
        self.has_cut = True
        self._close(t)
        self.start = t
        self.early.clear()
        self.builder = SegmentBuilder(self.hz, self.misses, center_boundaries=self.center_boundaries)

    def finish(self, duration):
        self._close(duration)
        merged = []
        for record in sorted(self.records, key=lambda r: (r["label"], r["start"])):
            previous = merged[-1] if merged else None
            if previous and previous["label"] == record["label"] and abs(previous["end"] - record["start"]) < 1e-6:
                previous["end"] = record["end"]
                if record["score"] > previous["score"]:
                    previous.update(score=record["score"], peak=record["peak"], thumb=record["thumb"])
            else:
                merged.append(record)
        return sorted(merged, key=lambda r: (r["start"], r["label"]))
