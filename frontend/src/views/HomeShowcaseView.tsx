import { ArrowUpRight } from "lucide-react";
import type { ClipItem, LibrarySummary } from "../api/types";
import { ActionLink } from "../components/ActionLink";
import { ClipMarquee } from "../components/ClipMarquee";
import { StickyHorizontalReel } from "../components/HorizontalFilmstrip";
import { ParallaxHero } from "../components/ParallaxHero";
import { ScrollReveal } from "../components/ScrollReveal";
import { ScrollStorySection } from "../components/ScrollStorySection";

interface HomeShowcaseViewProps {
  summary: LibrarySummary;
  featuredClips: ClipItem[];
  onEnterWorkbench: () => void;
  onEnterLibrary: () => void;
  onSelectClip: (clip: ClipItem) => void;
}

/**
 * 首页 `/`：全屏电影海报首屏 → 无框连续画格带 → 杂志编号流程 → 接触印相分镜画廊 → 超大衬线入口。
 */
export function HomeShowcaseView({
  summary,
  featuredClips,
  onEnterWorkbench,
  onEnterLibrary,
  onSelectClip,
}: HomeShowcaseViewProps) {
  const heroClip = featuredClips[0] ?? null;

  return (
    <div>
      <ParallaxHero
        summary={summary}
        heroClip={heroClip}
        onEnterWorkbench={onEnterWorkbench}
        onEnterLibrary={onEnterLibrary}
        onPlayHeroClip={onSelectClip}
      />

      <ScrollReveal mask>
        <ClipMarquee
          clips={featuredClips}
          onSelectClip={onSelectClip}
          onGoLibrary={onEnterLibrary}
        />
      </ScrollReveal>

      <ScrollStorySection
        sampleClip={heroClip}
        onGoWorkbench={onEnterWorkbench}
      />

      <StickyHorizontalReel
        clips={featuredClips}
        onSelectClip={onSelectClip}
      />

      <ScrollReveal>
        <section className="closing-monument">
          <div className="page-wrap">
            <div className="chapter-index" style={{ marginBottom: "1.1rem" }}>
              04 / NEXT STEP
            </div>

            <div>
              <button
                type="button"
                className="closing-giant-link"
                onClick={onEnterWorkbench}
              >
                <span>进入检索工作台</span>
                <span className="closing-arrow" aria-hidden="true">
                  <ArrowUpRight size={44} strokeWidth={1.6} />
                </span>
              </button>
            </div>

            <div
              style={{
                marginTop: "1.8rem",
                display: "flex",
                alignItems: "center",
                gap: "2rem",
                flexWrap: "wrap",
              }}
            >
              <ActionLink variant="link" arrow="up-right" onClick={onEnterLibrary}>
                打开素材库 ({summary.total_videos} 条视频)
              </ActionLink>
              <span className="mono" style={{ fontSize: "0.78rem", color: "var(--ink-muted)" }}>
                已索引 {summary.total_clips} 段可导出片段
              </span>
            </div>
          </div>
        </section>
      </ScrollReveal>
    </div>
  );
}
