'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import AuthFrame from '@/components/AuthFrame';
import Link from 'next/link';
import { dashboardPath } from '@/lib/constants';
import api from '@/lib/api';

export default function LoginPage() {
  const router = useRouter();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [showPass, setShowPass] = useState(false);

  const handleChange = (e) => {
    setForm(f => ({ ...f, [e.target.name]: e.target.value }));
    setError('');
  };

  useEffect(() => {
    const controller = new AbortController();
    api.get('/health', { timeout: 60000, signal: controller.signal }).catch(() => {});
    return () => controller.abort();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    const slow = setTimeout(() => setWaiting(true), 4000);
    setError('');
    try {
      const sanitizedForm = {
        email: form.email.trim().toLowerCase(),
        password: form.password,
      };
      const signIn = () => api.post('/auth/login', sanitizedForm, { timeout: 45000 });
      const res = await signIn().catch(async err => {
        // Retry once only for transport failures or temporary gateway errors.
        if (err.response && ![502, 503, 504].includes(err.response.status)) throw err;
        setWaiting(true);
        await new Promise(resolve => setTimeout(resolve, 2000));
        return signIn();
      });
      const { token, data: user } = res.data || {};
      if (!token || !user?.role) throw new Error('Invalid login response');
      localStorage.setItem('token', token);
      localStorage.setItem('user', JSON.stringify(user));
      window.dispatchEvent(new Event('userChanged'));

      router.push(dashboardPath(user.role));
    } catch (err) {
      const status = err.response?.status;
      const message = err.response?.data?.message;
      if (status === 401 && message === 'Invalid email or password') {
        setError('ইমেইল বা পাসওয়ার্ড ভুল');
      } else if (status === 401 && typeof message === 'string' && message.includes('অনুমোদিত')) {
        setError(message);
      } else if (status === 403 && typeof message === 'string' && message.includes('সাময়িকভাবে বন্ধ')) {
        setError(message);
      } else if (status === 429) {
        setError('অনেকবার চেষ্টা করা হয়েছে। একটু পরে আবার চেষ্টা করুন।');
      } else if (status === 400) {
        setError('ইমেইল ও পাসওয়ার্ড সঠিকভাবে লিখুন।');
      } else {
        setError('সার্ভারের সঙ্গে সংযোগ করা যায়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।');
      }
    } finally {
      clearTimeout(slow);
      setWaiting(false);
      setLoading(false);
    }
  };

  return (
    <AuthFrame title="স্বাগতম" intro="আপনার অ্যাকাউন্টে লগইন করুন।">
        <div className="mt-6">
          {error && (
            <div role="alert" className="flex items-center gap-2.5 bg-red-500/10 border border-red-500/20 text-danger rounded-lg px-4 py-3 mb-5 text-sm">
              <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
              </svg>
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Email */}
            <div>
              <label htmlFor="email" className="block text-sm font-semibold text-ink mb-2">ইমেইল</label>
              <input
                type="email"
                autoComplete="email" id="email" name="email"
                value={form.email}
                onChange={handleChange}
                placeholder="example@gmail.com"
                required
                className="auth-input"
              />
            </div>

            {/* Password */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label htmlFor="password" className="block text-sm font-semibold text-ink">পাসওয়ার্ড</label>
                <Link href="/forgot-password" className="text-xs text-brand hover:text-pine transition-colors">
                  পাসওয়ার্ড ভুলেছেন?
                </Link>
              </div>
              <div className="relative">
                <input
                  type={showPass ? 'text' : 'password'}
                  autoComplete="current-password" id="password" name="password"
                  value={form.password}
                  onChange={handleChange}
                  placeholder="••••••••"
                  required
                  className="auth-input pr-11"
                />
                <button
                  type="button"
                  aria-label={showPass ? "পাসওয়ার্ড লুকান" : "পাসওয়ার্ড দেখুন"} onClick={() => setShowPass(v => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-pine transition-colors"
                >
                  {showPass ? (
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M3.98 8.223A10.477 10.477 0 001.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.45 10.45 0 0112 4.5c4.756 0 8.773 3.162 10.065 7.498a10.523 10.523 0 01-4.293 5.774M6.228 6.228L3 3m3.228 3.228l3.65 3.65m7.894 7.894L21 21m-3.228-3.228l-3.65-3.65m0 0a3 3 0 10-4.243-4.243m4.242 4.242L9.88 9.88" />
                    </svg>
                  ) : (
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" />
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    </svg>
                  )}
                </button>
              </div>
            </div>

            {waiting && (
              <p role="status" className="text-sm text-muted">
                সার্ভার সাড়া দিতে সময় নিচ্ছে। একটু অপেক্ষা করুন।
              </p>
            )}
            <button
              type="submit"
              disabled={loading}
              className="action w-full mt-2"
            >
              {loading && <span className="loading loading-spinner loading-xs" />}
              {loading ? 'লগইন হচ্ছে...' : 'লগইন করুন'}
            </button>
          </form>
        </div>

        {/* Register Link */}
        <p className="text-center text-muted text-sm mt-6">
          অ্যাকাউন্ট নেই?{' '}
          <Link href="/register" className="text-brand font-semibold hover:text-pine transition-colors">
            নিবন্ধন করুন
          </Link>
        </p>

    </AuthFrame>
  );
}
