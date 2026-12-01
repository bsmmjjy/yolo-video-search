import { AnimatePresence, motion } from "framer-motion";
import type { ReactNode } from "react";

interface PageTransitionMaskProps {
  routeKey: string;
  children: ReactNode;
}

/**
 * 直角遮罩擦除路由转场容器（无圆角、钨丝橙水平扫描细线）。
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
          clipPath: "inset(0% 0% 6% 0%)",
          y: 10,
        }}
        animate={{
          opacity: 1,
          clipPath: "inset(0% 0% 0% 0%)",
          y: 0,
        }}
        exit={{
          opacity: 0,
          clipPath: "inset(4% 0% 0% 0%)",
          y: -8,
        }}
        transition={{
          duration: 0.34,
          ease: [0.16, 1, 0.3, 1],
        }}
      >
        <motion.div
          className="route-wipe-line"
          initial={{ top: "0%", opacity: 0.9 }}
          animate={{ top: "100%", opacity: 0 }}
          transition={{ duration: 0.46, ease: [0.16, 1, 0.3, 1] }}
          aria-hidden="true"
        />
        {children}
      </motion.div>
    </AnimatePresence>
  );
}
