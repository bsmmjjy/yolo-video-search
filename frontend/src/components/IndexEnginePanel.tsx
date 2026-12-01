import { AnimatePresence, motion } from "framer-motion";
import { Loader2 } from "lucide-react";
import type { VideoItem } from "../api/types";
import { ActionLink } from "./ActionLink";

export interface StreamProgressState {
  running: boolean;
  total: number;
  done: number;
  currentName: string;
  items: Array<{
    id: string;
    name: string;
    status: "queued" | "running" | "done" | "error";
    error?: string;
  }>;
}

interface IndexEnginePanelProps {
  videos: VideoItem[];
  hz: number;
  misses: number;
  streamState: StreamProgressState;
  onChangeHz: (hz: number) => void;
  onChangeMisses: (misses: number) => void;
  onStartIndex: () => void;
}

/**
 * 细线控制台右栏：采样密度设置与视频分析队列。
 */
export function IndexEnginePanel({
  videos,
  hz,
  misses,
  streamState,
  onChangeHz,
  onChangeMisses,
  onStartIndex,
}: IndexEnginePanelProps) {
  const queueCount = videos.filter(
    (v) =>
      v.status !== "已索引" ||
      v.hz !== hz ||
      v.misses !== misses ||
      Boolean(v.error),
  ).length;

  const pct =
    streamState.total > 0
      ? Math.round((streamState.done / streamState.total) * 100)
      : 0;

  return (
    <div className="library-console-pane">
      <div style={{ marginBottom: "1rem" }}>
        <div className="chapter-index" style={{ marginBottom: "0.3rem" }}>
          ANALYSIS
        </div>
        <h3 className="serif" style={{ margin: 0, fontSize: "1.2rem" }}>
          视频分析与编目
        </h3>
        <p style={{ margin: "0.3rem 0 0", fontSize: "0.82rem", color: "var(--ink-muted)" }}>
          选择采样间隔与连贯度，自动定位画面中的目标并生成可检索片段。
        </p>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: "0.85rem",
          marginBottom: "1rem",
        }}
      >
        <label style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
          <span className="mono" style={{ fontSize: "0.7rem", color: "var(--ink-muted)" }}>
            每秒采样帧数 (Hz)
          </span>
          <select
            className="nle-select"
            value={hz}
            disabled={streamState.running}
            onChange={(e) => onChangeHz(Number(e.target.value))}
          >
            <option value={1}>1 Hz（轻量）</option>
            <option value={2}>2 Hz（推荐均衡）</option>
            <option value={5}>5 Hz（高密采样）</option>
          </select>
        </label>

        <label style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
          <span className="mono" style={{ fontSize: "0.7rem", color: "var(--ink-muted)" }}>
            连续漏检容忍
          </span>
          <select
            className="nle-select"
            value={misses}
            disabled={streamState.running}
            onChange={(e) => onChangeMisses(Number(e.target.value))}
          >
            <option value={0}>0 个（严格切分）</option>
            <option value={1}>1 个（抗短暂遮挡）</option>
          </select>
        </label>
      </div>

      <div
        style={{
          padding: "0.65rem 0.85rem",
          border: "1px solid var(--rule-hairline)",
          background: "var(--bg-inset)",
          fontSize: "0.8rem",
          color: "var(--ink-secondary)",
          marginBottom: "1rem",
        }}
      >
        {videos.length === 0 ? (
          <span>请先在左侧导入 MP4 素材或载入示例。</span>
        ) : (
          <span>
            当前配置（<span className="mono">{hz} Hz</span> · 容忍{" "}
            <span className="mono">{misses}</span>）下有{" "}
            <strong
              className="mono"
              style={{
                color: queueCount > 0 ? "var(--accent-orange)" : "var(--status-ok)",
              }}
            >
              {queueCount}
            </strong>{" "}
            / {videos.length} 条素材待分析或更新。
          </span>
        )}
      </div>

      <ActionLink
        variant="solid"
        fullWidth
        disabled={streamState.running || queueCount === 0}
        onClick={onStartIndex}
      >
        {streamState.running ? (
          <>
            <Loader2 size={14} className="anim-spin" />
            正在分析 ({streamState.done}/{streamState.total})…
          </>
        ) : (
          "建立 / 更新索引"
        )}
      </ActionLink>

      <AnimatePresence>
        {(streamState.running || streamState.items.length > 0) && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            style={{ overflow: "hidden", marginTop: "0.95rem" }}
          >
            <div
              className="mono"
              style={{
                display: "flex",
                justifyContent: "space-between",
                fontSize: "0.74rem",
                color: "var(--ink-muted)",
                marginBottom: "0.35rem",
              }}
            >
              <span>
                {streamState.running
                  ? `SCANNING · ${streamState.currentName || "准备中…"}`
                  : "INDEX COMPLETE"}
              </span>
              <span style={{ color: "var(--accent-orange)" }}>{pct}%</span>
            </div>

            <div className="nle-meter-track" style={{ height: 3, marginBottom: "0.7rem" }}>
              <div className="nle-meter-fill" style={{ width: `${pct}%` }} />
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.55rem 0.9rem" }}>
              {streamState.items.map((item) => {
                const dotColor =
                  item.status === "done"
                    ? "var(--status-ok)"
                    : item.status === "running"
                      ? "var(--accent-orange)"
                      : item.status === "error"
                        ? "var(--accent-red)"
                        : "var(--ink-dim)";
                return (
                  <span
                    key={item.id}
                    className="status-inline mono"
                    style={{ fontSize: "0.72rem" }}
                  >
                    <span className="status-dot" style={{ background: dotColor }} />
                    {item.name}
                  </span>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
