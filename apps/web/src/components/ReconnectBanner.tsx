import { useUi } from '../store/ui';

export function ReconnectBanner() {
  const connection = useUi((s) => s.connection);
  if (connection === 'online') return null;
  return (
    <div
      role="status"
      className="fixed left-1/2 top-[calc(12px+env(safe-area-inset-top,0px))] z-10 -translate-x-1/2 rounded-full bg-text px-4 py-2 text-[14px] font-bold text-white shadow-panel"
    >
      Reconnecting… your answers are safe.
    </div>
  );
}
