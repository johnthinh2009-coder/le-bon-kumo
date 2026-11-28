"use client";

import { useEffect } from "react";
/**
 * Things with [data-reveal] are marked [data-shown] once, as they enter the view (photos wipe in from the
 * bottom; the CSS does the motion). The two parallax photos use CSS scroll-driven animation where the
 * browser has it; the line scenes beside the headings follow the scroll themselves (AboutScene).
 */
export function AboutMotion() {
  useEffect(() => {
    const root = document.querySelector(".about");
    if (!root) return;
    const targets = [...root.querySelectorAll("[data-reveal]")];
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const seen = new IntersectionObserver(
      (entries) => {
        for (const entry of entries)
          if (entry.isIntersecting) {
            entry.target.setAttribute("data-shown", "");
            seen.unobserve(entry.target);
          }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    targets.forEach((target) => seen.observe(target));
    root.setAttribute("data-armed", "");
    return () => {
      seen.disconnect();
      root.removeAttribute("data-armed");
    };
  }, []);
  return null;
}
