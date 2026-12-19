import React, { useState, useCallback, useEffect } from 'react';
import { ProtectedAdminRoute } from '../auth/ProtectedAdminRoute.tsx';
import { AdminErrorBoundary } from './AdminErrorBoundary.tsx';
import { AdminLoginPage } from './AdminLoginPage.tsx';
import { AdminLayout, AdminNavView } from './AdminLayout.tsx';
import { AdminDashboard } from './AdminDashboard.tsx';
import { AdminEnquiriesPage } from './AdminEnquiriesPage.tsx';
import { AdminContentPage } from './AdminContentPage.tsx';
import { AdminPortfolioPage } from './AdminPortfolioPage.tsx';
import { AdminShowreelPage } from './AdminShowreelPage.tsx';
import { AdminMediaPage } from './AdminMediaPage.tsx';
import type { AdminRoute } from '../utils/navigation.ts';

interface AdminPortalRouterProps {
  currentRoute: AdminRoute;
  onNavigateAdmin: (route: AdminRoute, options?: { replace?: boolean; search?: string }) => void;
  onReturnToPublicSite: () => void;
}

export const AdminPortalRouter: React.FC<AdminPortalRouterProps> = ({
  currentRoute,
  onNavigateAdmin,
  onReturnToPublicSite,
}) => {
  const [intendedRoute, setIntendedRoute] = useState<AdminRoute>('/admin/dashboard');
  const [portfolioView, setPortfolioView] = useState<'work' | 'case-studies'>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('view') === 'case-studies') return 'case-studies';
    }
    return 'work';
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (currentRoute === '/admin/portfolio') {
      const params = new URLSearchParams(window.location.search);
      setPortfolioView(params.get('view') === 'case-studies' ? 'case-studies' : 'work');
    }
  }, [currentRoute]);

  const handleRedirectToLogin = useCallback(
    (requestedRoute: AdminRoute) => {
      if (requestedRoute !== '/admin') {
        setIntendedRoute(requestedRoute);
      }
      onNavigateAdmin('/admin', { replace: true });
    },
    [onNavigateAdmin]
  );

  const handleNavigateInPortal = useCallback(
    (route: AdminRoute, options?: { view?: AdminNavView }) => {
      if (options?.view === 'case-studies') {
        setPortfolioView('case-studies');
        onNavigateAdmin('/admin/portfolio', { search: '?view=case-studies' });
        return;
      }
      if (options?.view === 'work') {
        setPortfolioView('work');
      }
      onNavigateAdmin(route);
    },
    [onNavigateAdmin]
  );

  const activeNavView: AdminNavView =
    currentRoute === '/admin/enquiries'
      ? 'enquiries'
      : currentRoute === '/admin/content'
      ? 'content'
      : currentRoute === '/admin/portfolio'
      ? portfolioView
      : currentRoute === '/admin/showreel'
      ? 'showreel'
      : currentRoute === '/admin/media'
      ? 'media'
      : 'dashboard';

  return (
    <AdminErrorBoundary onReturnToPublicSite={onReturnToPublicSite}>
      {currentRoute === '/admin' ? (
        <AdminLoginPage
          onSuccessRedirect={() => {
            const target = intendedRoute && intendedRoute !== '/admin' ? intendedRoute : '/admin/dashboard';
            onNavigateAdmin(target, { replace: true });
          }}
          onReturnToPublicSite={onReturnToPublicSite}
        />
      ) : (
        <ProtectedAdminRoute
          currentRoute={currentRoute}
          onRedirectToLogin={handleRedirectToLogin}
          onNavigateHome={onReturnToPublicSite}
        >
          <AdminLayout
            currentRoute={currentRoute}
            activeView={activeNavView}
            onNavigateAdmin={handleNavigateInPortal}
            onNavigatePublic={onReturnToPublicSite}
          >
            {currentRoute === '/admin/dashboard' && (
              <AdminDashboard onNavigateAdmin={handleNavigateInPortal} />
            )}
            {currentRoute === '/admin/enquiries' && <AdminEnquiriesPage />}
            {currentRoute === '/admin/content' && <AdminContentPage />}
            {currentRoute === '/admin/portfolio' && (
              <AdminPortfolioPage mode={portfolioView} />
            )}
            {currentRoute === '/admin/showreel' && <AdminShowreelPage />}
            {currentRoute === '/admin/media' && <AdminMediaPage />}
          </AdminLayout>
        </ProtectedAdminRoute>
      )}
    </AdminErrorBoundary>
  );
};
