import React, { useState, useMemo } from 'react';
import { useStore } from '../context/StoreContext';
import { DpdpTicket, AccountDeletionRequest, DeletionSupportContactStatus } from '../types';
import { Modal } from '../components/common/Modal';
import { EmptyState } from '../components/common/EmptyState';
import {
  ShieldCheck,
  Search,
  RefreshCw,
  Clock,
  AlertTriangle,
  CheckCircle2,
  UserCheck,
  LifeBuoy,
  FileWarning,
  Trash2,
  MessageSquareWarning
} from 'lucide-react';

type CategoryTab = 'all' | 'support' | 'complaints' | 'reports' | 'deletion';
type StatusFilter = 'all' | 'new' | 'in_progress' | 'resolved';

function classifyTicketCategory(requestType: string): Exclude<CategoryTab, 'all'> {
  const lower = String(requestType || '').toLowerCase();
  if (lower.includes('deletion') || lower.includes('erasure')) return 'deletion';
  if (lower.includes('report')) return 'reports';
  if (lower.includes('support') || lower.includes('access') || lower.includes('correct') || lower.includes('nominate')) {
    return 'support';
  }
  return 'complaints';
}

function normalizeTicketStatus(status: string): Exclude<StatusFilter, 'all'> {
  const lower = String(status || '').toLowerCase();
  if (lower === 'resolved') return 'resolved';
  if (lower === 'in_progress') return 'in_progress';
  return 'new';
}

function normalizeDeletionFilterStatus(req: AccountDeletionRequest): Exclude<StatusFilter, 'all'> {
  if (req.status === 'restored' || req.status === 'completed') return 'resolved';
  if (req.supportContactStatus === 'contacted' || req.supportContactStatus === 'no_response' || req.supportContactStatus === 'resolved') {
    return 'in_progress';
  }
  return 'new';
}

function formatDateTime(isoString?: string | null): string {
  if (!isoString) return 'Recently';
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return isoString;
    return d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return String(isoString);
  }
}

function getSlaBadge(createdAtIso: string, status: string) {
  if (status === 'resolved') {
    return {
      label: 'Resolved',
      classes: 'bg-emerald-50 text-emerald-700 border-emerald-200'
    };
  }
  const created = new Date(createdAtIso).getTime();
  if (isNaN(created)) {
    return { label: '7d SLA Active', classes: 'bg-amber-50 text-amber-800 border-amber-200' };
  }
  const deadline = created + 7 * 86400000;
  const daysLeft = Math.ceil((deadline - Date.now()) / 86400000);
  if (daysLeft < 0) {
    return {
      label: `Overdue by ${Math.abs(daysLeft)}d`,
      classes: 'bg-red-50 text-red-700 border-red-200 animate-pulse'
    };
  }
  if (daysLeft <= 2) {
    return { label: `SLA: ${daysLeft}d left`, classes: 'bg-amber-50 text-amber-800 border-amber-200' };
  }
  return { label: `SLA: ${daysLeft}d left`, classes: 'bg-blue-50 text-blue-700 border-blue-200' };
}

