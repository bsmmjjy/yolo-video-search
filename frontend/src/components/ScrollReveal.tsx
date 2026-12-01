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
 * 电影杂志风直角滚动渐显组件。
 */
export function ScrollReveal({
  children,
  delay = 0,
  y = 22,
  mask = false,
  className = "",
}: ScrollRevealProps) {
  return (
    <motion.div
      className={className}
      initial={
        mask
          ? { opacity: 0, y, clipPath: "inset(12% 0% 0% 0%)" }
          : { opacity: 0, y }
      }
      whileInView={
        mask
          ? { opacity: 1, y: 0, clipPath: "inset(0% 0% 0% 0%)" }
          : { opacity: 1, y: 0 }
      }
      viewport={{ once: true, amount: 0.12 }}
      transition={{
        duration: 0.54,
        delay,
        ease: [0.16, 1, 0.3, 1],
      }}
    >
      {children}
    </motion.div>
  );
}
