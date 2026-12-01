import { AnimatePresence, motion } from "framer-motion";
import type { ReactNode } from "react";

interface PageTransitionMaskProps {
  routeKey: string;
  children: ReactNode;
}

/**
 * 路由切换遮罩展开转场容器（clip-path 擦除揭幕 + 顶部流光扫屏）。
 */
export function PageTransitionMask({
  routeKey,
  children,
}: PageTransitionMaskProps) {
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={routeKey}
        className="page-transition-shell"
        initial={{
          opacity: 0,
          clipPath: "inset(0% 0% 10% 0% round 18px)",
          y: 16,
        }}
        animate={{
          opacity: 1,
          clipPath: "inset(0% 0% 0% 0% round 0px)",
          y: 0,
        }}
        exit={{
          opacity: 0,
          clipPath: "inset(8% 0% 0% 0% round 18px)",
          y: -12,
        }}
        transition={{
          duration: 0.36,
          ease: [0.16, 1, 0.3, 1],
        }}
      >
        <motion.div
          className="route-wipe-beam"
          initial={{ top: "-4px", opacity: 0.9 }}
          animate={{ top: "100%", opacity: 0 }}
          transition={{ duration: 0.45, ease: "easeOut" }}
          aria-hidden="true"
        />
        {children}
      </motion.div>
    </AnimatePresence>
  );
}
