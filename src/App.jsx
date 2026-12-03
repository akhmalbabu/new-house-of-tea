import React, { useState, useEffect, useCallback, lazy, Suspense, Component } from 'react';
import { StoreProvider } from './utils/storeContext';
import { CustomerStorefront } from './pages/CustomerStorefront';

const AdminPortal = lazy(() =>
  import('./pages/AdminPortal').then((m) => ({ default: m.AdminPortal }))
);
const StaffPortal = lazy(() =>
  import('./pages/StaffPortal').then((m) => ({ default: m.StaffPortal }))
);

class AppErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0B0B0D] text-white flex flex-col items-center justify-center p-6 text-center space-y-4">
          <div className="app-card p-6 max-w-sm w-full space-y-3">
            <h1 className="text-base font-extrabold text-white">Something went wrong</h1>
            <p className="text-xs text-[#B3B3BD]">
              Tap below to refresh the menu and return to the app.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full py-3 rounded-full text-white text-xs font-extrabold cursor-pointer"
              style={{
                background: 'linear-gradient(135deg, #E4002B 0%, #FF6B00 100%)',
              }}
            >
              Reload App
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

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
    <AppErrorBoundary>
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
    </AppErrorBoundary>
  );
}

export default App;
