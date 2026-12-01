import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import type { ClipItem } from "../api/types";
import { formatTimecode } from "../utils/format";
import { ActionLink } from "./ActionLink";

interface ScrollStorySectionProps {
  sampleClip: ClipItem | null;
  onGoWorkbench: () => void;
}

const STORY_STEPS = [
  {
    num: "01",
    code: "INGEST",
    title: "导入多段视频素材",
    desc: "批量拖入本地视频或载入示例片段，所有素材按编目方式集中收纳，随时准备展开分析。",
  },
  {
    num: "02",
    code: "SCAN",
    title: "定位画面中的目标",
    desc: "逐段审视视频内容，记录行人、车辆与常见目标出现的时间位置，并保留最清晰的一帧作为预览。",
  },
  {
    num: "03",
    code: "TIMELINE",
    title: "自动汇整时间区间",
    desc: "把连续出现的画面归并为整洁的时间片段，排布在清晰的多轨时间轴上，一眼看清分布节奏。",
  },
  {
    num: "04",
    code: "EXPORT",
    title: "预览并导出所需片段",
    desc: "在监视器中直接回看命中区间，或切回原片核对上下文，确认无误后直接导出干净的 MP4 片段。",
  },
] as const;

/**
 * 电影杂志编号章节工作流：左侧粘性监视框随章节遮罩切换，右侧纯 1px 横线编号目录。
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
        rootMargin: "-34% 0px -44% 0px",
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
    <section className="editorial-section">
      <div className="page-wrap">
        <div className="editorial-section-head">
          <div>
            <div className="chapter-index">02 / EDITORIAL WORKFLOW</div>
            <h2 className="chapter-heading" style={{ marginTop: "0.35rem" }}>
              剪辑检索流程
            </h2>
          </div>
          <span className="mono" style={{ fontSize: "0.78rem", color: "var(--ink-muted)" }}>
            STEP {current.num} — 04
          </span>
        </div>

        <div className="editorial-story-grid">
          <div className="editorial-story-sticky">
            <div className="editorial-frame-stage">
              <div className="editorial-stage-bar">
                <span>
                  {current.num} / {current.code}
                </span>
                <span style={{ color: "var(--ink-primary)" }}>{current.title}</span>
              </div>

              <div className="editorial-stage-media">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeStep}
                    style={{ width: "100%", height: "100%", position: "relative" }}
                    initial={{ opacity: 0, clipPath: "inset(14% 0% 0% 0%)" }}
                    animate={{ opacity: 1, clipPath: "inset(0% 0% 0% 0%)" }}
                    exit={{ opacity: 0, clipPath: "inset(0% 0% 14% 0%)" }}
                    transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
                  >
                    {activeStep === 0 && (
                      <div style={{ width: "100%", height: "100%", position: "relative" }}>
                        {sampleClip ? (
                          <img src={sampleClip.thumb_url} alt={sampleClip.name} />
                        ) : (
                          <div
                            className="mono"
                            style={{
                              width: "100%",
                              height: "100%",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              color: "var(--ink-muted)",
                              letterSpacing: "0.18em",
                            }}
                          >
                            RAW REELS
                          </div>
                        )}
                        <div className="nle-tc-overlay">
                          <span>INGEST</span>
                          <span style={{ color: "var(--accent-orange)" }}>
                            {sampleClip ? sampleClip.name : "LOCAL MEDIA"}
                          </span>
                        </div>
                      </div>
                    )}

                    {activeStep === 1 && (
                      <div style={{ width: "100%", height: "100%", position: "relative" }}>
                        {sampleClip ? (
                          <img src={sampleClip.thumb_url} alt={sampleClip.name} />
                        ) : (
                          <div
                            className="mono"
                            style={{
                              width: "100%",
                              height: "100%",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              color: "var(--ink-muted)",
                            }}
                          >
                            FRAME SCAN
                          </div>
                        )}
                        <div
                          style={{
                            position: "absolute",
                            inset: 0,
                            border: "1px solid rgba(255, 90, 31, 0.35)",
                            pointerEvents: "none",
                          }}
                        />
                        <div className="nle-tc-overlay">
                          <span className="rec-dot" />
                          <span>{sampleClip ? sampleClip.label_zh : "目标定位"}</span>
                          {sampleClip && (
                            <span style={{ color: "var(--accent-orange)" }}>
                              {sampleClip.score.toFixed(2)}
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                    {activeStep === 2 && (
                      <div
                        style={{
                          width: "100%",
                          height: "100%",
                          padding: "2rem 1.8rem",
                          display: "flex",
                          flexDirection: "column",
                          justifyContent: "center",
                          gap: "1rem",
                          background: "var(--bg-inset)",
                        }}
                      >
                        <div className="mono" style={{ fontSize: "0.72rem", color: "var(--ink-muted)", letterSpacing: "0.1em" }}>
                          TIMELINE TRACKS
                        </div>
                        <div className="nle-track-row">
                          <span className="nle-track-name" style={{ color: "var(--track-person)" }}>
                            行人
                          </span>
                          <div className="nle-track-lane">
                            <motion.div
                              initial={{ width: "4%" }}
                              animate={{ width: "38%" }}
                              transition={{ duration: 0.72, ease: [0.16, 1, 0.3, 1] }}
                              style={{
                                position: "absolute",
                                left: "12%",
                                top: 3,
                                bottom: 3,
                                background: "var(--track-person)",
                              }}
                            />
                            <motion.div
                              initial={{ width: "4%" }}
                              animate={{ width: "22%" }}
                              transition={{ duration: 0.65, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
                              style={{
                                position: "absolute",
                                left: "64%",
                                top: 3,
                                bottom: 3,
                                background: "var(--track-person)",
                              }}
                            />
                          </div>
                        </div>

                        <div className="nle-track-row">
                          <span className="nle-track-name" style={{ color: "var(--track-car)" }}>
                            汽车
                          </span>
                          <div className="nle-track-lane">
                            <motion.div
                              initial={{ width: "6%" }}
                              animate={{ width: "54%" }}
                              transition={{ duration: 0.8, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
                              style={{
                                position: "absolute",
                                left: "24%",
                                top: 3,
                                bottom: 3,
                                background: "var(--track-car)",
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    {activeStep === 3 && (
                      <div
                        style={{
                          width: "100%",
                          height: "100%",
                          padding: "2rem",
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: "1.1rem",
                          background: "var(--bg-inset)",
                          textAlign: "center",
                        }}
                      >
                        <div className="mono" style={{ fontSize: "0.74rem", color: "var(--ink-muted)", letterSpacing: "0.12em" }}>
                          READY TO EXPORT
                        </div>
                        <div className="mono" style={{ fontSize: "0.94rem", color: "var(--ink-primary)" }}>
                          {sampleClip
                            ? `${sampleClip.name} · ${formatTimecode(sampleClip.start)} — ${formatTimecode(sampleClip.end)}`
                            : "00:01.20 — 00:04.60"}
                        </div>
                        <ActionLink variant="solid" arrow="right" onClick={onGoWorkbench}>
                          进入工作台
                        </ActionLink>
                      </div>
                    )}
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          </div>

          <div className="editorial-chapter-list">
            {STORY_STEPS.map((st, idx) => {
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
                  className={`editorial-chapter-row ${isActive ? "active" : ""}`}
                  onClick={() => setActiveStep(idx)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setActiveStep(idx);
                    }
                  }}
                >
                  <div className="editorial-chapter-num">
                    {st.num} — {st.code}
                  </div>
                  <h3>{st.title}</h3>
                  <p>{st.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