export const Grievances: React.FC = () => {
  const {
    dpdpTickets,
    updateDpdpTicketStatus,
    refreshDpdpTickets,
    deletionRequests,
    refreshDeletionRequests,
    updateDeletionSupportStatus,
    isLoadingDb,
    addToast
  } = useStore();

  const [categoryTab, setCategoryTab] = useState<CategoryTab>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [search, setSearch] = useState<string>('');
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  const [selectedTicket, setSelectedTicket] = useState<DpdpTicket | null>(null);
  const [ticketStatusInput, setTicketStatusInput] = useState<string>('open');
  const [ticketNotesInput, setTicketNotesInput] = useState<string>('');
  const [isSavingTicket, setIsSavingTicket] = useState<boolean>(false);
  const [updatingDeletionId, setUpdatingDeletionId] = useState<string | null>(null);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await Promise.all([refreshDpdpTickets(), refreshDeletionRequests()]);
      addToast('Grievances, reports & deletion queue synced from Supabase.', 'success');
    } catch {
      addToast('Could not sync grievances from Supabase.', 'error');
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleSupportOutreachChange = async (
    req: AccountDeletionRequest,
    nextStatus: DeletionSupportContactStatus
  ) => {
    setUpdatingDeletionId(req.id);
    try {
      await updateDeletionSupportStatus(req.id, nextStatus, req.supportNotes || '');
    } catch (err: any) {
      addToast(err?.message || 'Failed to update support outreach status.', 'error');
    } finally {
      setUpdatingDeletionId(null);
    }
  };

  const handleOpenTicketModal = (ticket: DpdpTicket) => {
    setSelectedTicket(ticket);
    setTicketStatusInput(ticket.status === 'In Review (SLA <= 7 Days)' ? 'open' : (ticket.status || 'open'));
    setTicketNotesInput(ticket.resolutionNotes || '');
  };

  const handleSaveTicketStatus = async () => {
    if (!selectedTicket) return;
    setIsSavingTicket(true);
    try {
      await updateDpdpTicketStatus(selectedTicket.ticketId, ticketStatusInput, ticketNotesInput);
      setSelectedTicket(null);
    } catch (err: any) {
      addToast(err?.message || 'Could not update ticket.', 'error');
    } finally {
      setIsSavingTicket(false);
    }
  };

  const q = search.trim().toLowerCase();

  const filteredTickets = useMemo(() => {
    return dpdpTickets.filter((t) => {
      const cat = classifyTicketCategory(t.requestType);
      if (categoryTab !== 'all' && cat !== categoryTab) return false;
      if (statusFilter !== 'all' && normalizeTicketStatus(t.status) !== statusFilter) return false;
      if (!q) return true;
      return (
        t.ticketId.toLowerCase().includes(q) ||
        t.fullName.toLowerCase().includes(q) ||
        t.email.toLowerCase().includes(q) ||
        t.requestType.toLowerCase().includes(q) ||
        (t.details || '').toLowerCase().includes(q)
      );
    });
  }, [dpdpTickets, categoryTab, statusFilter, q]);

  const filteredDeletions = useMemo(() => {
    if (categoryTab !== 'all' && categoryTab !== 'deletion') return [];
    return deletionRequests.filter((r) => {
      if (statusFilter !== 'all' && normalizeDeletionFilterStatus(r) !== statusFilter) return false;
      if (!q) return true;
      return (
        (r.fullName || '').toLowerCase().includes(q) ||
        (r.email || '').toLowerCase().includes(q) ||
        (r.phone || '').toLowerCase().includes(q) ||
        (r.grievanceTicketId || '').toLowerCase().includes(q)
      );
    });
  }, [deletionRequests, categoryTab, statusFilter, q]);

  const counts = useMemo(() => {
    let support = 0;
    let complaints = 0;
    let reports = 0;
    let deletionTickets = 0;
    let openCount = 0;
    let inProgressCount = 0;
    let resolvedCount = 0;

    for (const t of dpdpTickets) {
      const cat = classifyTicketCategory(t.requestType);
      if (cat === 'support') support += 1;
      else if (cat === 'complaints') complaints += 1;
      else if (cat === 'reports') reports += 1;
      else deletionTickets += 1;

      const st = normalizeTicketStatus(t.status);
      if (st === 'new') openCount += 1;
      else if (st === 'in_progress') inProgressCount += 1;
      else resolvedCount += 1;
    }

    return {
      all: dpdpTickets.length + deletionRequests.length,
      support,
      complaints,
      reports,
      deletion: Math.max(deletionRequests.length, deletionTickets),
      newTotal: openCount + deletionRequests.filter((r) => r.status === 'pending_deletion').length,
      inProgressTotal: inProgressCount,
      resolvedTotal: resolvedCount + deletionRequests.filter((r) => r.status === 'restored' || r.status === 'completed').length
    };
  }, [dpdpTickets, deletionRequests]);

  return (
    <div className="space-y-5">
      {/* Banner */}
      <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-white border border-amber-200/80 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-[#1c1b18] text-[#cda851] shadow-xs shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-serif font-bold text-base text-[#1c1b18] flex flex-wrap items-center gap-2">
              <span>Grievances, Support &amp; Account Deletion Center</span>
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-200">
                DPDP Act 2023 • 7-Day SLA
              </span>
            </h3>
            <p className="text-xs text-gray-600 mt-0.5 max-w-2xl">
              Centralized Supabase queue for support requests, complaints, customer reports, and automated 90-day account deletion requests.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs shrink-0 font-semibold">
          <span className="px-3 py-1.5 rounded-xl bg-white border border-[#e6e2d8] text-gray-800">
            New: <strong className="text-amber-700">{counts.newTotal}</strong>
          </span>
          <span className="px-3 py-1.5 rounded-xl bg-blue-50 border border-blue-200 text-blue-900">
            In Progress: <strong>{counts.inProgressTotal}</strong>
          </span>
          <span className="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900">
            Resolved: <strong>{counts.resolvedTotal}</strong>
          </span>
          <button
            type="button"
            onClick={handleRefresh}
            disabled={isRefreshing || isLoadingDb}
            className="px-3 py-1.5 rounded-xl bg-[#1c1b18] hover:bg-black text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#cda851] ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>Sync</span>
          </button>
        </div>
      </div>

      {/* Category Tabs & Status Filters */}
      <div className="bg-white rounded-2xl border border-[#e6e2d8] p-3.5 sm:p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: `All (${counts.all})`, icon: ShieldCheck },
              { id: 'support', label: `Support (${counts.support})`, icon: LifeBuoy },
              { id: 'complaints', label: `Complaints (${counts.complaints})`, icon: MessageSquareWarning },
              { id: 'reports', label: `Reports (${counts.reports})`, icon: FileWarning },
              { id: 'deletion', label: `Account Deletion (${counts.deletion})`, icon: Trash2 }
            ] as { id: CategoryTab; label: string; icon: React.ElementType }[]
          ).map((tab) => {
            const Icon = tab.icon;
            const active = categoryTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategoryTab(tab.id)}
                className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                  active
                    ? 'bg-[#1c1b18] text-[#cda851] shadow-xs'
                    : 'bg-[#faf8f5] text-gray-600 hover:bg-[#f0ece3] border border-[#e6e2d8]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-gray-100">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by ticket ID, customer name, email, or details..."
              aria-label="Search grievances"
              className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#faf8f5] border border-[#e6e2d8] text-xs sm:text-sm text-[#1c1b18] focus:outline-none focus:border-[#cda851]"
            />
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {(
              [
                { id: 'all', label: 'All Statuses' },
                { id: 'new', label: 'New' },
                { id: 'in_progress', label: 'In Progress' },
                { id: 'resolved', label: 'Resolved' }
              ] as { id: StatusFilter; label: string }[]
            ).map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setStatusFilter(st.id)}
                className={`px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                  statusFilter === st.id
                    ? 'bg-[#cda851] text-[#1c1b18] shadow-2xs'
                    : 'bg-[#faf8f5] text-gray-600 hover:bg-[#efece4] border border-[#e6e2d8]'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Account Deletion Requests Section (Shown under All & Account Deletion tabs) */}
      {(categoryTab === 'all' || categoryTab === 'deletion') && (
        <div className="bg-white rounded-2xl border border-[#e6e2d8] p-4 sm:p-5 shadow-2xs space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-100 pb-3">
            <div>
              <h4 className="font-bold text-sm text-[#1c1b18] flex items-center gap-2">
                <span>Account Deletion Requests (90-Day Automated Lifecycle)</span>
                <span className="px-2 py-0.5 rounded-full bg-red-50 text-red-800 border border-red-200 text-[10px] font-bold">
                  {deletionRequests.filter((r) => r.status === 'pending_deletion').length} Active
                </span>
              </h4>
              <p className="text-[11.5px] text-gray-500 mt-0.5">
                Backend executes permanent deletion automatically after 90 days. Support outreach never pauses, delays, or restarts the countdown.
              </p>
            </div>
          </div>

          {filteredDeletions.length === 0 ? (
            <p className="text-xs text-gray-500 py-2">
              {deletionRequests.length === 0
                ? 'No account deletion requests recorded yet.'
                : 'No account deletion requests match your current filter.'}
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredDeletions.map((req) => {
                const statusBadge =
                  req.status === 'pending_deletion'
                    ? 'bg-red-50 text-red-800 border-red-200'
                    : req.status === 'restored'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : req.status === 'failed'
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-gray-100 text-gray-700 border-gray-200';

                return (
                  <div key={req.id} className="p-3.5 rounded-xl border border-[#eee9de] bg-[#faf8f5] space-y-2.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-[#1c1b18] truncate">{req.fullName || 'Customer'}</div>
                        <div className="text-[11px] text-gray-600 truncate">{req.email}</div>
                        {req.phone && <div className="text-[11px] text-gray-500">{req.phone}</div>}
                      </div>
                      <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase shrink-0 ${statusBadge}`}>
                        {req.status.replace('_', ' ')}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-1 border-t border-[#e6e1d6]/70 text-[11px]">
                      <div>
                        <span className="text-gray-400 block text-[10px] uppercase">Requested</span>
                        <span className="font-semibold text-gray-800">
                          {new Date(req.requestedAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                        </span>
                      </div>
                      <div>
                        <span className="text-gray-400 block text-[10px] uppercase">Scheduled</span>
                        <span className="font-semibold text-gray-800">
                          {new Date(req.scheduledDeletionAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                        </span>
                      </div>
                      <div>
                        <span className="text-gray-400 block text-[10px] uppercase">Remaining</span>
                        <span className="font-bold text-[#9e3322]">
                          {req.status === 'pending_deletion' ? `${req.remainingDays} days` : '—'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#e6e1d6]/70">
                      <label htmlFor={`del-support-${req.id}`} className="text-[11px] font-semibold text-gray-600 shrink-0">
                        Support Contact:
                      </label>
                      <select
                        id={`del-support-${req.id}`}
                        value={req.supportContactStatus}
                        disabled={updatingDeletionId === req.id}
                        onChange={(e) => handleSupportOutreachChange(req, e.target.value as DeletionSupportContactStatus)}
                        className="px-2.5 py-1 rounded-lg bg-white border border-[#d1d1d6] text-[11px] font-semibold text-[#1c1b18]"
                      >
                        <option value="pending_outreach">Pending Outreach</option>
                        <option value="contacted">Contacted</option>
                        <option value="no_response">No Response</option>
                        <option value="resolved">Feedback Logged</option>
                      </select>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Support, Complaints, Reports & DPDP Tickets */}
      {filteredTickets.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#e6e2d8] p-6">
          <EmptyState
            icon={ShieldCheck}
            title={dpdpTickets.length === 0 ? 'No Tickets Recorded' : 'No Matching Tickets'}
            description={
              dpdpTickets.length === 0
                ? 'Customer support requests, complaints, reports, and DPDP tickets submitted on the storefront will appear here.'
                : 'No tickets match your current category, status, or search filter.'
            }
            compact
            secondaryAction={
              dpdpTickets.length > 0
                ? {
                    label: 'Reset Filters',
                    onClick: () => {
                      setCategoryTab('all');
                      setStatusFilter('all');
                      setSearch('');
                    }
                  }
                : undefined
            }
          />
        </div>
      ) : (
        <>
          {/* Mobile Ticket Cards */}
          <div className="md:hidden space-y-3">
            {filteredTickets.map((t) => {
              const sla = getSlaBadge(t.createdAt, t.status);
              const isResolved = t.status === 'resolved';
              return (
                <div
                  key={t.ticketId}
                  className="bg-white border border-[#e6e2d8] rounded-2xl p-4 shadow-sm space-y-3 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-sm text-[#1c1b18]">{t.ticketId}</span>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${sla.classes}`}>
                          {sla.label}
                        </span>
                      </div>
                      <p className="text-[11px] font-bold text-gray-700 mt-1">{t.requestType}</p>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider ${
                        isResolved
                          ? 'bg-emerald-100 text-emerald-800'
                          : t.status === 'in_progress'
                          ? 'bg-blue-100 text-blue-800'
                          : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {t.status === 'In Review (SLA <= 7 Days)' ? 'New' : t.status.replace('_', ' ')}
                    </span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-gray-50/80 border border-gray-100 space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-gray-500">Customer:</span>
                      <span className="font-semibold text-gray-900">{t.fullName}</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-gray-500">Email:</span>
                      <span className="font-mono text-gray-800">{t.email}</span>
                    </div>
                    {t.mobile && (
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-gray-500">Mobile:</span>
                        <span className="font-mono text-gray-800">{t.mobile}</span>
                      </div>
                    )}
                    {t.orderId && (
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-gray-500">Order Ref:</span>
                        <span className="font-mono font-bold text-[#1c1b18]">{t.orderId}</span>
                      </div>
                    )}
                  </div>

                  <p className="text-gray-700 text-xs line-clamp-2 bg-[#faf8f5] p-2.5 rounded-xl border border-[#e6e2d8]/60">
                    "{t.details}"
                  </p>

                  {t.resolutionNotes && (
                    <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200/70 text-[11px] text-emerald-900">
                      <strong>Resolution:</strong> {t.resolutionNotes}
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-2 border-t border-gray-100">
                    <span className="text-[10px] text-gray-400">Raised: {formatDateTime(t.createdAt)}</span>
                    <button
                      type="button"
                      onClick={() => handleOpenTicketModal(t)}
                      className="px-3 py-1.5 rounded-xl bg-[#1c1b18] hover:bg-black text-white text-xs font-bold transition-all cursor-pointer shadow-xs"
                    >
                      Review &amp; Respond
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Tickets Table */}
          <div className="hidden md:block bg-white border border-[#e6e2d8] rounded-2xl shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-[#faf8f5] border-b border-[#e6e2d8] text-gray-400 font-bold uppercase text-[10px]">
                    <th className="py-3 px-4 text-left">Ticket ID &amp; SLA</th>
                    <th className="py-3 px-3 text-left">Customer</th>
                    <th className="py-3 px-3 text-left">Category &amp; Type</th>
                    <th className="py-3 px-3 text-left">Details</th>
                    <th className="py-3 px-3 text-center">Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e6e2d8]/60">
                  {filteredTickets.map((t) => {
                    const sla = getSlaBadge(t.createdAt, t.status);
                    const isResolved = t.status === 'resolved';
                    return (
                      <tr key={t.ticketId} className="hover:bg-[#faf8f5]/70 transition-colors">
                        <td className="py-3.5 px-4 align-top">
                          <div className="font-mono font-bold text-[#1c1b18]">{t.ticketId}</div>
                          <span className={`inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-bold border ${sla.classes}`}>
                            {sla.label}
                          </span>
                          <div className="text-[10px] text-gray-400 mt-1">{formatDateTime(t.createdAt)}</div>
                        </td>
                        <td className="py-3.5 px-3 align-top">
                          <div className="font-semibold text-[#1c1b18]">{t.fullName}</div>
                          <div className="text-[11px] text-gray-600 font-mono">{t.email}</div>
                          {t.mobile && <div className="text-[11px] text-gray-500">{t.mobile}</div>}
                        </td>
                        <td className="py-3.5 px-3 align-top">
                          <div className="font-semibold text-gray-800">{t.requestType}</div>
                          {t.orderId && <div className="text-[11px] font-mono text-gray-500 mt-0.5">Order: {t.orderId}</div>}
                        </td>
                        <td className="py-3.5 px-3 align-top max-w-xs">
                          <p className="text-gray-700 line-clamp-2">{t.details}</p>
                        </td>
                        <td className="py-3.5 px-3 align-top text-center">
                          <span
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider ${
                              isResolved
                                ? 'bg-emerald-100 text-emerald-800'
                                : t.status === 'in_progress'
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-amber-100 text-amber-900'
                            }`}
                          >
                            {t.status === 'In Review (SLA <= 7 Days)' ? 'New' : t.status.replace('_', ' ')}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 align-top text-right">
                          <button
                            type="button"
                            onClick={() => handleOpenTicketModal(t)}
                            className="px-3 py-1.5 rounded-xl bg-[#1c1b18] hover:bg-black text-white text-xs font-bold cursor-pointer"
                          >
                            Review
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Ticket Review & Resolution Modal */}
      {selectedTicket && (
        <Modal
          isOpen={true}
          onClose={() => setSelectedTicket(null)}
          title={`Ticket: ${selectedTicket.ticketId}`}
          subtitle={`Type: ${selectedTicket.requestType} • Customer: ${selectedTicket.fullName}`}
          maxWidth="lg"
        >
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 text-xs space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-bold text-amber-900 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-amber-600" />
                  SLA Tracking
                </span>
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${getSlaBadge(selectedTicket.createdAt, selectedTicket.status).classes}`}>
                  {getSlaBadge(selectedTicket.createdAt, selectedTicket.status).label}
                </span>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#faf8f5] border border-[#e6e2d8] space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <span className="text-[10px] text-gray-400 block font-semibold uppercase">Full Name</span>
                  <span className="font-bold text-gray-900">{selectedTicket.fullName}</span>
                </div>
                <div>
                  <span className="text-[10px] text-gray-400 block font-semibold uppercase">Email</span>
                  <span className="font-semibold text-gray-800">{selectedTicket.email}</span>
                </div>
                <div>
                  <span className="text-[10px] text-gray-400 block font-semibold uppercase">Mobile</span>
                  <span className="font-semibold text-gray-800 font-mono">{selectedTicket.mobile || 'Not provided'}</span>
                </div>
                <div>
                  <span className="text-[10px] text-gray-400 block font-semibold uppercase">Order ID</span>
                  <span className="font-mono font-bold text-[#1c1b18]">{selectedTicket.orderId || 'General Inquiry'}</span>
                </div>
              </div>
              <div className="pt-2 border-t border-[#e6e2d8]">
                <span className="text-[10px] text-gray-400 block font-semibold uppercase mb-1">Details</span>
                <p className="text-gray-800 whitespace-pre-wrap">{selectedTicket.details}</p>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-[#1c1b18] mb-1">Ticket Status</label>
                <div className="flex flex-wrap gap-2">
                  {[
                    { id: 'open', label: 'New', icon: AlertTriangle },
                    { id: 'in_progress', label: 'In Progress', icon: Clock },
                    { id: 'resolved', label: 'Resolved', icon: CheckCircle2 }
                  ].map((opt) => {
                    const Icon = opt.icon;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setTicketStatusInput(opt.id)}
                        className={`px-3 py-2 rounded-xl border font-semibold flex items-center gap-1.5 cursor-pointer ${
                          ticketStatusInput === opt.id
                            ? 'bg-[#1c1b18] text-[#cda851] border-[#1c1b18]'
                            : 'bg-white text-gray-700 border-[#e6e2d8]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label htmlFor="grievance-resolution-notes" className="block font-bold text-[#1c1b18] mb-1">
                  Resolution Notes
                </label>
                <textarea
                  id="grievance-resolution-notes"
                  rows={3}
                  value={ticketNotesInput}
                  onChange={(e) => setTicketNotesInput(e.target.value)}
                  placeholder="Enter response or resolution summary..."
                  className="w-full p-3 rounded-xl bg-white border border-[#e6e2d8] text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedTicket(null)}
                  className="px-4 py-2 rounded-xl border border-[#e6e2d8] text-xs font-semibold text-gray-700"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isSavingTicket}
                  onClick={handleSaveTicketStatus}
                  className="px-4 py-2 rounded-xl bg-[#1c1b18] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                >
                  <UserCheck className="w-3.5 h-3.5 text-[#cda851]" />
                  <span>{isSavingTicket ? 'Saving...' : 'Save Resolution'}</span>
                </button>
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
