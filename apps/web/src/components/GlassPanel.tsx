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
        className={`panel ${hidden ? 'panel-away' : ''} ${room3d === 'off' ? 'full' : ''} ${seat && room3d === 'on' ? 'in-device' : ''}`}
      >
        <div className="panel-scroll" id="panel-scroll">
          <div className="flex items-center justify-between gap-2.5">
            <div className="text-[15px] font-extrabold tracking-[-.01em]">
              Kestrel Labs <span className="font-semibold text-muted">· Talent team</span>
            </div>
            {room3d === 'on' && !seat && (
              <button ref={viewRef} type="button" className="ghost" onClick={() => set({ panelHidden: true })}>
                View room
              </button>
            )}
          </div>
          {children}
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
