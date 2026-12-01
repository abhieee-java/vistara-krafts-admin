import React from 'react';
import {
  LayoutDashboard,
  Package,
  Boxes,
  ShoppingBag,
  Users,
  Ticket,
  BarChart3,
  ShieldCheck,
  Activity,
  Settings,
  ExternalLink,
  Sparkles,
  Mail,
  X
} from 'lucide-react';

interface SidebarProps {
  currentTab: string;
  setCurrentTab: (tab: string) => void;
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  unreadEmailCount?: number;
  openGrievancesCount?: number;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  setCurrentTab,
  isOpen,
  setIsOpen,
  unreadEmailCount = 0,
  openGrievancesCount = 0
}) => {
  React.useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'products', label: 'Products & Catalog', icon: Package },
    { id: 'inventory', label: 'Inventory & Stock', icon: Boxes },
    { id: 'orders', label: 'Orders & Dispatch', icon: ShoppingBag },
    { id: 'inbox', label: 'Inbox & Emails', icon: Mail, badge: unreadEmailCount > 0 ? unreadEmailCount : undefined },
    { id: 'grievances', label: 'Grievances', icon: ShieldCheck, badge: openGrievancesCount > 0 ? openGrievancesCount : undefined },
    { id: 'customers', label: 'Customer Directory', icon: Users },
    { id: 'promotions', label: 'Coupons & Banners', icon: Ticket },
    { id: 'analytics', label: 'Analytics & Sales', icon: BarChart3 },
    { id: 'security', label: 'Security & Logs', icon: ShieldCheck },
    { id: 'system', label: 'System Health', icon: Activity },
    { id: 'settings', label: 'Store Settings', icon: Settings }
  ];

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm lg:hidden modal-backdrop-enter"
          onClick={() => setIsOpen(false)}
        />
      )}

      <aside
        className={`fixed top-0 bottom-0 left-0 z-[60] w-64 bg-[#1c1b18] text-[#f9f8f5] flex flex-col border-r border-[#2d2a24] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] lg:translate-x-0 ${
          isOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="p-4 sm:p-5 border-b border-[#2d2a24] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#cda851] to-[#a38032] flex items-center justify-center text-[#1c1b18] font-serif font-black text-sm shadow-md">
              VK
            </div>
            <div>
              <h1 className="font-serif font-bold text-sm text-[#f9f8f5] tracking-wide leading-tight">
                Vistāra Krafts
              </h1>
              <span className="text-[10px] text-[#cda851] font-medium tracking-wider uppercase flex items-center gap-1">
                <Sparkles className="w-2.5 h-2.5" />
                Owner Portal
              </span>
            </div>
          </div>
          {/* Mobile close button */}
          <button
            onClick={() => setIsOpen(false)}
            className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-[#282622] lg:hidden"
            aria-label="Close menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation List */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          <div className="px-3 pb-2 text-[10px] uppercase font-bold text-[#8a857b] tracking-wider">
            Store Management
          </div>
          {navItems.map((item: { id: string; label: string; icon: React.ElementType; badge?: number }) => {
            const Icon = item.icon;
            const isActive = currentTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setCurrentTab(item.id);
                  setIsOpen(false);
                }}
                className={`w-full group flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-medium transition-all duration-200 active:scale-[0.98] ${
                  isActive
                    ? 'bg-[#cda851] text-[#1c1b18] font-semibold shadow-md translate-x-1'
                    : 'text-[#d6d2c8] hover:bg-[#282622] hover:text-white hover:translate-x-1'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className={`w-4 h-4 shrink-0 transition-transform duration-200 group-hover:scale-110 ${isActive ? 'text-[#1c1b18]' : 'text-[#a6a092]'}`} />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span className={`px-1.5 py-0.5 min-w-[20px] rounded-full text-[10px] font-bold text-center shrink-0 ${
                    isActive ? 'bg-[#1c1b18] text-[#cda851]' : 'bg-[#cda851] text-[#1c1b18]'
                  }`}>
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Live Storefront Link Button */}
        <div className="p-3 border-t border-[#2d2a24] bg-[#161513]">
          <a
            href="https://vistara-krafts.vercel.app"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between w-full px-3 py-2 rounded-xl text-xs text-[#cda851] bg-[#23211d] hover:bg-[#2c2924] border border-[#3d3830] transition-colors"
          >
            <span className="font-medium">View Live Storefront</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <div className="mt-2 text-[10px] text-center text-[#7a756b]">
            Single-Owner Mode • v1.0.0
          </div>
        </div>
      </aside>
    </>
  );
};
