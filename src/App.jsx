import React, { useState, useEffect, useCallback, lazy, Suspense } from 'react';
import { StoreProvider } from './utils/storeContext';
import { CustomerStorefront } from './pages/CustomerStorefront';

const AdminPortal = lazy(() =>
  import('./pages/AdminPortal').then((m) => ({ default: m.AdminPortal }))
);
const StaffPortal = lazy(() =>
  import('./pages/StaffPortal').then((m) => ({ default: m.StaffPortal }))
);

function normalizePath(pathname) {
  const clean = (pathname || '/').replace(/\/+$/, '') || '/';
  if (clean === '/admin' || clean === '/staff') return clean;
  return '/';
}

function PortalFallback() {
  return (
    <div className="min-h-screen bg-[#0B0B0D] text-[#B3B3BD] flex items-center justify-center text-xs font-bold">
      Loading portal...
    </div>
  );
}

export function App() {
  const [route, setRoute] = useState(() => normalizePath(window.location.pathname));

  useEffect(() => {
    const onPopState = () => {
      setRoute(normalizePath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((to) => {
    const target = normalizePath(to);
    if (window.location.pathname !== target) {
      window.history.pushState({}, '', target);
    }
    setRoute(target);
    window.scrollTo({ top: 0 });
  }, []);

  return (
    <StoreProvider>
      {route === '/admin' ? (
        <Suspense fallback={<PortalFallback />}>
          <AdminPortal onNavigate={navigate} />
        </Suspense>
      ) : route === '/staff' ? (
        <Suspense fallback={<PortalFallback />}>
          <StaffPortal onNavigate={navigate} />
        </Suspense>
      ) : (
        <CustomerStorefront onNavigate={navigate} />
      )}
    </StoreProvider>
  );
}

export default App;
