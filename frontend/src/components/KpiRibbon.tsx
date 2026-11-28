import { motion } from "framer-motion";
import { Activity, CheckCircle2, Clock3, Film, Layers } from "lucide-react";
import type { LibrarySummary } from "../api/types";
import { useAnimatedNumber } from "../hooks/useAnimatedNumber";
import { formatDuration } from "../utils/format";

interface KpiRibbonProps {
  summary: LibrarySummary;
}

export function KpiRibbon({ summary }: KpiRibbonProps) {
  const totalVideos = Math.round(useAnimatedNumber(summary.total_videos));
  const indexedVideos = Math.round(useAnimatedNumber(summary.indexed_videos));
  const waitVideos = Math.round(
    useAnimatedNumber(summary.pending_videos + summary.needs_update_videos),
  );
  const totalDuration = useAnimatedNumber(summary.total_duration);
  const totalClips = Math.round(useAnimatedNumber(summary.total_clips));

  const cards = [
    {
      label: "素材总数",
      value: String(totalVideos),
      sub: "SHA-256 自动内容去重",
      icon: <Film size={14} color="#38BDF8" />,
    },
    {
      label: "已索引就绪",
      value: String(indexedVideos),
      sub: "可直接参与毫秒级检索",
      icon: <CheckCircle2 size={14} color="#34D399" />,
    },
    {
      label: "待分析 / 待更新",
      value: String(waitVideos),
      sub: `异常失败 ${summary.failed_videos} 条`,
      icon: <Activity size={14} color="#F59E0B" />,
    },
    {
      label: "已分析总时长",
      value: formatDuration(totalDuration),
      sub: "支持帧级精确片段导出",
      icon: <Clock3 size={14} color="#818CF8" />,
    },
    {
      label: "已检出片段",
      value: String(totalClips),
      sub: `行人 ${summary.person_clips} · 汽车 ${summary.car_clips}`,
      icon: <Layers size={14} color="#38BDF8" />,
    },
  ];

  return (
    <div className="kpi-grid">
      {cards.map((card, idx) => (
        <motion.div
          key={card.label}
          className="glass-panel kpi-card"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            duration: 0.36,
            delay: idx * 0.055,
            ease: [0.22, 1, 0.36, 1],
          }}
          whileHover={{ y: -2 }}
        >
          <div className="kpi-label">
            <span>{card.label}</span>
            {card.icon}
          </div>
          <div className="kpi-value">{card.value}</div>
          <div className="kpi-sub">{card.sub}</div>
        </motion.div>
      ))}
    </div>
  );
}
