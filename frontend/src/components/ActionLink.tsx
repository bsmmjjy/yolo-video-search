import { ArrowRight, ArrowUpRight } from "lucide-react";
import type { ReactNode } from "react";

interface ActionLinkProps {
  children: ReactNode;
  variant?: "link" | "solid" | "outline";
  arrow?: "right" | "up-right" | "none";
  onClick?: () => void;
  disabled?: boolean;
  href?: string;
  download?: boolean;
  fullWidth?: boolean;
  className?: string;
  type?: "button" | "submit" | "reset";
}

/**
 * 剪辑台 × 杂志风交互触发组件（替代旧发光光束按钮）：
 * - link：下划线滑动展开文字链接
 * - solid：直角钨丝橙纯色块按钮
 * - outline：1px 细线直角按钮
 */
export function ActionLink({
  children,
  variant = "link",
  arrow = "none",
  onClick,
  disabled = false,
  href,
  download = false,
  fullWidth = false,
  className = "",
  type = "button",
}: ActionLinkProps) {
  const variantCls =
    variant === "solid"
      ? "action-solid"
      : variant === "outline"
        ? "action-outline"
        : "action-link";

  const classes = [
    variantCls,
    fullWidth ? "action-full" : "",
    disabled ? "is-disabled" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  const arrowEl =
    arrow === "right" ? (
      <span className="action-arrow" aria-hidden="true">
        <ArrowRight size={15} />
      </span>
    ) : arrow === "up-right" ? (
      <span className="action-arrow" aria-hidden="true">
        <ArrowUpRight size={15} />
      </span>
    ) : null;

  if (href && !disabled) {
    return (
      <a href={href} download={download} className={classes}>
        {children}
        {arrowEl}
      </a>
    );
  }

  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={classes}
    >
      {children}
      {arrowEl}
    </button>
  );
}
