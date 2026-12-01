import { FileVideo, Loader2, Trash2, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { ActionLink } from "./ActionLink";

interface UploadDropzoneProps {
  busy: boolean;
  onUpload: (files: File[]) => Promise<void>;
  onLoadDemo: () => Promise<void>;
}

/**
 * 细线控制台左栏：本地视频拖入上传 + 载入示例素材。
 */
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
    <div className="library-console-pane">
      <div style={{ marginBottom: "1rem" }}>
        <div className="chapter-index" style={{ marginBottom: "0.3rem" }}>
          INGEST
        </div>
        <h3 className="serif" style={{ margin: 0, fontSize: "1.2rem" }}>
          导入视频素材
        </h3>
        <p style={{ margin: "0.3rem 0 0", fontSize: "0.82rem", color: "var(--ink-muted)" }}>
          选择或拖入本地 MP4 视频，也可直接载入示例素材。
        </p>
      </div>

      <div
        role="button"
        tabIndex={0}
        className={`dropzone-flat ${dragging ? "dragging" : ""}`}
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
        <Upload
          size={20}
          color={dragging ? "var(--accent-orange)" : "var(--ink-muted)"}
          style={{ marginBottom: "0.45rem" }}
        />
        <div style={{ fontSize: "0.88rem", color: "var(--ink-primary)", fontWeight: 500 }}>
          点击或拖拽 MP4 文件至此区域
        </div>
        <div className="mono" style={{ fontSize: "0.72rem", color: "var(--ink-dim)", marginTop: "0.25rem" }}>
          重复素材将自动跳过
        </div>
      </div>

      {selectedFiles.length > 0 && (
        <div
          style={{
            marginTop: "0.75rem",
            border: "1px solid var(--rule-hairline)",
            background: "var(--bg-inset)",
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
                padding: "0.45rem 0.65rem",
                borderBottom:
                  idx < selectedFiles.length - 1
                    ? "1px solid var(--rule-hairline)"
                    : "none",
                fontSize: "0.78rem",
              }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem" }}>
                <FileVideo size={13} color="var(--accent-orange)" />
                {f.name}
              </span>
              <button
                type="button"
                className="action-link"
                style={{ padding: 0 }}
                aria-label={`移除 ${f.name}`}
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
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: "1rem",
          marginTop: "1.1rem",
        }}
      >
        <ActionLink
          variant={selectedFiles.length > 0 ? "solid" : "outline"}
          disabled={busy || selectedFiles.length === 0}
          onClick={() => void handleUploadClick()}
        >
          {busy && selectedFiles.length > 0 && <Loader2 size={14} className="anim-spin" />}
          加入素材库{selectedFiles.length > 0 ? ` (${selectedFiles.length})` : ""}
        </ActionLink>

        <ActionLink
          variant={selectedFiles.length > 0 ? "link" : "solid"}
          arrow="right"
          disabled={busy}
          onClick={() => void onLoadDemo()}
        >
          {busy && selectedFiles.length === 0 && <Loader2 size={14} className="anim-spin" />}
          载入示例素材 (6 段)
        </ActionLink>
      </div>
    </div>
  );
}
