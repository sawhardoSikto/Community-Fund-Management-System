'use client';

import { useState, useEffect } from 'react';
import api from '@/lib/api';
import { ROLE_LABELS } from '@/lib/constants';

export default function NoticeBoard({ user }) {
  const [notices, setNotices] = useState([]);
  const [loading, setLoading] = useState(true);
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
  const isAuthorized = user && ['admin', 'general_secretary', 'accountant'].includes(user.role);

  const [version, setVersion] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    api.get('/notices', { signal: controller.signal })
      .then(res => setNotices(res.data.data || []))
      .catch(err => { if (!controller.signal.aborted) console.error(err); })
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

  // Color options for date columns to match screenshot aesthetics
  const colors = [
    { text: 'text-danger', bg: 'bg-rose-500/10' },
    { text: 'text-brand', bg: 'bg-sand' },
    { text: 'text-brand', bg: 'bg-sky-500/10' },
  ];

  return (
    <div className="panel p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-base font-bold text-ink flex items-center gap-2">
          <span className="w-7 h-7 rounded-lg bg-sand flex items-center justify-center text-brand shrink-0">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z" />
            </svg>
          </span>
          নোটিশ বোর্ড
        </h2>
        {isAuthorized && (
          <button
            onClick={handleCreateOpen}
            className="px-3 py-1 bg-brand hover:bg-pine text-white text-xs font-bold rounded-lg transition-colors"
          >
            + নতুন নোটিশ
          </button>
        )}
      </div>

      {/* Notices List */}
      {loading ? (
        <div className="flex justify-center py-8">
          <span className="loading loading-spinner loading-md text-brand" />
        </div>
      ) : notices.length === 0 ? (
        <div className="text-center py-8 text-muted text-sm">কোনো নোটিশ নেই</div>
      ) : (
        <div className="space-y-2 max-h-[350px] overflow-y-auto pr-1">
          {(showAll ? notices : notices.slice(0, 5)).map((notice, index) => {
            const dateObj = new Date(notice.createdAt);
            const day = String(dateObj.getDate()).padStart(2, '0');
            const month = dateObj.toLocaleString('en-US', { month: 'short' }).toUpperCase();
            const color = colors[index % colors.length];

            return (
              <div
                key={notice.id}
                onClick={() => handleNoticeClick(notice)}
                className="flex items-center gap-3 p-3.5 bg-mist hover:bg-mist rounded-2xl border border-line hover:border-line transition-colors cursor-pointer group shadow-sm"
              >
                {/* Date vertical badge */}
                <div className={`flex flex-col items-center justify-center w-12 py-1.5 rounded-lg ${color.bg} shrink-0 text-center`}>
                  <span className={`text-base font-bold ${color.text} leading-none`}>{day}</span>
                  <span className={`text-xs font-bold ${color.text} mt-0.5 leading-none`}>{month}</span>
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <h4 className="text-xs sm:text-sm font-semibold text-ink group-hover:text-pine transition-colors truncate">
                    {notice.title}
                  </h4>
                  <p className="text-xs text-muted mt-1 truncate">
                    পোস্ট করেছেন: {notice.author?.name || 'অজানা'} ({ROLE_LABELS[notice.author?.role] || notice.author?.role})
                  </p>
                </div>

                {/* Admin/Staff Actions */}
                {isAuthorized && (
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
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
          {notices.length > 5 && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                setShowAll(!showAll);
              }}
              className="w-full text-center text-xs text-brand hover:text-brand font-bold py-3 bg-mist hover:bg-mist rounded-lg border border-line hover:border-line transition-colors cursor-pointer block mt-4"
            >
              {showAll ? 'সংক্ষিপ্ত করুন' : `সব নোটিশ দেখুন (${notices.length})`}
            </button>
          )}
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
                পোস্টের সময়: {new Date(selectedNotice.createdAt).toLocaleString('bn-BD')} · লেখক: {selectedNotice.author?.name} ({ROLE_LABELS[selectedNotice.author?.role] || selectedNotice.author?.role})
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
