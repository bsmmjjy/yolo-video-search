import { motion } from "framer-motion";

interface RevealTextProps {
  lines: string[];
  as?: "h1" | "h2" | "h3" | "p";
  className?: string;
  delay?: number;
  inView?: boolean;
}

/**
 * 电影杂志级文字逐行遮罩揭示组件。
 */
export function RevealText({
  lines,
  as = "h1",
  className = "",
  delay = 0,
  inView = false,
}: RevealTextProps) {
  const Tag = as;

  return (
    <Tag className={className}>
      {lines.map((line, idx) => (
        <span key={`${line}-${idx}`} className="reveal-line-mask">
          <motion.span
            className="reveal-line-inner"
            initial={{ y: "108%", opacity: 0.05 }}
            {...(inView
              ? {
                  whileInView: { y: "0%", opacity: 1 },
                  viewport: { once: true, amount: 0.2 },
                }
              : { animate: { y: "0%", opacity: 1 } })}
            transition={{
              duration: 0.68,
              delay: delay + idx * 0.09,
              ease: [0.16, 1, 0.3, 1],
            }}
          >
            {line}
          </motion.span>
        </span>
      ))}
    </Tag>
  );
}
