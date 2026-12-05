"use client";

import { useEffect, useRef, type ReactNode } from "react";

type HashScrollTargetProps = {
  id: string;
  className?: string;
  children: ReactNode;
};

export default function HashScrollTarget({ id, className, children }: HashScrollTargetProps) {
  const targetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (window.location.hash !== `#${id}`) return;

    const frame = window.requestAnimationFrame(() => {
      const target = targetRef.current;
      if (!target) return;
      target.focus({ preventScroll: true });
      const scrollMarginTop = Number.parseFloat(window.getComputedStyle(target).scrollMarginTop) || 0;
      const top = target.getBoundingClientRect().top + window.scrollY - scrollMarginTop;
      window.scrollTo({ left: 0, top, behavior: "instant" });
    });

    return () => window.cancelAnimationFrame(frame);
  }, [id]);

  return <div id={id} ref={targetRef} tabIndex={-1} className={className}>{children}</div>;
}
