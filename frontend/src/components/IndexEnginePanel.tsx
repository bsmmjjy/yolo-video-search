import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, Cpu, Loader2, Radar, Rocket, XCircle } from "lucide-react";
import type { VideoItem } from "../api/types";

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
    <motion.div
      className="glass-panel"
      style={{ padding: "1.1rem" }}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.34, delay: 0.05 }}
    >
      <div style={{ marginBottom: "0.75rem" }}>
        <h3 style={{ margin: 0, fontSize: "1.02rem", display: "flex", alignItems: "center", gap: "0.45rem" }}>
          <Cpu size={17} color="#38BDF8" />
          YOLOv8n 索引引擎
        </h3>
        <p style={{ margin: "0.28rem 0 0", fontSize: "0.8rem", color: "var(--text-muted)" }}>
          常规抽帧结合切镜自动补采（0.2s 复核），短镜头不漏检；SSE 实时推送分析进度。
        </p>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: "0.75rem",
          marginBottom: "0.8rem",
        }}
      >
        <label className="control-group">
          <span className="control-label">每秒常规采样帧数 (Hz)</span>
          <select
            className="studio-select"
            value={hz}
            disabled={streamState.running}
            onChange={(e) => onChangeHz(Number(e.target.value))}
          >
            <option value={1}>1 Hz（极速）</option>
            <option value={2}>2 Hz（推荐均衡）</option>
            <option value={5}>5 Hz（高密采样）</option>
          </select>
        </label>

        <label className="control-group">
          <span className="control-label">允许连续漏检采样点</span>
          <select
            className="studio-select"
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
          padding: "0.62rem 0.85rem",
          borderRadius: 10,
          background: "var(--bg-inset)",
          border: "1px solid var(--border-subtle)",
          fontSize: "0.8rem",
          color: "var(--text-secondary)",
          marginBottom: "0.8rem",
        }}
      >
        {videos.length === 0 ? (
          <span>请先在左侧导入 MP4 素材或载入 KITTI 示例。</span>
        ) : (
          <span>
            当前参数（<span className="mono-tc">{hz} Hz</span> · 漏检容忍{" "}
            <span className="mono-tc">{misses}</span>）下有{" "}
            <strong style={{ color: queueCount > 0 ? "#38BDF8" : "#34D399" }}>
              {queueCount}
            </strong>{" "}
            / {videos.length} 条素材需要分析或更新。
          </span>
        )}
      </div>

      <button
        type="button"
        className={`btn btn-primary ${streamState.running ? "anim-shimmer" : ""}`}
        style={{ width: "100%" }}
        disabled={streamState.running || queueCount === 0}
        onClick={onStartIndex}
      >
        {streamState.running ? (
          <>
            <Radar size={16} className="anim-radar" />
            正在流式索引 ({streamState.done}/{streamState.total})…
          </>
        ) : (
          <>
            <Rocket size={16} />
            建立 / 更新索引
          </>
        )}
      </button>

      {/* SSE 实时扫描进度面板 */}
      <AnimatePresence>
        {(streamState.running || streamState.items.length > 0) && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            style={{ overflow: "hidden", marginTop: "0.8rem" }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                fontSize: "0.76rem",
                color: "var(--text-muted)",
                marginBottom: "0.32rem",
              }}
            >
              <span>
                {streamState.running
                  ? `正在分析：${streamState.currentName || "准备模型…"}`
                  : "本轮索引队列已完成"}
              </span>
              <span className="mono-tc" style={{ fontSize: "0.72rem" }}>
                {pct}%
              </span>
            </div>

            <div className="conf-track" style={{ height: 7, marginBottom: "0.6rem" }}>
              <div
                className="conf-fill anim-shimmer"
                style={{ width: `${pct}%` }}
              />
            </div>

            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: "0.35rem",
              }}
            >
              {streamState.items.map((item) => (
                <span
                  key={item.id}
                  className="mono-tc"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "0.3rem",
                    fontSize: "0.72rem",
                    borderColor:
                      item.status === "done"
                        ? "rgba(52,211,153,0.45)"
                        : item.status === "running"
                          ? "rgba(56,189,248,0.6)"
                          : item.status === "error"
                            ? "rgba(251,113,133,0.5)"
                            : undefined,
                  }}
                >
                  {item.status === "running" && (
                    <Loader2 size={11} className="anim-radar" color="#38BDF8" />
                  )}
                  {item.status === "done" && (
                    <CheckCircle2 size={11} color="#34D399" />
                  )}
                  {item.status === "error" && (
                    <XCircle size={11} color="#FB7185" />
                  )}
                  {item.name}
                </span>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
