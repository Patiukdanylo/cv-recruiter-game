import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ReconnectBanner } from './components/ReconnectBanner';
import { Host } from './routes/Host';
import { Join } from './routes/Join';
import { Play } from './routes/Play';
import { useUi } from './store/ui';

const Scene3D = lazy(() => import('./three/Scene3D'));

function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') ?? c.getContext('webgl'));
  } catch {
    return false;
  }
}

/** Keeps ui.role in sync with the route. Only the host sees the 3D hall; players get the flat 2D UI. */
function RoleSync() {
  const { pathname } = useLocation();
  useEffect(() => {
    const host = pathname.startsWith('/host');
    useUi.getState().set({ role: host ? 'host' : 'player', ...(host ? {} : { room3d: 'off' as const }) });
  }, [pathname]);
  return null;
}

export function App() {
  const room3d = useUi((s) => s.room3d);
  useEffect(() => {
    if (!hasWebGL() || new URLSearchParams(window.location.search).has('no3d')) useUi.getState().set({ room3d: 'off' });
  }, []);
  return (
    <BrowserRouter>
      <RoleSync />
      {room3d === 'on' && (
        <Suspense fallback={null}>
          <Scene3D />
        </Suspense>
      )}
      <ReconnectBanner />
      <Routes>
        <Route path="/" element={<Join />} />
        <Route path="/join" element={<Join />} />
        <Route path="/play" element={<Play />} />
        <Route path="/host" element={<Host />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
