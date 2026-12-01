import type { LibrarySummary } from "../api/types";
import { useAnimatedNumber } from "../hooks/useAnimatedNumber";
import { formatDuration } from "../utils/format";

interface KpiRibbonProps {
  summary: LibrarySummary;
}

/**
 * 一行 5 列大号衬线数字 + 1px 细竖线统计带（零卡片）。
 */
export function KpiRibbon({ summary }: KpiRibbonProps) {
  const totalVideos = Math.round(useAnimatedNumber(summary.total_videos));
  const indexedVideos = Math.round(useAnimatedNumber(summary.indexed_videos));
  const waitVideos = Math.round(
    useAnimatedNumber(summary.pending_videos + summary.needs_update_videos),
  );
  const totalDuration = useAnimatedNumber(summary.total_duration);
  const totalClips = Math.round(useAnimatedNumber(summary.total_clips));

  const units = [
    {
      label: "01 / 素材总数",
      value: String(totalVideos).padStart(2, "0"),
      sub: "本地视频文件",
    },
    {
      label: "02 / 已就绪",
      value: String(indexedVideos).padStart(2, "0"),
      sub: "可参与片段检索",
    },
    {
      label: "03 / 待处理",
      value: String(waitVideos).padStart(2, "0"),
      sub: summary.failed_videos > 0 ? `异常 ${summary.failed_videos} 条` : "队列空闲",
    },
    {
      label: "04 / 累计时长",
      value: formatDuration(totalDuration),
      sub: "总片长统计",
    },
    {
      label: "05 / 检出片段",
      value: String(totalClips).padStart(2, "0"),
      sub: `行人 ${summary.person_clips} · 汽车 ${summary.car_clips}`,
    },
  ];

  return (
    <section className="kpi-strip" aria-label="素材库概览统计">
      {units.map((u) => (
        <div key={u.label} className="kpi-unit">
          <div className="kpi-unit-label">{u.label}</div>
          <div className="kpi-unit-num">{u.value}</div>
          <div className="kpi-unit-sub">{u.sub}</div>
        </div>
      ))}
    </section>
  );
}
