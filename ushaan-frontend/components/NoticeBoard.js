'use client';

import { useState, useEffect } from 'react';
import api from '@/lib/api';
import { ROLE_LABELS, ROLES } from '@/lib/constants';

function authorLabel(author) {
  if (author?.role === ROLES.SUPER_ADMIN) return 'সিস্টেম অ্যাডমিন';
  const name = author?.name || 'অজানা';
  const position = ROLE_LABELS[author?.role];
  return position ? `${name} (${position})` : name;
}

export default function NoticeBoard({ user }) {
  const [notices, setNotices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [selectedNotice, setSelectedNotice] = useState(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);

  // Form states
  const [form, setForm] = useState({ title: '', content: '' });
  const [editId, setEditId] = useState(null);

  // Permissions check
  const isAuthorized = user && ['super_admin', 'admin', 'general_secretary', 'accountant'].includes(user.role);

  const [version, setVersion] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    api.get('/notices', { signal: controller.signal })
      .then(res => setNotices(res.data.data || []))
      .catch(() => { if (!controller.signal.aborted) setFailed(true); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [version]);

  const handleCreateOpen = () => {
    setForm({ title: '', content: '' });
    setIsCreateOpen(true);
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    if (!form.title || !form.content) return;
    setSubmitting(true);
    try {
      await api.post('/notices', form);
      setIsCreateOpen(false);
      setLoading(true);
      setVersion(v => v + 1);
    } catch (err) {
      console.error('Error creating notice:', err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleEditOpen = (notice, e) => {
    e.stopPropagation(); // Prevent opening detail modal
    setEditId(notice.id);
    setForm({ title: notice.title, content: notice.content });
    setIsEditOpen(true);
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!form.title || !form.content) return;
    setSubmitting(true);
    try {
      await api.patch(`/notices/${editId}`, form);
      setIsEditOpen(false);
      setLoading(true);
      setVersion(v => v + 1);
    } catch (err) {
      console.error('Error updating notice:', err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (noticeId, e) => {
    e.stopPropagation(); // Prevent opening detail modal
    if (!confirm('আপনি কি নিশ্চিত যে এই নোটিশটি ডিলিট করতে চান?')) return;
    try {
      await api.delete(`/notices/${noticeId}`);
      setLoading(true);
      setVersion(v => v + 1);
      if (selectedNotice && selectedNotice.id === noticeId) {
        setIsDetailOpen(false);
      }
    } catch (err) {
      console.error('Error deleting notice:', err);
    }
  };

  const handleNoticeClick = (notice) => {
    setSelectedNotice(notice);
    setIsDetailOpen(true);
  };

  // Rotate date badges across the preview rows.
  const colors = [
    { text: 'text-danger', bg: 'bg-rose-500/10' },
    { text: 'text-brand', bg: 'bg-sand' },
    { text: 'text-brand', bg: 'bg-sky-500/10' },
  ];

  return (
    <div className="panel p-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 mb-4">
        <h2 className="text-base font-bold text-ink flex items-center gap-2 shrink-0">
          <span className="w-7 h-7 rounded-lg bg-sand flex items-center justify-center text-brand shrink-0">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z" />
            </svg>
          </span>
          নোটিশ বোর্ড
        </h2>
        <div className="flex items-center justify-end flex-wrap gap-2 text-xs font-bold">
          {isAuthorized && (
            <button onClick={handleCreateOpen} className="px-2 py-1.5 bg-brand hover:bg-pine text-white rounded-lg">
              + নতুন নোটিশ
            </button>
          )}
          {notices.length > 3 && (
            <button className="text-link py-1.5" aria-expanded={showAll}
              onClick={() => setShowAll(value => !value)}>
              {showAll ? 'কম দেখুন' : 'সব দেখুন'}
            </button>
          )}
        </div>
      </div>

      {/* Notices List */}
      {loading ? (
        <div className="flex justify-center py-8">
          <span className="loading loading-spinner loading-md text-brand" />
        </div>
      ) : failed ? (
        <button className="text-link text-sm" onClick={() => {
          setFailed(false);
          setLoading(true);
          setVersion(v => v + 1);
        }}>নোটিশ লোড হয়নি। আবার চেষ্টা করুন</button>
      ) : notices.length === 0 ? (
        <div className="text-center py-8 text-muted text-sm">কোনো নোটিশ নেই</div>
      ) : (
        <div className="space-y-2 max-h-[60dvh] overflow-y-auto">
          {(showAll ? notices : notices.slice(0, 3)).map((notice, index) => {
            const dateObj = new Date(notice.createdAt);
            const day = String(dateObj.getDate()).padStart(2, '0');
            const month = dateObj.toLocaleString('en-US', { month: 'short' }).toUpperCase();
            const color = colors[index % colors.length];

            return (
              <div
                key={notice.id}
                className="flex items-center gap-3 p-3 bg-mist hover:bg-mint rounded-2xl border border-line transition-colors group shadow-sm"
              >
                <button onClick={() => handleNoticeClick(notice)} className="flex items-center gap-3 flex-1 min-w-0 text-left">
                  <span className={`flex flex-col items-center justify-center w-12 py-1.5 rounded-lg ${color.bg} shrink-0 text-center`}>
                    <span className={`text-base font-bold ${color.text} leading-none`}>{day}</span>
                    <span className={`text-xs font-bold ${color.text} mt-0.5 leading-none`}>{month}</span>
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-xs sm:text-sm font-semibold text-ink group-hover:text-pine transition-colors truncate">
                      {notice.title}
                    </span>
                    <span className="block text-xs text-muted mt-1 truncate">
                      পোস্ট করেছেন: {authorLabel(notice.author)}
                    </span>
                  </span>
                </button>

                {/* Admin/Staff Actions */}
                {isAuthorized && (
                  <div className="flex items-center gap-1">
                    <button
                      onClick={(e) => handleEditOpen(notice, e)}
                      className="p-1 rounded bg-mist hover:bg-mint text-brand transition-colors"
                      title="সম্পাদনা"
                    >
                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931z" />
                      </svg>
                    </button>
                    <button
                      onClick={(e) => handleDelete(notice.id, e)}
                      className="p-1 rounded bg-mist hover:bg-red-500/20 text-muted hover:text-danger transition-colors"
                      title="ডিলিট"
                    >
                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ── DETAIL MODAL ── */}
      {isDetailOpen && selectedNotice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60">
          <div className="panel w-full max-w-lg p-6 relative overflow-hidden">
            <button
              onClick={() => setIsDetailOpen(false)}
              className="absolute top-4 right-4 text-muted hover:text-pine transition-colors"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
            <div className="mb-4">
              <span className="text-xs text-brand font-bold tracking-wider uppercase">নোটিশ বিবরণী</span>
              <h3 className="text-lg font-bold text-ink mt-1">{selectedNotice.title}</h3>
              <p className="text-xs text-muted mt-1">
                পোস্টের সময়: {new Date(selectedNotice.createdAt).toLocaleString('bn-BD')} · লেখক: {authorLabel(selectedNotice.author)}
              </p>
            </div>
            <div className="bg-mist rounded-lg p-4 border border-line max-h-[250px] overflow-y-auto">
              <p className="text-sm text-ink whitespace-pre-wrap leading-relaxed">
                {selectedNotice.content}
              </p>
            </div>
            <div className="flex justify-end gap-2 mt-5">
              {isAuthorized && (
                <>
                  <button
                    onClick={(e) => {
                      setIsDetailOpen(false);
                      handleEditOpen(selectedNotice, e);
                    }}
                    className="px-4 py-2 bg-mist hover:bg-mint text-brand text-xs font-bold rounded-lg transition-colors"
                  >
                    সম্পাদনা করুন
                  </button>
                  <button
                    onClick={(e) => handleDelete(selectedNotice.id, e)}
                    className="px-4 py-2 bg-red-500/10 hover:bg-danger text-danger hover:text-white border border-red-500/20 rounded-lg text-xs font-bold transition-colors"
                  >
                    ডিলিট
                  </button>
                </>
              )}
              <button
                onClick={() => setIsDetailOpen(false)}
                className="px-4 py-2 bg-mist hover:bg-mint text-ink text-xs font-bold rounded-lg transition-colors"
              >
                বন্ধ করুন
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── CREATE MODAL ── */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60">
          <div className="panel w-full max-w-md p-6 relative">
            <h3 className="text-base font-bold text-ink mb-4">নতুন নোটিশ তৈরি করুন</h3>
            <form onSubmit={handleCreateSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-muted mb-1.5">শিরোনাম (Title)</label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
                  placeholder="নোটিশের শিরোনাম লিখুন"
                  className="w-full px-3 py-2.5 bg-white border border-line rounded-lg text-ink text-sm focus:outline-none focus:border-brand transition-colors"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted mb-1.5">বিবরণ (Description)</label>
                <textarea
                  required
                  rows={5}
                  value={form.content}
                  onChange={(e) => setForm((prev) => ({ ...prev, content: e.target.value }))}
                  placeholder="নোটিশের বিস্তারিত বিবরণ লিখুন"
                  className="w-full px-3 py-2.5 bg-white border border-line rounded-lg text-ink text-sm focus:outline-none focus:border-brand transition-colors resize-none"
                />
              </div>
              <div className="flex gap-2 pt-2 justify-end">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="px-4 py-2 bg-mist hover:bg-mint text-ink font-bold rounded-lg text-xs"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-brand hover:bg-pine text-white font-bold rounded-lg text-xs disabled:opacity-60 flex items-center gap-1.5"
                >
                  {submitting && <span className="loading loading-spinner loading-xs" />}
                  সংরক্ষণ করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── EDIT MODAL ── */}
      {isEditOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60">
          <div className="panel w-full max-w-md p-6 relative">
            <h3 className="text-base font-bold text-ink mb-4">নোটিশ সম্পাদন করুন</h3>
            <form onSubmit={handleEditSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-muted mb-1.5">শিরোনাম (Title)</label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
                  placeholder="নোটিশের শিরোনাম লিখুন"
                  className="w-full px-3 py-2.5 bg-white border border-line rounded-lg text-ink text-sm focus:outline-none focus:border-brand transition-colors"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted mb-1.5">বিবরণ (Description)</label>
                <textarea
                  required
                  rows={5}
                  value={form.content}
                  onChange={(e) => setForm((prev) => ({ ...prev, content: e.target.value }))}
                  placeholder="নোটিশের বিস্তারিত বিবরণ লিখুন"
                  className="w-full px-3 py-2.5 bg-white border border-line rounded-lg text-ink text-sm focus:outline-none focus:border-brand transition-colors resize-none"
                />
              </div>
              <div className="flex gap-2 pt-2 justify-end">
                <button
                  type="button"
                  onClick={() => setIsEditOpen(false)}
                  className="px-4 py-2 bg-mist hover:bg-mint text-ink font-bold rounded-lg text-xs"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-brand hover:bg-pine text-white font-bold rounded-lg text-xs disabled:opacity-60 flex items-center gap-1.5"
                >
                  {submitting && <span className="loading loading-spinner loading-xs" />}
                  আপডেট করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
