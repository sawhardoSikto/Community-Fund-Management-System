'use client';

import Link from 'next/link';
import PageLoading, { LoadError } from '@/components/PageLoading';
import { useList } from '@/lib/useList';
import { MONTH_NAMES } from '@/lib/constants';

export default function SheetsPage() {
  const { rows: sheets, loading, error, retry } = useList('/sheets');

  if (loading) return <PageLoading />;
  if (error) return <LoadError retry={retry} />;

  const totalSheets = sheets.length;
  const latestAsset = sheets[0] ? Number(sheets[0].totalAsset).toFixed(0) : '0';

  return (
    <div className="portal">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-ink">মাসিক শিট</h1>
          <p className="text-muted text-sm mt-1">সকল মাসের আয়-ব্যয়ের হিসাব</p>
        </div>

        <div className="grid grid-cols-2 gap-3 mb-8">
          {[
            { label: 'মোট শিট', value: totalSheets, color: 'text-brand' },
            { label: 'সর্বশেষ ফান্ড সম্পদ', value: `${latestAsset} ৳`, color: 'text-brand' },
          ].map((s, i) => (
            <div key={i} className="panel p-4 text-center">
              <p className={`text-2xl font-bold ${s.color}`}>{s.value}</p>
              <p className="text-xs text-muted mt-1">{s.label}</p>
            </div>
          ))}
        </div>

        {sheets.length === 0 ? (
          <div className="text-center py-20">
            <p className="text-5xl mb-4">—</p>
            <p className="text-muted">কোনো শিট নেই</p>
          </div>
        ) : (
          <div className="space-y-3">
            {sheets.map(sheet => (
              <Link key={sheet.id} href={`/sheets/${sheet.id}`}
                className="flex items-center justify-between bg-white border border-line hover:border-amber-500/20 rounded-2xl p-5 transition-colors group">
                <div>
                  <p className="text-base font-bold text-ink group-hover:text-pine transition-colors">
                    {MONTH_NAMES[sheet.month - 1]} {sheet.year}
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <p className="text-sm font-bold text-ink">{Number(sheet.totalAsset).toFixed(0)} ৳</p>
                    <p className="text-xs text-muted mt-0.5">মোট সম্পদ</p>
                  </div>
                  <div className="px-3 py-1.5 bg-sand text-brand text-xs font-bold rounded-lg transition-colors group-hover:bg-brand group-hover:text-white flex items-center gap-1 shrink-0">
                    <span>দেখুন</span>
                    <svg className="w-3 h-3 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                    </svg>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
