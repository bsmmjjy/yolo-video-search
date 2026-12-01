import { motion } from "framer-motion";
import type { ReactNode } from "react";

interface ScrollRevealProps {
  children: ReactNode;
  delay?: number;
  y?: number;
  mask?: boolean;
  className?: string;
}

/**
 * 通用滚动渐显组件（支持 clip-path 遮罩展开揭幕）。
 */
export function ScrollReveal({
  children,
  delay = 0,
  y = 26,
  mask = false,
  className = "",
}: ScrollRevealProps) {
  return (
    <motion.div
      className={className}
      initial={
        mask
          ? { opacity: 0, y, clipPath: "inset(14% 0% 0% 0% round 14px)" }
          : { opacity: 0, y }
      }
      whileInView={
        mask
          ? { opacity: 1, y: 0, clipPath: "inset(0% 0% 0% 0% round 0px)" }
          : { opacity: 1, y: 0 }
      }
      viewport={{ once: true, amount: 0.12 }}
      transition={{
        duration: 0.56,
        delay,
        ease: [0.16, 1, 0.3, 1],
      }}
    >
      {children}
    </motion.div>
  );
}
