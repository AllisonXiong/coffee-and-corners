import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Button } from "@/components/ui/button";
import {
  HEADER_COLLAPSE_DELAY_MS,
  HEADER_EXPAND_ON_LOAD_MS,
  HEADER_HOVER_PADDING_PX,
  HEADER_TOUCH_AUTO_COLLAPSE_MS,
  HEADER_TRANSITION_MS,
} from "@/lib/brand";
import { useI18n } from "@/lib/i18n";

// Only this floating title owns its timers: changing it never updates the map.
export function MapBrandHeader() {
  const { t } = useI18n();
  const [expanded, setExpanded] = useState(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hovering = useRef(false);
  const keyboardFocused = useRef(false);
  const pointerType = useRef("");

  function clearTimer() {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  }

  function collapseAfter(delay: number) {
    clearTimer();
    timer.current = setTimeout(() => {
      if (!hovering.current && !keyboardFocused.current) setExpanded(false);
      timer.current = null;
    }, delay);
  }

  useEffect(() => {
    timer.current = setTimeout(() => {
      if (!hovering.current && !keyboardFocused.current) setExpanded(false);
      timer.current = null;
    }, HEADER_EXPAND_ON_LOAD_MS);
    return () => {
      if (timer.current !== null) clearTimeout(timer.current);
    };
  }, []);

  const config = {
    "--header-hover-padding": `${HEADER_HOVER_PADDING_PX}px`,
    "--header-transition": `${HEADER_TRANSITION_MS}ms`,
  } as CSSProperties;

  return (
    <div className="map-brand-header-slot relative w-full shrink-0" data-expanded={expanded} style={config}>
      <h1 className="map-brand-header pointer-events-auto absolute top-0 left-1/2 max-w-full -translate-x-1/2 text-center"
        data-expanded={expanded}
        onPointerEnter={(event) => {
          if (event.pointerType === "touch") return;
          hovering.current = true;
          clearTimer();
          setExpanded(true);
        }}
        onPointerLeave={(event) => {
          if (event.pointerType === "touch") return;
          hovering.current = false;
          collapseAfter(HEADER_COLLAPSE_DELAY_MS);
        }}>
        <Button variant="plain" size="plain" type="button"
          className="map-brand-header-control relative block max-w-full rounded-sm bg-background font-normal text-foreground"
          aria-expanded={expanded}
          onPointerDown={(event) => { pointerType.current = event.pointerType; }}
          onFocus={(event) => {
            keyboardFocused.current = event.currentTarget.matches(":focus-visible");
            if (pointerType.current === "touch" && !keyboardFocused.current) return;
            clearTimer();
            setExpanded(true);
          }}
          onBlur={() => {
            keyboardFocused.current = false;
            clearTimer();
            if (!hovering.current) setExpanded(false);
          }}
          onClick={(event) => {
            if (pointerType.current !== "touch" || event.detail === 0) {
              clearTimer();
              setExpanded(true);
              return;
            }
            keyboardFocused.current = false;
            setExpanded(true);
            collapseAfter(HEADER_TOUCH_AUTO_COLLAPSE_MS);
          }}>
          <span className="map-brand-header-name block font-display font-semibold">{t("appName")}</span>
          <span className="map-brand-header-tagline block text-xs text-muted-foreground" aria-hidden={!expanded}>{t("tagline")}</span>
        </Button>
      </h1>
    </div>
  );
}