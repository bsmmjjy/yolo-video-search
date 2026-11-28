"""Turn sampled class presence into half-open intervals across one video."""
from detector import ZH


def segments(samples, duration, hz, misses=1):
    result = []
    for label in ZH:
        active = None
        skipped = 0
        for t, hits, thumb in samples:
            score = max((s for name, s, _ in hits if name == label), default=None)
            if score is None:
                skipped += 1
                if active and skipped > misses:
                    result.append(active)
                    active = None
                continue
            skipped = 0
            if active is None:
                active = dict(label=label, start=t, score=score, thumb=thumb, peak=t)
            elif score > active["score"]:
                active.update(score=score, thumb=thumb, peak=t)
            active["end"] = min(duration, t + 1/hz)
        if active:
            result.append(active)
    return sorted(result, key=lambda s: (s["start"], s["label"]))

