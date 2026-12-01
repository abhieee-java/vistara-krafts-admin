import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../context/StoreContext';
import { Menu, LogOut, Wifi, Rocket, Key, Mail } from 'lucide-react';
import { ChangePasswordModal } from '../common/ChangePasswordModal';

interface HeaderProps {
  currentTab: string;
  onOpenMobileMenu: () => void;
  unreadEmailCount?: number;
  onOpenInbox?: () => void;
}

export const Header: React.FC<HeaderProps> = ({ currentTab, onOpenMobileMenu, unreadEmailCount = 0, onOpenInbox }) => {
  const { user, logout } = useAuth();
  const { publishToStorefront, isPublishing, lastPublishedVersion, lastPublishedAt, dbConnectionState } = useStore();
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);

  const getTabTitle = (tab: string) => {
    switch (tab) {
      case 'dashboard':
        return 'Executive Overview';
      case 'products':
        return 'Products & Catalog';
      case 'inventory':
        return 'Inventory & Stock';
      case 'orders':
        return 'Orders & Dispatch';
      case 'inbox':
        return 'Inbox & Emails';
      case 'grievances':
        return 'Grievances & Deletion Requests';
      case 'customers':
        return 'Customer Directory';
      case 'promotions':
        return 'Coupons & Banners';
      case 'analytics':
        return 'Sales Analytics';
      case 'security':
        return 'Security & Logs';
      case 'system':
        return 'System Health';
      case 'settings':
        return 'Store Settings';
      default:
        return 'Owner Portal';
    }
  };

  const getTabSubtitle = (tab: string) => {
    switch (tab) {
      case 'dashboard':
        return 'Atelier Command Center • Vistāra Krafts';
      case 'products':
        return 'Optical resin, bridal keepsakes & raw materials';
      case 'inventory':
        return 'Real-time stock auditing & threshold management';
      case 'orders':
        return 'Garland bookings & Pan-India express dispatch';
      case 'inbox':
        return 'Resend Inbound emails & direct customer replies';
      case 'grievances':
        return 'Support requests, complaints, reports & 90-day account deletions';
      case 'customers':
        return 'Verified patron directory & session tracking';
      case 'promotions':
        return 'Promotional coupon codes & announcement ribbon';
      case 'analytics':
        return 'Conversion rates, revenue metrics & volume';
      case 'security':
        return 'Bcrypt guarded owner sessions & audit trail';
      case 'system':
        return 'Supabase PostgreSQL & Cloudinary telemetry';
      case 'settings':
        return 'Brand identity, shipping logistics & tax rules';
      default:
        return 'Vistāra Krafts Administration';
    }
  };

  const getMobileTitle = (tab: string) => {
    switch (tab) {
      case 'dashboard':
        return 'Overview';
      case 'products':
        return 'Products';
      case 'inventory':
        return 'Inventory';
      case 'orders':
        return 'Orders';
      case 'inbox':
        return 'Inbox';
      case 'grievances':
        return 'Grievances';
      case 'customers':
        return 'Patrons';
      case 'promotions':
        return 'Coupons';
      case 'analytics':
        return 'Analytics';
      case 'security':
        return 'Security';
      case 'system':
        return 'System';
      case 'settings':
        return 'Settings';
      default:
        return 'Owner Portal';
    }
  };

  return (
    <header className="sticky top-0 z-30 bg-[#f9f8f5]/90 backdrop-blur-md border-b border-[#e6e2d8] px-3 sm:px-6 lg:px-8 py-3 flex items-center justify-between">
      {/* Left section: mobile button & tab heading */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <button
          onClick={onOpenMobileMenu}
          className="p-2 -ml-1 text-gray-700 hover:bg-gray-200/60 rounded-xl lg:hidden active:scale-95 transition-transform"
          aria-label="Open navigation menu"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div className="min-w-0">
          <h2 className="font-serif font-bold text-base sm:text-lg text-[#1c1b18] leading-tight truncate">
            <span className="sm:hidden">{getMobileTitle(currentTab)}</span>
            <span className="hidden sm:inline">{getTabTitle(currentTab)}</span>
          </h2>
          <p className="text-[10px] text-gray-500 hidden sm:block truncate">
            {getTabSubtitle(currentTab)}
          </p>
        </div>
      </div>

      {/* Right section: System state & Owner Profile */}
      <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
        {onOpenInbox && (
          <button
            type="button"
            onClick={onOpenInbox}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-[11px] font-semibold transition-all ${
              unreadEmailCount > 0
                ? 'bg-[#fcf8ef] border-[#cda851] text-[#8a611c] shadow-xs hover:bg-[#f7eed8]'
                : 'bg-white border-[#e6e1d6] text-[#6e6a61] hover:text-[#1c1b18]'
            }`}
            title="Open Store Inbox"
          >
            <Mail className="w-3.5 h-3.5 text-[#8a611c]" />
            <span className="hidden md:inline">Inbox</span>
            {unreadEmailCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-[#cda851] text-[#1c1b18] text-[10px] font-black leading-tight">
                {unreadEmailCount}
              </span>
            )}
          </button>
        )}
        {/* Service Readiness Pill (Live Telemetry) */}
        <div className={`hidden lg:flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[10px] font-semibold shadow-2xs transition-all ${
          dbConnectionState === 'connected'
            ? 'bg-emerald-50 border-emerald-200/80 text-emerald-800'
            : dbConnectionState === 'syncing'
            ? 'bg-amber-50 border-amber-200/80 text-amber-800'
            : 'bg-red-50 border-red-200/80 text-red-800'
        }`}>
          <span className={`w-1.5 h-1.5 rounded-full ${
            dbConnectionState === 'connected'
              ? 'bg-emerald-500 animate-pulse shadow-[0_0_6px_rgba(16,185,129,0.8)]'
              : dbConnectionState === 'syncing'
              ? 'bg-amber-500 animate-spin'
              : 'bg-red-500'
          }`} />
          <span>
            {dbConnectionState === 'connected'
              ? 'Live Supabase Connected'
              : dbConnectionState === 'syncing'
              ? 'Syncing Database...'
              : 'Supabase Offline'}
          </span>
        </div>

        {/* Publish to Live Storefront Button */}
        <button
          onClick={() => publishToStorefront()}
          disabled={isPublishing}
          className="interactive-btn group relative inline-flex items-center justify-center gap-2 px-3 sm:px-4 py-1.5 rounded-full bg-gradient-to-r from-[#9e3322] via-[#b33a27] to-[#7f2617] hover:from-[#b33a27] hover:to-[#6b1e11] text-white text-xs font-semibold shadow-[0_2px_12px_rgba(158,51,34,0.35)] hover:shadow-[0_4px_20px_rgba(158,51,34,0.5)] active:scale-95 disabled:opacity-60 disabled:cursor-not-allowed transition-all cursor-pointer overflow-hidden"
          title={lastPublishedAt ? `Published: ${new Date(lastPublishedAt).toLocaleTimeString()}` : 'Deploy latest catalog & settings in-place to customer storefront'}
        >
          <span className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/25 to-transparent transition-transform duration-700 ease-out group-hover:translate-x-full" />
          {isPublishing ? (
            <>
              <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              <span>Publishing...</span>
            </>
          ) : (
            <>
              <Rocket className="w-3.5 h-3.5 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 text-amber-200" />
              <span className="hidden sm:inline">Publish to Live Storefront</span>
              <span className="sm:hidden">Publish</span>
              {lastPublishedVersion && (
                <span className="hidden md:inline-flex items-center px-1.5 py-0.2 rounded-full bg-black/20 text-[9px] font-mono opacity-80">
                  v{String(lastPublishedVersion).slice(-4)}
                </span>
              )}
            </>
          )}
        </button>

        {/* Owner Info & Logout */}
        <div className="flex items-center gap-1 sm:gap-2 pl-2 border-l border-[#e6e2d8]">
          <div className="hidden md:block text-right">
            <div className="text-xs font-semibold text-[#1c1b18]">
              {user?.name || 'Store Owner'}
            </div>
            <div className="text-[10px] text-gray-500 font-medium">Single Owner</div>
          </div>

          {/* Change Password Button */}
          <button
            onClick={() => setIsPasswordModalOpen(true)}
            title="Change Master Admin Password"
            className="p-2 text-gray-600 hover:text-[#1c1b18] hover:bg-amber-100/60 rounded-xl transition-all active:scale-95 flex items-center gap-1.5 text-xs font-medium cursor-pointer"
            aria-label="Change master admin password"
          >
            <Key className="w-4 h-4 text-[#cda851]" />
            <span className="hidden xl:inline text-[11px]">Change Password</span>
          </button>

          <button
            onClick={logout}
            title="Log out of Owner Portal"
            className="p-2 text-gray-500 hover:text-red-700 hover:bg-red-50 rounded-xl transition-all active:scale-95 cursor-pointer"
            aria-label="Log out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Change Master Password Modal */}
      <ChangePasswordModal
        isOpen={isPasswordModalOpen}
        onClose={() => setIsPasswordModalOpen(false)}
      />
    </header>
  );
};
