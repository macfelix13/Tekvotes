import type { ReactNode } from "react";

interface RevealProps {
  children: ReactNode;
  className?: string;
  delayMs?: number;
}

/**
 * Visible-by-default container wrapper so below-the-fold sections never stall
 * invisible during fast scrolling, print, or static viewport captures.
 */
export function Reveal({ children, className = "" }: RevealProps) {
  return <div className={className}>{children}</div>;
}
