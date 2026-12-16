"use client";

import { useEffect } from "react";
import Lenis from "lenis";
import "lenis/dist/lenis.css";

export function LenisScroll() {
  useEffect(() => {
    const lenis = new Lenis({
      autoRaf: true,
      lerp: 0.18,
      wheelMultiplier: 1.05,
      smoothWheel: true,
      respectReducedMotion: true,
    });
    return () => {
      lenis.destroy();
    };
  }, []);

  return null;
}
