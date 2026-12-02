import React, { useState, useEffect, useCallback } from 'react';
import { StoreProvider } from './utils/storeContext';
import { CustomerStorefront } from './pages/CustomerStorefront';
import { AdminPortal } from './pages/AdminPortal';
import { StaffPortal } from './pages/StaffPortal';

function normalizePath(pathname) {
  const clean = (pathname || '/').replace(/\/+$/, '') || '/';
  if (clean === '/admin' || clean === '/staff') return clean;
  return '/';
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
        <AdminPortal onNavigate={navigate} />
      ) : route === '/staff' ? (
        <StaffPortal onNavigate={navigate} />
      ) : (
        <CustomerStorefront onNavigate={navigate} />
      )}
    </StoreProvider>
  );
}

export default App;
