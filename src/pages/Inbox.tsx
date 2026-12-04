import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Mail,
  RefreshCw,
  Search,
  Paperclip,
  ArrowLeft,
  Send,
  AlertTriangle,
  Inbox as InboxIcon,
  CheckCheck,
  ShieldCheck,
  Clock,
  User,
  AtSign,
  Download,
  Code,
  FileText
} from 'lucide-react';
import {
  inboundEmailService,
  InboundEmailSummary,
  InboundEmailDetail
} from '../services/inboundEmailService';
import { EmptyState } from '../components/common/EmptyState';
import { useStore } from '../context/StoreContext';

type FilterMode = 'all' | 'unread' | 'attachments';
type BodyViewMode = 'html' | 'text' | 'headers';

interface InboxProps {
  onUnreadCountChange?: (count: number) => void;
}

function formatTimestamp(iso: string): string {
  if (!iso) return 'Unknown time';
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
  } catch {
    return iso;
  }
}

function formatRelativeTime(iso: string): string {
  if (!iso) return '';
  const ts = new Date(iso).getTime();
  if (isNaN(ts)) return '';
  const diffSec = Math.floor((Date.now() - ts) / 1000);
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
  return new Date(ts).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function buildSandboxedHtmlDoc(rawHtml: string): string {
  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <style>
    body {
      margin: 0;
      padding: 16px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 14px;
      line-height: 1.6;
      color: #1c1b18;
      background: #ffffff;
      word-break: break-word;
    }
    img { max-width: 100%; height: auto; }
    a { color: #8a611c; }
    pre, code { white-space: pre-wrap; word-break: break-word; }
  </style>
</head>
<body>${rawHtml}</body>
</html>`;
}

export const Inbox: React.FC<InboxProps> = ({ onUnreadCountChange }) => {
  const { addToast } = useStore();
  const [emails, setEmails] = useState<InboundEmailSummary[]>([]);
  const [seenIds, setSeenIds] = useState<Set<string>>(() => inboundEmailService.getSeenIds());
  const [isListLoading, setIsListLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [listError, setListError] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<InboundEmailDetail | null>(null);
  const [isDetailLoading, setIsDetailLoading] = useState<boolean>(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [bodyViewMode, setBodyViewMode] = useState<BodyViewMode>('html');

  const [isReplyOpen, setIsReplyOpen] = useState<boolean>(false);
  const [replyText, setReplyText] = useState<string>('');
  const [replySubject, setReplySubject] = useState<string>('');
  const [isSendingReply, setIsSendingReply] = useState<boolean>(false);

  const loadEmails = useCallback(async (opts: { silent?: boolean } = {}) => {
    if (opts.silent) {
      setIsRefreshing(true);
    } else {
      setIsListLoading(true);
    }
    setListError(null);

    try {
      const res = await inboundEmailService.listEmails({ limit: 50 });
      setEmails(res.data);
      const unread = inboundEmailService.countUnread(res.data);
      onUnreadCountChange?.(unread);
    } catch (err: any) {
      setListError(err?.message || 'Unable to load inbound emails.');
    } finally {
      setIsListLoading(false);
      setIsRefreshing(false);
    }
  }, [onUnreadCountChange]);

  const loadDetail = useCallback(async (emailId: string) => {
    setSelectedId(emailId);
    setIsDetailLoading(true);
    setDetailError(null);
    setIsReplyOpen(false);
    setReplyText('');

    const updatedSeen = inboundEmailService.markSeen(emailId);
    setSeenIds(new Set(updatedSeen));

    try {
      const detail = await inboundEmailService.getEmailDetail(emailId);
      setSelectedDetail(detail);
      setBodyViewMode(detail.html ? 'html' : 'text');
      const origSubj = detail.subject || '(No Subject)';
      setReplySubject(origSubj.toLowerCase().startsWith('re:') ? origSubj : `Re: ${origSubj}`);
    } catch (err: any) {
      setSelectedDetail(null);
      setDetailError(err?.message || 'Unable to load message details.');
    } finally {
      setIsDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    loadEmails();
    const timer = window.setInterval(() => {
      loadEmails({ silent: true });
    }, 60000);
    return () => window.clearInterval(timer);
  }, [loadEmails]);

  useEffect(() => {
    onUnreadCountChange?.(emails.filter((e) => !seenIds.has(String(e.id))).length);
  }, [emails, seenIds, onUnreadCountChange]);

  const filteredEmails = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return emails.filter((email) => {
      if (filterMode === 'unread' && seenIds.has(String(email.id))) return false;
      if (filterMode === 'attachments' && (!email.attachments || email.attachments.length === 0)) return false;
      if (!q) return true;
      const hay = [
        email.from || '',
        Array.isArray(email.to) ? email.to.join(' ') : '',
        email.subject || ''
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [emails, filterMode, searchQuery, seenIds]);

  const unreadCount = useMemo(
    () => emails.filter((e) => !seenIds.has(String(e.id))).length,
    [emails, seenIds]
  );

  const handleMarkAllRead = () => {
    const updated = inboundEmailService.markAllSeen(emails.map((e) => e.id));
    setSeenIds(new Set(updated));
    addToast('All inbound emails marked as read', 'success');
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDetail || !replyText.trim()) return;
    const recipient = (selectedDetail.reply_to && selectedDetail.reply_to[0]) || selectedDetail.from;
    if (!recipient) {
      addToast('No sender address available for reply', 'error');
      return;
    }

    setIsSendingReply(true);
    try {
      await inboundEmailService.replyToEmail({
        to: recipient,
        subject: replySubject.trim() || `Re: ${selectedDetail.subject || ''}`,
        text: replyText.trim(),
        inReplyTo: selectedDetail.message_id
      });
      addToast(`Reply sent to ${recipient}`, 'success');
      setReplyText('');
      setIsReplyOpen(false);
    } catch (err: any) {
      addToast(err?.message || 'Failed to send reply', 'error');
    } finally {
      setIsSendingReply(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Action & Filter Bar */}
      <div className="bg-white rounded-2xl border border-[#e6e1d6] p-3.5 sm:p-4 shadow-sm flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#1c1b18] text-[#cda851] flex items-center justify-center shrink-0">
              <Mail className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-serif font-bold text-base sm:text-lg text-[#1c1b18]">
                  Customer &amp; Store Inbox
                </h2>
                {unreadCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-[#cda851]/20 text-[#8a611c] text-[11px] font-bold">
                    {unreadCount} New
                  </span>
                )}
              </div>
              <p className="text-xs text-[#6e6a61]">
                Live Resend Inbound feed • Auto-syncs every 60s so you never miss an email
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="px-3 py-2 rounded-xl border border-[#e6e1d6] hover:bg-[#f9f8f5] text-xs font-semibold text-[#1c1b18] flex items-center gap-1.5 transition-colors"
              >
                <CheckCheck className="w-3.5 h-3.5 text-[#8a611c]" />
                <span>Mark all read</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => loadEmails({ silent: true })}
              disabled={isListLoading || isRefreshing}
              className="px-3.5 py-2 rounded-xl bg-[#1c1b18] hover:bg-[#2d2b26] disabled:opacity-60 text-[#f9f8f5] text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-sm"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#cda851] ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>{isRefreshing ? 'Syncing...' : 'Refresh'}</span>
            </button>
          </div>
        </div>

        {/* Search + Filter Pills */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#8a857b] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search sender, recipient, or subject..."
              aria-label="Search inbound emails"
              className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#f9f8f5] border border-[#e6e1d6] text-xs sm:text-sm text-[#1c1b18] placeholder:text-[#8a857b] focus:outline-none focus:border-[#cda851]"
            />
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'unread', label: `Unread (${unreadCount})` },
                { id: 'attachments', label: 'Attachments' }
              ] as { id: FilterMode; label: string }[]
            ).map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setFilterMode(pill.id)}
                className={`px-3 py-2 rounded-xl text-xs font-semibold transition-colors ${
                  filterMode === pill.id
                    ? 'bg-[#cda851] text-[#1c1b18] shadow-xs'
                    : 'bg-[#f9f8f5] text-[#6e6a61] hover:bg-[#efece4] border border-[#e6e1d6]'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Split-Pane Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Email List */}
        <div
          className={`lg:col-span-5 bg-white rounded-2xl border border-[#e6e1d6] shadow-sm overflow-hidden ${
            selectedId ? 'hidden lg:block' : 'block'
          }`}
        >
          {isListLoading ? (
            <div className="p-4 space-y-3" aria-label="Loading inbound emails">
              {[1, 2, 3, 4, 5].map((n) => (
                <div key={n} className="p-3 rounded-xl border border-[#f0ece3] animate-pulse space-y-2">
                  <div className="flex justify-between">
                    <div className="h-3.5 w-36 bg-[#ece7dc] rounded" />
                    <div className="h-3 w-14 bg-[#ece7dc] rounded" />
                  </div>
                  <div className="h-4 w-3/4 bg-[#ece7dc] rounded" />
                  <div className="h-3 w-1/2 bg-[#f3efe6] rounded" />
                </div>
              ))}
            </div>
          ) : listError ? (
            <div className="p-6 text-center space-y-3" role="alert">
              <div className="w-11 h-11 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mx-auto">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-semibold text-sm text-[#1c1b18]">Could not load inbox</h3>
                <p className="text-xs text-[#6e6a61] mt-1">{listError}</p>
              </div>
              <button
                type="button"
                onClick={() => loadEmails()}
                className="px-4 py-2 rounded-xl bg-[#1c1b18] text-white text-xs font-semibold hover:bg-[#2d2b26] transition-colors"
              >
                Retry
              </button>
            </div>
          ) : filteredEmails.length === 0 ? (
            <EmptyState
              icon={InboxIcon}
              title={emails.length === 0 ? 'No inbound emails yet' : 'No matching emails'}
              description={
                emails.length === 0
                  ? 'Inbound emails sent to your verified Resend receiving address will appear here automatically.'
                  : 'Try clearing your search or switching filters.'
              }
              action={{
                label: emails.length === 0 ? 'Refresh Inbox' : 'Reset Filters',
                onClick: () => {
                  if (emails.length === 0) {
                    loadEmails({ silent: true });
                  } else {
                    setSearchQuery('');
                    setFilterMode('all');
                  }
                }
              }}
            />
          ) : (
            <div className="divide-y divide-[#f0ece3] max-h-[68vh] overflow-y-auto">
              {filteredEmails.map((email) => {
                const isUnread = !seenIds.has(String(email.id));
                const isSelected = selectedId === email.id;
                const recipients = Array.isArray(email.to) ? email.to.join(', ') : String(email.to || '');
                const hasAttachments = Array.isArray(email.attachments) && email.attachments.length > 0;

                return (
                  <button
                    key={email.id}
                    type="button"
                    onClick={() => loadDetail(email.id)}
                    className={`w-full text-left p-3.5 sm:p-4 transition-colors flex flex-col gap-1.5 ${
                      isSelected
                        ? 'bg-[#fcf8ef] border-l-4 border-l-[#cda851]'
                        : 'hover:bg-[#faf8f4]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        {isUnread && (
                          <span
                            className="w-2 h-2 rounded-full bg-[#cda851] shrink-0"
                            title="Unread"
                          />
                        )}
                        <span
                          className={`text-xs truncate ${
                            isUnread ? 'font-bold text-[#1c1b18]' : 'font-medium text-[#4a4740]'
                          }`}
                        >
                          {email.from || 'Unknown Sender'}
                        </span>
                      </div>
                      <span className="text-[11px] text-[#8a857b] shrink-0">
                        {formatRelativeTime(email.created_at)}
                      </span>
                    </div>

                    <div
                      className={`text-sm truncate ${
                        isUnread ? 'font-bold text-[#1c1b18]' : 'font-medium text-[#2d2b26]'
                      }`}
                    >
                      {email.subject || '(No Subject)'}
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#6e6a61]">
                      <span className="truncate">To: {recipients || '—'}</span>
                      {hasAttachments && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#f3efe6] text-[#8a611c] font-semibold shrink-0">
                          <Paperclip className="w-3 h-3" />
                          {email.attachments?.length}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Message Detail Reader */}
        <div
          className={`lg:col-span-7 bg-white rounded-2xl border border-[#e6e1d6] shadow-sm overflow-hidden min-h-[420px] ${
            selectedId ? 'block' : 'hidden lg:flex lg:items-center lg:justify-center'
          }`}
        >
          {!selectedId ? (
            <div className="p-8 text-center max-w-sm mx-auto space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-[#f9f8f5] border border-[#e6e1d6] flex items-center justify-center mx-auto text-[#cda851]">
                <Mail className="w-5 h-5" />
              </div>
              <h3 className="font-serif font-bold text-base text-[#1c1b18]">Select an email to read</h3>
              <p className="text-xs text-[#6e6a61]">
                View full message content, attachments, authentication headers, and reply directly from this console.
              </p>
            </div>
          ) : isDetailLoading ? (
            <div className="p-5 sm:p-6 space-y-4 w-full animate-pulse" aria-label="Loading email detail">
              <div className="h-6 w-2/3 bg-[#ece7dc] rounded" />
              <div className="h-4 w-1/2 bg-[#f3efe6] rounded" />
              <div className="h-4 w-1/3 bg-[#f3efe6] rounded" />
              <div className="h-56 w-full bg-[#f9f8f5] rounded-xl border border-[#f0ece3]" />
            </div>
          ) : detailError ? (
            <div className="p-6 text-center space-y-3 w-full" role="alert">
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="lg:hidden inline-flex items-center gap-1.5 text-xs font-semibold text-[#6e6a61] hover:text-[#1c1b18] mb-2"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to Inbox
              </button>
              <div className="w-11 h-11 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mx-auto">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <p className="text-sm font-semibold text-[#1c1b18]">Failed to load message</p>
              <p className="text-xs text-[#6e6a61]">{detailError}</p>
              <button
                type="button"
                onClick={() => loadDetail(selectedId)}
                className="px-4 py-2 rounded-xl bg-[#1c1b18] text-white text-xs font-semibold"
              >
                Retry
              </button>
            </div>
          ) : selectedDetail ? (
            <div className="flex flex-col w-full">
              {/* Mobile Back + Action Header */}
              <div className="p-4 sm:p-5 border-b border-[#f0ece3] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedId(null)}
                    className="lg:hidden inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#f9f8f5] border border-[#e6e1d6] text-xs font-semibold text-[#1c1b18]"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Back
                  </button>

                  <div className="flex items-center gap-1.5 ml-auto">
                    <button
                      type="button"
                      onClick={() => setIsReplyOpen((v) => !v)}
                      className="px-3 py-1.5 rounded-xl bg-[#1c1b18] hover:bg-[#2d2b26] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Send className="w-3.5 h-3.5 text-[#cda851]" />
                      <span>Reply</span>
                    </button>
                  </div>
                </div>

                <h3 className="font-serif font-bold text-lg sm:text-xl text-[#1c1b18] leading-snug">
                  {selectedDetail.subject || '(No Subject)'}
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[#4a4740] bg-[#f9f8f5] p-3 rounded-xl border border-[#eee9de]">
                  <div className="flex items-start gap-2 min-w-0">
                    <User className="w-3.5 h-3.5 text-[#8a611c] mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <span className="text-[10px] uppercase tracking-wider text-[#8a857b] block">From</span>
                      <span className="font-semibold text-[#1c1b18] break-all">{selectedDetail.from}</span>
                    </div>
                  </div>
                  <div className="flex items-start gap-2 min-w-0">
                    <AtSign className="w-3.5 h-3.5 text-[#8a611c] mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <span className="text-[10px] uppercase tracking-wider text-[#8a857b] block">To</span>
                      <span className="font-medium break-all">
                        {Array.isArray(selectedDetail.to) ? selectedDetail.to.join(', ') : selectedDetail.to}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-start gap-2 min-w-0">
                    <Clock className="w-3.5 h-3.5 text-[#8a611c] mt-0.5 shrink-0" />
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-[#8a857b] block">Received</span>
                      <span className="font-medium">{formatTimestamp(selectedDetail.created_at)}</span>
                    </div>
                  </div>
                  {selectedDetail.authentication && (
                    <div className="flex items-start gap-2 min-w-0">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#8a611c] mt-0.5 shrink-0" />
                      <div>
                        <span className="text-[10px] uppercase tracking-wider text-[#8a857b] block">Security Checks</span>
                        <div className="flex flex-wrap gap-1 mt-0.5">
                          {(['spf', 'dkim', 'dmarc'] as const).map((k) => {
                            const val = selectedDetail.authentication?.[k];
                            if (!val) return null;
                            const passed = val.toLowerCase() === 'pass';
                            return (
                              <span
                                key={k}
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                                  passed ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                                }`}
                              >
                                {k}: {val}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Inline Reply Composer */}
                {isReplyOpen && (
                  <form onSubmit={handleSendReply} className="p-3.5 rounded-xl bg-[#fcf8ef] border border-[#e8d8b8] space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-semibold text-[#1c1b18]">
                        Reply to {(selectedDetail.reply_to && selectedDetail.reply_to[0]) || selectedDetail.from}
                      </div>
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-white border border-[#e6e1d6] text-[#6e6a61]">
                        From: support@vistarakrafts.com
                      </span>
                    </div>
                    <input
                      type="text"
                      value={replySubject}
                      onChange={(e) => setReplySubject(e.target.value)}
                      placeholder="Subject"
                      className="w-full px-3 py-2 rounded-lg bg-white border border-[#e6e1d6] text-xs text-[#1c1b18]"
                      required
                    />
                    <textarea
                      rows={4}
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="Write your reply..."
                      className="w-full px-3 py-2 rounded-lg bg-white border border-[#e6e1d6] text-xs text-[#1c1b18]"
                      required
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setIsReplyOpen(false)}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold text-[#6e6a61] hover:bg-white"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={isSendingReply}
                        className="px-3.5 py-1.5 rounded-lg bg-[#1c1b18] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
                      >
                        <Send className="w-3 h-3 text-[#cda851]" />
                        <span>{isSendingReply ? 'Sending...' : 'Send Reply'}</span>
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* View Mode Tabs */}
              <div className="px-4 sm:px-5 pt-3 flex items-center gap-2 border-b border-[#f0ece3]">
                {selectedDetail.html && (
                  <button
                    type="button"
                    onClick={() => setBodyViewMode('html')}
                    className={`px-3 py-1.5 text-xs font-semibold border-b-2 transition-colors ${
                      bodyViewMode === 'html'
                        ? 'border-[#cda851] text-[#1c1b18]'
                        : 'border-transparent text-[#6e6a61] hover:text-[#1c1b18]'
                    }`}
                  >
                    Formatted View
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setBodyViewMode('text')}
                  className={`px-3 py-1.5 text-xs font-semibold border-b-2 inline-flex items-center gap-1 transition-colors ${
                    bodyViewMode === 'text'
                      ? 'border-[#cda851] text-[#1c1b18]'
                      : 'border-transparent text-[#6e6a61] hover:text-[#1c1b18]'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Plain Text</span>
                </button>
                <button
                  type="button"
                  onClick={() => setBodyViewMode('headers')}
                  className={`px-3 py-1.5 text-xs font-semibold border-b-2 inline-flex items-center gap-1 transition-colors ${
                    bodyViewMode === 'headers'
                      ? 'border-[#cda851] text-[#1c1b18]'
                      : 'border-transparent text-[#6e6a61] hover:text-[#1c1b18]'
                  }`}
                >
                  <Code className="w-3.5 h-3.5" />
                  <span>Headers</span>
                </button>
              </div>

              {/* Message Body */}
              <div className="p-4 sm:p-5">
                {bodyViewMode === 'html' && selectedDetail.html ? (
                  <iframe
                    title="Inbound email HTML content"
                    sandbox=""
                    srcDoc={buildSandboxedHtmlDoc(selectedDetail.html)}
                    className="w-full min-h-[320px] rounded-xl border border-[#eee9de] bg-white"
                  />
                ) : bodyViewMode === 'headers' ? (
                  <pre className="p-3.5 rounded-xl bg-[#f9f8f5] border border-[#eee9de] text-[11px] text-[#4a4740] overflow-x-auto whitespace-pre-wrap break-all">
                    {JSON.stringify(selectedDetail.headers || {}, null, 2)}
                  </pre>
                ) : (
                  <div className="p-3.5 rounded-xl bg-[#f9f8f5] border border-[#eee9de] text-xs sm:text-sm text-[#1c1b18] whitespace-pre-wrap break-words leading-relaxed min-h-[180px]">
                    {selectedDetail.text || '(No plain text body provided in this email)'}
                  </div>
                )}

                {/* Attachments */}
                {Array.isArray(selectedDetail.attachments) && selectedDetail.attachments.length > 0 && (
                  <div className="mt-4 pt-4 border-t border-[#f0ece3] space-y-2">
                    <div className="text-xs font-bold text-[#1c1b18] flex items-center gap-1.5">
                      <Paperclip className="w-3.5 h-3.5 text-[#8a611c]" />
                      <span>Attachments ({selectedDetail.attachments.length})</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {selectedDetail.attachments.map((att) => (
                        <div
                          key={att.id}
                          className="p-2.5 rounded-xl border border-[#e6e1d6] bg-[#f9f8f5] flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#1c1b18] truncate">
                              {att.filename || 'attachment'}
                            </p>
                            <p className="text-[10px] text-[#6e6a61] truncate">
                              {[att.content_type, formatBytes(att.size)].filter(Boolean).join(' • ')}
                            </p>
                          </div>
                          {att.download_url && (
                            <a
                              href={att.download_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-2 rounded-lg bg-white border border-[#e6e1d6] text-[#8a611c] hover:bg-[#fcf8ef] shrink-0"
                              title="Download attachment"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
