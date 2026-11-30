import { useEffect, useRef, type ReactNode } from 'react';
import { useUi } from '../store/ui';

type Props = { children: ReactNode; sheet?: ReactNode; label: string };

/**
 * The frosted panel: right side on laptop, bottom sheet on phone. Seated in the 3D room it becomes the screen of
 * your laptop (tablet on a phone): Scene3D maps it onto the device every frame.
 */
export function GlassPanel({ children, sheet, label }: Props) {
  const hidden = useUi((s) => s.panelHidden);
  const room3d = useUi((s) => s.room3d);
  // Seated, the look controls (Q / W / E / S) move the panel instead of View room / Back.
  const seat = useUi((s) => s.cam === 'seat');
  const set = useUi((s) => s.set);
  const backRef = useRef<HTMLButtonElement>(null);
  const viewRef = useRef<HTMLButtonElement>(null);
  const wasHidden = useRef(hidden);
  const panelRef = useRef<HTMLElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const fitRef = useRef<HTMLDivElement>(null);
  const inDevice = seat && room3d === 'on';

  // On the laptop screen nothing scrolls: shrink the content (CSS zoom) until it fits. Below MIN_FIT it scrolls.
  useEffect(() => {
    const box = scrollRef.current;
    const inner = fitRef.current;
    if (!box || !inner) return;
    if (!inDevice) {
      inner.style.zoom = '';
      return;
    }
    const MIN_FIT = 0.6;
    const fit = () => {
      inner.style.zoom = '1';
      const cs = getComputedStyle(box);
      const avail = box.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      const z = Math.max(MIN_FIT, Math.min(1, (avail - 2) / inner.offsetHeight));
      inner.style.zoom = String(z);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(box);
    ro.observe(inner);
    return () => ro.disconnect();
  }, [inDevice]);

  // React 18 has no `inert` prop: set it directly so a hidden panel can't be tabbed into.
  useEffect(() => {
    panelRef.current?.toggleAttribute('inert', hidden);
  }, [hidden]);

  useEffect(() => {
    if (hidden) backRef.current?.focus();
    else if (wasHidden.current) viewRef.current?.focus();
    wasHidden.current = hidden;
  }, [hidden]);

  return (
    <>
      <aside
        ref={panelRef}
        id="panel"
        aria-label={label}
        className={`panel ${hidden ? 'panel-away' : ''} ${room3d === 'off' ? 'full' : ''} ${inDevice ? 'in-device' : ''}`}
      >
        <div className="panel-scroll" id="panel-scroll" ref={scrollRef}>
          <div ref={fitRef} className="flex flex-col gap-[inherit]">
            {!seat && (
              <div className="flex items-center justify-between gap-2.5">
                <div className="text-[15px] font-extrabold tracking-[-.01em]">
                  Kestrel Labs <span className="font-semibold text-muted">· Talent team</span>
                </div>
                {room3d === 'on' && (
                  <button ref={viewRef} type="button" className="ghost" onClick={() => set({ panelHidden: true })}>
                    View room
                  </button>
                )}
              </div>
            )}
            {children}
          </div>
        </div>
        {sheet}
      </aside>
      {hidden && !seat && (
        <button ref={backRef} type="button" className="room-btn" onClick={() => set({ panelHidden: false })}>
          Back to the quiz
        </button>
      )}
    </>
  );
}
