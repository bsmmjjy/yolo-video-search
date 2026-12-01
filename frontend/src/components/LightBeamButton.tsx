import { motion } from "framer-motion";
import type { ReactNode } from "react";

interface LightBeamButtonProps {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  href?: string;
  download?: boolean;
  fullWidth?: boolean;
  className?: string;
  title?: string;
  type?: "button" | "submit" | "reset";
}

/**
 * 旋转光束霓虹描边主按钮（源自 Jiro Build · Light Beam Button）。
 * 采用 CSS @property + conic-gradient 驱动 60fps 边框光束巡航。
 */
export function LightBeamButton({
  children,
  onClick,
  disabled = false,
  href,
  download = false,
  fullWidth = false,
  className = "",
  title,
  type = "button",
}: LightBeamButtonProps) {
  const classes = [
    "beam-btn",
    fullWidth ? "beam-btn-full" : "",
    disabled ? "is-disabled" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  if (href && !disabled) {
    return (
      <motion.a
        href={href}
        download={download}
        className={classes}
        title={title}
        whileHover={{ scale: 1.018 }}
        whileTap={{ scale: 0.97 }}
        transition={{ duration: 0.16 }}
      >
        <span className="beam-btn-inner">{children}</span>
      </motion.a>
    );
  }

  return (
    <motion.button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={classes}
      title={title}
      whileHover={disabled ? undefined : { scale: 1.018 }}
      whileTap={disabled ? undefined : { scale: 0.97 }}
      transition={{ duration: 0.16 }}
    >
      <span className="beam-btn-inner">{children}</span>
    </motion.button>
  );
}
