import { motion } from "framer-motion";
import { FileVideo, Loader2, Sparkles, Trash2, UploadCloud } from "lucide-react";
import { useRef, useState } from "react";
import { LightBeamButton } from "./LightBeamButton";

interface UploadDropzoneProps {
  busy: boolean;
  onUpload: (files: File[]) => Promise<void>;
  onLoadDemo: () => Promise<void>;
}

export function UploadDropzone({
  busy,
  onUpload,
  onLoadDemo,
}: UploadDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);

  const mergeFiles = (incoming: FileList | null) => {
    if (!incoming) return;
    const mp4s = Array.from(incoming).filter((f) =>
      f.name.toLowerCase().endsWith(".mp4"),
    );
    if (!mp4s.length) return;
    setSelectedFiles((prev) => {
      const seen = new Set(prev.map((f) => `${f.name}-${f.size}`));
      const next = [...prev];
      for (const file of mp4s) {
        const sig = `${file.name}-${file.size}`;
        if (!seen.has(sig)) {
          seen.add(sig);
          next.push(file);
        }
      }
      return next;
    });
  };

  const handleUploadClick = async () => {
    if (!selectedFiles.length) return;
    await onUpload(selectedFiles);
    setSelectedFiles([]);
  };

  return (
    <motion.div
      className="glass-panel"
      style={{ padding: "1.1rem" }}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.34 }}
    >
      <div style={{ marginBottom: "0.75rem" }}>
        <h3 style={{ margin: 0, fontSize: "1.02rem" }}>📥 导入视频素材</h3>
        <p style={{ margin: "0.28rem 0 0", fontSize: "0.8rem", color: "var(--text-muted)" }}>
          支持拖拽或批量选择本地 MP4（推荐 H.264），或一键载入 6 段内置 KITTI 街景样例。
        </p>
      </div>

      <div
        role="button"
        tabIndex={0}
        className={`dropzone-area ${dragging ? "dragging" : ""}`}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          mergeFiles(e.dataTransfer.files);
        }}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".mp4,video/mp4"
          multiple
          hidden
          onChange={(e) => {
            mergeFiles(e.target.files);
            e.target.value = "";
          }}
        />
        <UploadCloud
          size={28}
          color={dragging ? "#38BDF8" : "#94A3B8"}
          style={{ marginBottom: "0.35rem" }}
        />
        <div style={{ fontWeight: 600, fontSize: "0.88rem" }}>
          点击或拖拽 MP4 视频文件到此处
        </div>
        <div style={{ fontSize: "0.75rem", color: "var(--text-dim)", marginTop: "0.2rem" }}>
          相同视频内容基于 SHA-256 自动去重，不重复占用空间
        </div>
      </div>

      {selectedFiles.length > 0 && (
        <div
          style={{
            marginTop: "0.65rem",
            display: "flex",
            flexDirection: "column",
            gap: "0.35rem",
            maxHeight: 120,
            overflowY: "auto",
          }}
        >
          {selectedFiles.map((f, idx) => (
            <div
              key={`${f.name}-${f.size}`}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "0.35rem 0.6rem",
                borderRadius: 8,
                background: "var(--bg-inset)",
                border: "1px solid var(--border-subtle)",
                fontSize: "0.78rem",
              }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem" }}>
                <FileVideo size={14} color="#38BDF8" />
                {f.name}
              </span>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ padding: "0.15rem" }}
                onClick={() =>
                  setSelectedFiles((prev) => prev.filter((_, i) => i !== idx))
                }
              >
                <Trash2 size={13} />
              </button>
            </div>
          ))}
        </div>
      )}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: "0.65rem",
          marginTop: "0.8rem",
        }}
      >
        {selectedFiles.length > 0 ? (
          <>
            <LightBeamButton
              fullWidth
              disabled={busy}
              onClick={() => void handleUploadClick()}
            >
              {busy ? <Loader2 size={15} className="anim-radar" /> : <UploadCloud size={15} />}
              加入素材库 ({selectedFiles.length})
            </LightBeamButton>

            <button
              type="button"
              className="btn btn-secondary"
              disabled={busy}
              onClick={() => void onLoadDemo()}
            >
              {busy ? <Loader2 size={15} className="anim-radar" /> : <Sparkles size={15} color="#38BDF8" />}
              载入 KITTI 示例 (6 段)
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className="btn btn-secondary"
              disabled
            >
              <UploadCloud size={15} />
              加入素材库
            </button>

            <LightBeamButton
              fullWidth
              disabled={busy}
              onClick={() => void onLoadDemo()}
            >
              {busy ? <Loader2 size={15} className="anim-radar" /> : <Sparkles size={15} color="#38BDF8" />}
              载入 KITTI 示例 (6 段)
            </LightBeamButton>
          </>
        )}
      </div>
    </motion.div>
  );
}
