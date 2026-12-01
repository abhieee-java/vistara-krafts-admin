import React, { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { StoreProvider } from './context/StoreContext';
import { RouterProvider, useRouter } from './context/RouterContext';
import { Login } from './pages/Login';
import { Dashboard } from './pages/Dashboard';
import { Products } from './pages/Products';
import { Inventory } from './pages/Inventory';
import { Orders } from './pages/Orders';
import { Inbox } from './pages/Inbox';
import { Grievances } from './pages/Grievances';
import { Customers } from './pages/Customers';
import { Promotions } from './pages/Promotions';
import { Analytics } from './pages/Analytics';
import { Security } from './pages/Security';
import { SystemHealth } from './pages/SystemHealth';
import { Settings } from './pages/Settings';
import { Sidebar } from './components/layout/Sidebar';
import { Header } from './components/layout/Header';
import { MobileBottomNav } from './components/layout/MobileBottomNav';
import { ToastContainer } from './components/common/Toast';
import { Order } from './types';
import { useStore } from './context/StoreContext';
import { inboundEmailService } from './services/inboundEmailService';

const AdminPortalApp: React.FC = () => {
  const { isAuthenticated, isLoading, user } = useAuth();
  const { refreshFromDb, dpdpTickets, deletionRequests } = useStore();
  const openGrievancesCount =
    dpdpTickets.filter((t) => t.status !== 'resolved').length +
    deletionRequests.filter((r) => r.status === 'pending_deletion').length;
  const { currentTab, navigate } = useRouter();
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isNewProductModalOpen, setIsNewProductModalOpen] = useState(false);
  const [activeOrderForDrawer, setActiveOrderForDrawer] = useState<Order | null>(null);
  const [unreadEmailCount, setUnreadEmailCount] = useState<number>(0);

  React.useEffect(() => {
    if (isAuthenticated && user?.token) {
      refreshFromDb();
    }
  }, [isAuthenticated, user?.token, refreshFromDb]);

  React.useEffect(() => {
    if (!isAuthenticated || !user?.token) {
      setUnreadEmailCount(0);
      return;
    }

    let cancelled = false;
    const syncUnreadCount = async () => {
      try {
        const res = await inboundEmailService.listEmails({ limit: 50 });
        if (!cancelled) {
          setUnreadEmailCount(inboundEmailService.countUnread(res.data));
        }
      } catch {
        // Keep existing count quietly if Resend key is not configured or offline
      }
    };

    syncUnreadCount();
    const timer = window.setInterval(syncUnreadCount, 60000);
    const onSeenUpdated = () => syncUnreadCount();
    window.addEventListener('vk_inbox_seen_updated', onSeenUpdated);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener('vk_inbox_seen_updated', onSeenUpdated);
    };
  }, [isAuthenticated, user?.token]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#1c1b18] text-[#cda851] flex items-center justify-center font-serif text-lg">
        <div className="flex items-center gap-3">
          <div className="w-4 h-4 rounded-full border-2 border-[#cda851] border-t-transparent animate-spin" />
          <span>Loading Vistāra Krafts Console...</span>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Login />;
  }

  return (
    <div className="min-h-screen bg-[#f9f8f5] text-[#1c1b18] flex">
      {/* Sidebar (Desktop Permanent + Mobile Slide-out Drawer) */}
      <Sidebar
        currentTab={currentTab}
        setCurrentTab={(tab) => navigate(tab)}
        isOpen={isMobileSidebarOpen}
        setIsOpen={setIsMobileSidebarOpen}
        unreadEmailCount={unreadEmailCount}
        openGrievancesCount={openGrievancesCount}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        <Header
          currentTab={currentTab}
          onOpenMobileMenu={() => setIsMobileSidebarOpen(true)}
          unreadEmailCount={unreadEmailCount}
          onOpenInbox={() => navigate('inbox')}
        />

        {/* Main Content with responsive padding for phone screens & safe bottom spacing for mobile nav dock */}
        <main className="flex-1 px-3 py-4 sm:px-6 lg:p-8 pb-24 lg:pb-8 overflow-y-auto">
          <div key={currentTab} className="view-enter min-h-full">
            {currentTab === 'dashboard' && (
              <Dashboard
                onNavigateTab={(tab) => navigate(tab)}
                onOpenOrder={(ord) => {
                  setActiveOrderForDrawer(ord);
                  navigate('orders');
                }}
                onOpenNewProduct={() => {
                  navigate('products');
                  setIsNewProductModalOpen(true);
                }}
              />
            )}

            {currentTab === 'products' && (
              <Products
                onOpenNewProduct={() => setIsNewProductModalOpen(true)}
                isCreateModalOpen={isNewProductModalOpen}
                setIsCreateModalOpen={setIsNewProductModalOpen}
              />
            )}

            {currentTab === 'inventory' && <Inventory />}

            {currentTab === 'orders' && (
              <Orders
                selectedOrder={activeOrderForDrawer}
                setSelectedOrder={setActiveOrderForDrawer}
              />
            )}

            {currentTab === 'inbox' && (
              <Inbox onUnreadCountChange={setUnreadEmailCount} />
            )}

            {currentTab === 'grievances' && <Grievances />}

            {currentTab === 'customers' && <Customers />}

            {currentTab === 'promotions' && <Promotions />}

            {currentTab === 'analytics' && <Analytics />}

            {currentTab === 'security' && <Security />}

            {currentTab === 'system' && <SystemHealth />}

            {currentTab === 'settings' && <Settings />}
          </div>
        </main>
      </div>

      {/* Mobile Bottom Navigation Dock for Phone Screens */}
      <MobileBottomNav unreadEmailCount={unreadEmailCount} />

      {/* Global Toast Container */}
      <ToastContainer />
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <StoreProvider>
        <RouterProvider>
          <AdminPortalApp />
        </RouterProvider>
      </StoreProvider>
    </AuthProvider>
  );
};

export default App;
