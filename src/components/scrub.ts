import { useRef } from "react";
import type { PointerEvent } from "react";

/**
 * Reading a chart with a mouse or a finger. A mouse previews as it moves and picks on
 * a click. A finger picks with a tap or by sliding sideways, and what it picked stays
 * after it lifts. Pair it with touch-pan-y so a swipe up or down still scrolls the page.
 */
export function useScrub({ onHover, onPick }: {
  onHover: (e: PointerEvent | null) => void;
  /** `slide` is true while a finger is moving across the chart, false for a tap or a click. */
  onPick: (e: { clientX: number; clientY: number }, slide: boolean, touch: boolean) => void;
}) {
  const down = useRef<{ x: number; sliding: boolean } | null>(null);
  const touch = useRef(false);
  return {
    onPointerDown: (e: PointerEvent) => {
      touch.current = e.pointerType === "touch";
      down.current = touch.current ? { x: e.clientX, sliding: false } : null;
    },
    onPointerMove: (e: PointerEvent) => {
      if (e.pointerType !== "touch") return onHover(e);
      const d = down.current;
      if (!d) return;
      if (Math.abs(e.clientX - d.x) > 6) d.sliding = true;
      if (d.sliding) onPick(e, true, true);
    },
    onPointerUp: () => { down.current = null; },
    onPointerCancel: () => { down.current = null; },
    onPointerLeave: () => onHover(null),
    onClick: (e: { clientX: number; clientY: number }) => onPick(e, false, touch.current),
  };
}
