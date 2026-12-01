import { FolderKanban, Play } from "lucide-react";
import type { ClipItem, LibrarySummary } from "../api/types";
import { ClipMarquee } from "../components/ClipMarquee";
import { StickyHorizontalReel } from "../components/HorizontalFilmstrip";
import { LightBeamButton } from "../components/LightBeamButton";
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

export function HomeShowcaseView({
  summary,
  featuredClips,
  onEnterWorkbench,
  onEnterLibrary,
  onSelectClip,
}: HomeShowcaseViewProps) {
  const heroClip = featuredClips[0] ?? null;

  return (
    <div className="home-showcase">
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

      <ScrollReveal>
        <ScrollStorySection
          sampleClip={heroClip}
          onGoWorkbench={onEnterWorkbench}
        />
      </ScrollReveal>

      <StickyHorizontalReel
        clips={featuredClips}
        onSelectClip={onSelectClip}
      />

      <ScrollReveal mask>
        <section className="glass-panel home-closing-cta">
          <h2>开始整理你的视频素材</h2>
          <p>进入检索工作台浏览已整理片段，或打开素材资产导入新视频。</p>
          <div style={{ display: "flex", justifyContent: "center", gap: "0.85rem", flexWrap: "wrap" }}>
            <LightBeamButton onClick={onEnterWorkbench}>
              <Play size={15} />
              进入检索工作台
            </LightBeamButton>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onEnterLibrary}
            >
              <FolderKanban size={15} />
              打开素材资产
            </button>
          </div>
        </section>
      </ScrollReveal>
    </div>
  );
}
