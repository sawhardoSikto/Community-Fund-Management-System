'use client';

import Image from 'next/image';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import AuthFrame from '@/components/AuthFrame';
import Link from 'next/link';
import api from '@/lib/api';

export default function RegisterPage() {
  const router = useRouter();
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
    phone: '',
    nid: '',
    monthlyAmount: '200',
    role: 'member',
  });
  const [photo, setPhoto] = useState(null);
  const [photoPreview, setPhotoPreview] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPass, setShowPass] = useState(false);
  const [success, setSuccess] = useState('');

  useEffect(() => () => { if (photoPreview) URL.revokeObjectURL(photoPreview); }, [photoPreview]);

  const handleChange = (e) => {
    setForm(f => ({ ...f, [e.target.name]: e.target.value }));
    setError('');
  };

  const handlePhoto = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setPhoto(file);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (form.password !== form.confirmPassword) {
      return setError('পাসওয়ার্ড মিলছে না');
    }
    if (form.password.length < 6) {
      return setError('পাসওয়ার্ড কমপক্ষে ৬ অক্ষর হতে হবে');
    }

    setLoading(true);
    setError('');

    try {
      const formData = new FormData();
      formData.append('name', form.name);
      formData.append('email', form.email.trim().toLowerCase());
      formData.append('password', form.password);
      formData.append('phone', form.phone);
      formData.append('nid', form.nid);
      formData.append('monthlyAmount', form.monthlyAmount);

      if (photo) formData.append('photo', photo);

      await api.post('/auth/register', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

setSuccess('নিবন্ধন সফল হয়েছে! লগইন পেজে নিয়ে যাচ্ছি...');

setTimeout(() => {
  router.push('/login');
}, 1500);
    } catch (err) {
      setError(err.response?.data?.message || 'নিবন্ধন ব্যর্থ হয়েছে');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthFrame title="নতুন সদস্য নিবন্ধন" intro="">
        <div className="mt-6">
          {error && (
            <div role="alert" className="flex items-center gap-2.5 bg-red-500/10 border border-red-500/20 text-danger rounded-lg px-4 py-3 mb-5 text-sm">
              <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
              </svg>
              {error}
            </div>
          )}
          {success && (
  <div className="flex items-center gap-2.5 bg-emerald-500/10 border border-emerald-500/20 text-brand rounded-lg px-4 py-3 mb-5 text-sm">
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
        d="M4.5 12.75l6 6 9-13.5"
      />
    </svg>

    {success}
  </div>
)}

          <form onSubmit={handleSubmit} className="space-y-4">

            {/* Photo Upload */}
            <div className="flex flex-col items-center mb-2">
              <button type="button" aria-label="প্রোফাইল ছবি নির্বাচন করুন"
                onClick={() => document.getElementById('photoInput').click()}
                className="relative w-20 h-20 rounded-2xl bg-mist border-2 border-dashed border-line hover:border-brand cursor-pointer transition-colors overflow-hidden flex items-center justify-center group"
              >
                {photoPreview ? (
                  <Image width={80} height={80} unoptimized src={photoPreview} alt="preview" className="w-full h-full object-cover" />
                ) : (
                  <div className="text-center">
                    <svg className="w-6 h-6 text-muted mx-auto group-hover:text-pine transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z" />
                      <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0zM18.75 10.5h.008v.008h-.008V10.5z" />
                    </svg>
                    <p className="text-xs text-muted mt-1">ছবি</p>
                  </div>
                )}
              </button>
              <input id="photoInput" type="file" accept="image/*" className="hidden" onChange={handlePhoto} />
              <p className="text-xs text-muted mt-2">প্রোফাইল ছবি (ঐচ্ছিক)</p>
            </div>

            {/* Name + Phone */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="name" className="block text-sm font-semibold text-ink mb-2">পূর্ণ নাম *</label>
                <input
                  type="text"
                  id="name" name="name"
                  value={form.name}
                  onChange={handleChange}
                  placeholder="আপনার নাম"
                  required
                  className="auth-input"
                />
              </div>
              <div>
                <label htmlFor="phone" className="block text-sm font-semibold text-ink mb-2">মোবাইল নম্বর</label>
                <input
                  type="tel"
                  id="phone" name="phone"
                  value={form.phone}
                  onChange={handleChange}
                  placeholder="01XXXXXXXXX"
                  required
                  className="auth-input"
                />
              </div>
            </div>

            {/* Email */}
            <div>
              <label htmlFor="email" className="block text-sm font-semibold text-ink mb-2">ইমেইল *</label>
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

            {/* NID + Monthly Amount */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="nid" className="block text-sm font-semibold text-ink mb-2">জাতীয় পরিচয়পত্র নম্বর *</label>
                <input
                  type="text"
                  id="nid" name="nid"
                  value={form.nid}
                  onChange={handleChange}
                  placeholder="NID নম্বর"
                  required
                  className="auth-input"
                />
              </div>
              <div>
                <label htmlFor="monthlyAmount" className="block text-sm font-semibold text-ink mb-2">মাসিক চাঁদা *</label>
                <select
                  id="monthlyAmount" name="monthlyAmount"
                  value={form.monthlyAmount}
                  onChange={handleChange}
                  required
                  className="auth-input"
                >
                  <option value="200">২০০ টাকা</option>
                  <option value="400">৪০০ টাকা (২X)</option>
                </select>
              </div>
            </div>


            {/* Password */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="password" className="block text-sm font-semibold text-ink mb-2">পাসওয়ার্ড *</label>
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    autoComplete="new-password" id="password" name="password"
                    value={form.password}
                    onChange={handleChange}
                    placeholder="কমপক্ষে ৬ অক্ষর"
                    required
                    className="auth-input pr-10"
                  />
                  <button type="button" aria-label={showPass ? "পাসওয়ার্ড লুকান" : "পাসওয়ার্ড দেখুন"} onClick={() => setShowPass(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-pine transition-colors">
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" /><path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    </svg>
                  </button>
                </div>
              </div>
              <div>
                <label htmlFor="confirmPassword" className="block text-sm font-semibold text-ink mb-2">পাসওয়ার্ড নিশ্চিত করুন *</label>
                <input
                  type={showPass ? 'text' : 'password'}
                  id="confirmPassword" name="confirmPassword"
                  value={form.confirmPassword}
                  onChange={handleChange}
                  placeholder="পাসওয়ার্ড আবার লিখুন"
                  required
                  className="auth-input" aria-invalid={!!form.confirmPassword && form.password !== form.confirmPassword}
                />
                {form.confirmPassword && form.password !== form.confirmPassword && (
                  <p className="text-xs text-danger mt-1">পাসওয়ার্ড মিলছে না</p>
                )}
              </div>
            </div>

            {/* Submit */}
            <button
              type="submit"
              disabled={loading}
              className="action w-full mt-2"
            >
              {loading && <span className="loading loading-spinner loading-xs" />}
              {loading ? 'নিবন্ধন হচ্ছে...' : 'নিবন্ধন করুন'}
            </button>
          </form>
        </div>

        <p className="text-center text-muted text-sm mt-6">
          ইতিমধ্যে অ্যাকাউন্ট আছে?{' '}
          <Link href="/login" className="text-brand font-semibold hover:text-pine transition-colors">
            লগইন করুন
          </Link>
        </p>
    </AuthFrame>
  );
}
