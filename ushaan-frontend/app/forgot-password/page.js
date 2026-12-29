'use client';

import { useState } from 'react';
import AuthFrame from '@/components/AuthFrame';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import api from '@/lib/api';

export default function ForgotPasswordPage() {
  const router = useRouter();

  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [nid, setNid] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (newPassword !== confirmPassword) {
      return setError('পাসওয়ার্ড মিলছে না');
    }

    setLoading(true);
    setError('');

    try {
      await api.post('/auth/forgot-password', {
        email,
        phone,
        nid,
        newPassword,
      });

      setSent(true);

      setTimeout(() => {
        router.push('/login');
      }, 2000);

    } catch (err) {
      setError(
        err.response?.data?.message ||
        'ব্যর্থ হয়েছে'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthFrame title="পাসওয়ার্ড পরিবর্তন" intro="">
        <div className="mb-6">
          {sent ? (
            <>
              <div className="w-14 h-14 rounded-2xl bg-emerald-500/20 flex items-center justify-center mx-auto mt-4 mb-3">
                <svg
                  className="w-7 h-7 text-brand"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M4.5 12.75l6 6 9-13.5"
                  />
                </svg>
              </div>

              <p className="text-brand font-bold text-lg mt-2">
                পাসওয়ার্ড পরিবর্তন হয়েছে!
              </p>

              <p className="text-muted text-sm mt-1">
                লগইন পেজে নিয়ে যাচ্ছি...
              </p>
            </>
          ) : (
            <>
              <p className="text-muted text-sm mt-2">
                ইমেইল, ফোন ও NID দিয়ে পরিচয় যাচাই করুন
              </p>
            </>
          )}
        </div>

        {!sent && (
          <div>

            {error && (
              <div role="alert" className="flex items-center gap-2.5 bg-red-500/10 border border-red-500/20 text-danger rounded-lg px-4 py-3 mb-5 text-sm">
                <svg
                  className="w-4 h-4 shrink-0"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z"
                  />
                </svg>

                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">

              <div>
                <label htmlFor="email" className="block text-sm font-semibold text-ink mb-2">
                  ইমেইল ঠিকানা
                </label>

                <input
                  type="email"
                  autoComplete="email" id="email" value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setError('');
                  }}
                  placeholder="example@gmail.com"
                  required
                  className="auth-input"
                />
              </div>

              <div>
                <label htmlFor="phone" className="block text-sm font-semibold text-ink mb-2">
                  ফোন নম্বর
                </label>

                <input
                  type="text"
                  id="phone" value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    setError('');
                  }}
                  placeholder="01XXXXXXXXX"
                  required
                  className="auth-input"
                />
              </div>

              <div>
                <label htmlFor="nid" className="block text-sm font-semibold text-ink mb-2">
                  NID নম্বর
                </label>

                <input
                  type="text"
                  id="nid" value={nid}
                  onChange={(e) => {
                    setNid(e.target.value);
                    setError('');
                  }}
                  placeholder="NID Number"
                  required
                  className="auth-input"
                />
              </div>

              <div>
                <label htmlFor="newPassword" className="block text-sm font-semibold text-ink mb-2">
                  নতুন পাসওয়ার্ড
                </label>

                <input
                  type="password"
                  id="newPassword" value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    setError('');
                  }}
                  placeholder="******"
                  required
                  className="auth-input"
                />
              </div>

              <div>
                <label htmlFor="confirmPassword" className="block text-sm font-semibold text-ink mb-2">
                  পাসওয়ার্ড নিশ্চিত করুন
                </label>

                <input
                  type="password"
                  id="confirmPassword" value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    setError('');
                  }}
                  placeholder="******"
                  required
                  className="auth-input"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="action w-full mt-2"
              >
                {loading && (
                  <span className="loading loading-spinner loading-xs" />
                )}

                {loading
                  ? 'যাচাই করা হচ্ছে...'
                  : 'পাসওয়ার্ড পরিবর্তন করুন'}
              </button>

            </form>
          </div>
        )}

        <p className="text-center text-muted text-sm mt-6">
          <Link
            href="/login"
            className="text-brand font-semibold hover:text-pine transition-colors"
          >
            ← লগইনে ফিরুন
          </Link>
        </p>
    </AuthFrame>
  );
}
