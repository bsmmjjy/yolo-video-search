import { useEffect, useState } from "react";

/**
 * 动态电影暗房氛围背景：漂移极光、坐标暗房网格与鼠标柔和聚光灯。
 */
export function AmbientBackground() {
  const [pos, setPos] = useState({ x: 520, y: 240 });

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      setPos({ x: e.clientX, y: e.clientY });
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, []);

  return (
    <div className="ambient-root" aria-hidden="true">
      <div className="ambient-grid" />
      <div className="ambient-orb-a" />
      <div className="ambient-orb-b" />
      <div
        className="ambient-spotlight"
        style={{ left: `${pos.x}px`, top: `${pos.y}px` }}
      />
    </div>
  );
}
