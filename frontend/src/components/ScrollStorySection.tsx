import { AnimatePresence, motion } from "framer-motion";
import { Download, FolderOpen, Layers, ScanLine } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ClipItem } from "../api/types";
import { formatTimecode } from "../utils/format";
import { LightBeamButton } from "./LightBeamButton";

interface ScrollStorySectionProps {
  sampleClip: ClipItem | null;
  onGoWorkbench: () => void;
}

const STORY_STEPS = [
  {
    num: "01",
    title: "导入多段素材",
    desc: "批量拖入本地视频或载入示例片段，统一汇总到素材库中管理。",
    icon: FolderOpen,
  },
  {
    num: "02",
    title: "自动识别目标",
    desc: "逐段扫描画面中的行人、车辆与常见目标，记录出现位置与代表帧。",
    icon: ScanLine,
  },
  {
    num: "03",
    title: "整理时间区间",
    desc: "将连续出现的画面合并为清晰的时间段，方便在时间轴上快速浏览。",
    icon: Layers,
  },
  {
    num: "04",
    title: "预览并导出片段",
    desc: "在工作台直接播放对应区间或对照原片上下文，确认后一键导出 MP4。",
    icon: Download,
  },
] as const;

/**
 * 滚动驱动工作流展示区。
 */
export function ScrollStorySection({
  sampleClip,
  onGoWorkbench,
}: ScrollStorySectionProps) {
  const [activeStep, setActiveStep] = useState(0);
  const stepRefs = useRef<Array<HTMLDivElement | null>>([]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const idx = Number(entry.target.getAttribute("data-story-index"));
            if (!Number.isNaN(idx)) {
              setActiveStep(idx);
            }
          }
        }
      },
      {
        rootMargin: "-36% 0px -42% 0px",
        threshold: 0.1,
      },
    );

    for (const el of stepRefs.current) {
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, []);

  const current = STORY_STEPS[activeStep];

  return (
    <section className="story-section">
      <div className="section-head-row">
        <h2 className="section-title">剪辑检索流程</h2>
      </div>

      <div className="story-grid">
        <div className="story-sticky-col">
          <div className="glass-panel story-stage">
            <div className="story-stage-top">
              <span className="mono-tc">{current.num} / 04</span>
              <span style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
                {current.title}
              </span>
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={activeStep}
                className="story-stage-canvas"
                initial={{
                  opacity: 0,
                  clipPath: "inset(12% 0% 0% 0% round 12px)",
                  y: 12,
                }}
                animate={{
                  opacity: 1,
                  clipPath: "inset(0% 0% 0% 0% round 12px)",
                  y: 0,
                }}
                exit={{
                  opacity: 0,
                  clipPath: "inset(0% 0% 12% 0% round 12px)",
                  y: -10,
                }}
                transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
              >
                {activeStep === 0 && (
                  <div className="story-visual">
                    <div className="story-frame-box">
                      {sampleClip ? (
                        <img src={sampleClip.thumb_url} alt={sampleClip.name} />
                      ) : (
                        <div className="story-frame-fallback">MP4</div>
                      )}
                      <span className="thumb-overlay-tl car">素材库</span>
                    </div>
                  </div>
                )}

                {activeStep === 1 && (
                  <div className="story-visual">
                    <div className="story-frame-box">
                      {sampleClip ? (
                        <img src={sampleClip.thumb_url} alt={sampleClip.name} />
                      ) : (
                        <div className="story-frame-fallback">SCAN</div>
                      )}
                      <div className="video-scanline loop" />
                      <span className="thumb-overlay-tl person">
                        {sampleClip ? sampleClip.label_zh : "目标识别"}
                      </span>
                    </div>
                  </div>
                )}

                {activeStep === 2 && (
                  <div className="story-visual">
                    <div className="story-timeline-demo">
                      <div className="story-tl-row">
                        <span style={{ color: "#6EE7B7" }}>行人</span>
                        <div className="story-tl-bar">
                          <motion.i
                            initial={{ width: "8%" }}
                            animate={{ width: "44%" }}
                            transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
                            style={{ left: "14%", background: "#10B981" }}
                          />
                        </div>
                      </div>
                      <div className="story-tl-row">
                        <span style={{ color: "#7DD3FC" }}>汽车</span>
                        <div className="story-tl-bar">
                          <motion.i
                            initial={{ width: "10%" }}
                            animate={{ width: "58%" }}
                            transition={{ duration: 0.8, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
                            style={{ left: "26%", background: "#38BDF8" }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {activeStep === 3 && (
                  <div className="story-visual" style={{ alignItems: "center", textAlign: "center" }}>
                    <div className="story-export-preview">
                      <div className="mono-tc" style={{ fontSize: "0.84rem", marginBottom: "1rem" }}>
                        {sampleClip
                          ? `${sampleClip.name} · ${formatTimecode(sampleClip.start)}–${formatTimecode(sampleClip.end)}`
                          : "00:01.20–00:04.60"}
                      </div>
                      <LightBeamButton onClick={onGoWorkbench}>
                        <Download size={14} />
                        进入工作台
                      </LightBeamButton>
                    </div>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>

            <div className="story-dots">
              {STORY_STEPS.map((st, idx) => (
                <button
                  key={st.num}
                  type="button"
                  className={`story-dot-btn ${idx === activeStep ? "active" : ""}`}
                  onClick={() => setActiveStep(idx)}
                  aria-label={`切换到第 ${st.num} 步 ${st.title}`}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="story-steps-col">
          {STORY_STEPS.map((st, idx) => {
            const Icon = st.icon;
            const isActive = idx === activeStep;
            return (
              <div
                key={st.num}
                ref={(el) => {
                  stepRefs.current[idx] = el;
                }}
                data-story-index={idx}
                role="button"
                tabIndex={0}
                className={`glass-panel story-step-card ${isActive ? "active" : ""}`}
                onClick={() => setActiveStep(idx)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setActiveStep(idx);
                  }
                }}
              >
                <div className="story-step-head">
                  <span className="story-step-num">{st.num}</span>
                  <span className="story-step-icon">
                    <Icon size={16} />
                  </span>
                </div>
                <h3>{st.title}</h3>
                <p>{st.desc}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
