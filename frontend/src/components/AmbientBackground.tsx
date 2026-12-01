import { useEffect, useState } from "react";

interface AmbientBackgroundProps {
  scanning?: boolean;
}

/**
 * 动态电影暗房氛围背景：
 * 十字科技网格、漂移极光、鼠标柔和聚光灯，以及纯 CSS 3D 透视扫描网格。
 */
export function AmbientBackground({ scanning = false }: AmbientBackgroundProps) {
  const [pos, setPos] = useState({ x: 520, y: 240 });

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      setPos({ x: e.clientX, y: e.clientY });
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, []);

  return (
    <div
      className={`ambient-root ${scanning ? "is-scanning" : ""}`}
      aria-hidden="true"
    >
      <div className="ambient-perspective-ceiling" />
      <div className="ambient-perspective-floor" />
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
