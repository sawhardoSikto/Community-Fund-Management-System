"use client";

import React, { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import Image from 'next/image';
import api from "@/lib/api";
import { useReactToPrint } from "react-to-print";
import { MONTH_NAMES, ROLES } from "@/lib/constants";
import { useSession } from "@/lib/session";

function SheetGenerator({ onGenerated }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const now = new Date();

  async function generate(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post('/sheets/generate', {
        month: Number(form.get('month')), year: Number(form.get('year')),
      });
      onGenerated(data.data);
    } catch {
      setError('শিট তৈরি করা যায়নি। আবার চেষ্টা করুন।');
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="print:hidden mx-auto max-w-4xl px-4 pt-4 text-sm">
      <summary className="cursor-pointer font-semibold text-brand">শিট তৈরি বা আপডেট করুন</summary>
      <form onSubmit={generate} className="flex items-end flex-wrap gap-3 pt-3">
        <label>মাস
          <select name="month" defaultValue={now.getMonth() + 1} className="block border border-line p-2 rounded-lg">
            {MONTH_NAMES.map((label, index) => <option key={label} value={index + 1}>{label}</option>)}
          </select>
        </label>
        <label>বছর
          <input className="block w-24 border border-line p-2 rounded-lg" name="year" type="number" required
            min="1" max="9999" defaultValue={now.getFullYear()} />
        </label>
        <button className="action compact" disabled={busy}>{busy ? 'অপেক্ষা করুন…' : 'সংরক্ষণ করুন'}</button>
      </form>
      {error && <p className="text-danger mt-2" role="alert">{error}</p>}
    </details>
  );
}

export default function MonthlySheetReport() {
  const router = useRouter();
  const printRef = useRef();
  const user = useSession();
  const [revision, setRevision] = useState(0);
  const [allSheets, setAllSheets] = useState([]);
  const [selectedSheetId, setSelectedSheetId] = useState("");
  const [sheet, setSheet] = useState(null);

  const [loadingList, setLoadingList] = useState(true);
  const [loadingSheet, setLoadingSheet] = useState(false);
  const [error, setError] = useState("");

  const generator = [ROLES.ACCOUNTANT, ROLES.SUPER_ADMIN, ROLES.ADMIN].includes(user?.role) && (
    <SheetGenerator onGenerated={updated => {
      setAllSheets(current => [updated, ...current.filter(item => item.id !== updated.id)]
        .sort((a, b) => b.year - a.year || b.month - a.month));
      setLoadingSheet(true);
      setError('');
      setSheet(null);
      setSelectedSheetId(updated.id);
      setRevision(value => value + 1);
    }} />
  );

  // Fetch list of sheets first
  useEffect(() => {
    api.get('/sheets')
      .then(res => {
        const sheets = res.data?.data || [];
        setAllSheets(sheets);
        if (sheets.length > 0) {
          setLoadingSheet(true);
          setSelectedSheetId(sheets[0].id);
        }
      })
      .catch(() => setError("শিট তালিকা লোড করতে সমস্যা হয়েছে।"))
      .finally(() => setLoadingList(false));
  }, []);

  // Fetch specific sheet when selectedSheetId changes
  useEffect(() => {
    if (!selectedSheetId) return;
    const controller = new AbortController();

    api.get(`/sheets/${selectedSheetId}`, { signal: controller.signal })
      .then((res) => {
        const sheetData = res?.data?.data ?? res?.data ?? null;
        if (!sheetData || typeof sheetData !== 'object') {
          setError('শিটের তথ্য পাওয়া যায়নি।');
        } else {
          setSheet(sheetData);
        }
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setError('শিট লোড করতে সমস্যা হয়েছে।');
      })
      .finally(() => { if (!controller.signal.aborted) setLoadingSheet(false); });
    return () => controller.abort();
  }, [selectedSheetId, revision]);

  const handleDownloadPDF = useReactToPrint({
    contentRef: printRef,
    documentTitle: 'ushaan-sheet-report',
  });

  if (loadingList) {
    return (
      <div className="min-h-screen bg-white flex flex-col items-center justify-center">
        <span className="loading loading-spinner loading-lg text-emerald-600 mb-4" />
        <p className="text-slate-500 font-bold">লোড হচ্ছে...</p>
      </div>
    );
  }

  if (allSheets.length === 0) {
    return (
      <div className="min-h-screen bg-white flex flex-col items-center justify-center px-4">
        <p className="text-slate-800 font-bold mb-4">{error || 'কোনো শিট পাওয়া যায়নি'}</p>
        {generator}
        <button
          onClick={() => router.back()}
          className="px-6 py-2.5 bg-brand hover:bg-pine text-white text-sm font-bold rounded-xl transition-all"
        >
          পেছনে ফিরে যান
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white print:bg-white text-slate-900 font-sans">
      {/* Header section (hidden in print) */}
      <div className="print:hidden border-b border-slate-200 bg-slate-50 px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4 w-full sm:w-auto">
          <button onClick={() => router.back()} className="text-slate-500 hover:text-slate-800 transition-colors flex items-center gap-2 text-sm font-bold shrink-0">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            পেছনে
          </button>

          <div className="h-6 w-px bg-slate-300 hidden sm:block"></div>

          <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-start">
            <span className="text-base font-bold text-slate-600 shrink-0">শিট নির্বাচন:</span>
            <select
              value={selectedSheetId}
              onChange={e => { setLoadingSheet(true); setSheet(null); setError(""); setSelectedSheetId(e.target.value); }}
              className="px-4 py-2 bg-white border border-slate-300 rounded-lg text-base font-bold text-slate-800 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-all cursor-pointer flex-1 sm:flex-none sm:min-w-[180px]"
            >
              {allSheets.map((s) => (
                <option key={s.id} value={s.id}>
                  {MONTH_NAMES[s.month - 1]} {s.year}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center w-full sm:w-auto">
          <button
            onClick={handleDownloadPDF}
            disabled={loadingSheet || !sheet}
            className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-2 bg-brand hover:bg-pine disabled:opacity-50 text-white text-sm font-bold rounded-lg transition-all shadow-sm"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
            </svg>
            প্রিন্ট / PDF
          </button>
        </div>
      </div>

      {error && <div className="print:hidden max-w-4xl mx-auto px-4 mt-6 text-red-500 text-sm font-bold text-center">{error}</div>}

      {generator}

      {/* Printable Area Wrapper */}
      <div className="max-w-4xl mx-auto px-4 py-8 print:p-0 print:m-0 print:max-w-none">

        {loadingSheet && !sheet ? (
          <div className="flex justify-center py-20 print:hidden">
            <span className="loading loading-spinner loading-lg text-emerald-500" />
          </div>
        ) : sheet ? (
          <div ref={printRef}>
            <div className="bg-white text-black p-1 sm:p-8 print:p-0">

              <div className="text-center mb-6 sm:mb-8">
                <Image width={80} height={80} unoptimized loading="eager" src="/ushaan.webp" alt="Ushaan Logo" className="w-16 h-16 sm:w-20 sm:h-20 mx-auto mb-2 sm:mb-3" />
                <h1 className="text-xl sm:text-4xl font-bold">ঊষাণ</h1>
                <p className="text-sm sm:text-lg mt-1 sm:mt-2">মাসিক হিসাব বিবরণী</p>
                <p className="mt-1">{MONTH_NAMES[sheet.month - 1]} {sheet.year}</p>
              </div>

              <h2 className="text-lg sm:text-xl font-bold mt-6 sm:mt-8 mb-3 sm:mb-4">সকল ইউজারের পেমেন্ট অবস্থা</h2>

              <div className="overflow-x-auto pb-2">
                <table className="w-full border border-black border-collapse mb-6 sm:mb-8 text-[10px] sm:text-base">
                  <thead>
                    <tr>
                      <th className="border border-black p-1 sm:p-2 text-left">ইউজারের নাম</th>
                      <th className="border border-black p-1 sm:p-2 text-center">মাসিক চাঁদা</th>
                      <th className="border border-black p-1 sm:p-2 text-center">অবস্থা</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sheet.memberPayments?.map((member) => (
                      <tr key={member.id}>
                        <td className="border border-black p-1 sm:p-2">
                          <span>{member.name}</span>
                        </td>
                        <td className="border border-black p-1 sm:p-2 text-center text-[9px] sm:text-xs font-sans sm:font-mono leading-tight">
                          {member.displayAmount || `${member.monthlyAmount} ৳`}
                        </td>
                        <td className="border border-black p-1 sm:p-2 text-center">
                          {member.status === 'paid' ? 'পরিশোধিত' : 'বকেয়া'}
                        </td>
                      </tr>
                    ))}
                    <tr>
                      <td colSpan={2} className="border border-black p-1 sm:p-2 font-bold">মোট সংগ্রহ</td>
                      <td className="border border-black p-1 sm:p-2 text-center font-bold">
                        {Number(sheet.totalMemberIncome).toFixed(0)} ৳
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <h2 className="text-lg sm:text-xl font-bold mt-6 sm:mt-8 mb-3 sm:mb-4">মাসিক সারসংক্ষেপ</h2>

              <table className="w-full border border-black border-collapse mb-6 sm:mb-8 text-[10px] sm:text-base">
                <tbody>
                  <tr>
                    <td className="border border-black p-1 sm:p-2">সদস্য চাঁদা</td>
                    <td className="border border-black p-1 sm:p-2 text-right">+{Number(sheet.totalMemberIncome).toFixed(0)} ৳</td>
                  </tr>
                  <tr>
                    <td className="border border-black p-1 sm:p-2">জরিমানা আদায়</td>
                    <td className="border border-black p-1 sm:p-2 text-right">+{Number(sheet.totalFineIncome || 0).toFixed(0)} ৳</td>
                  </tr>
                  {Number(sheet.totalOtherIncome) > 0 && <tr>
                    <td className="border border-black p-1 sm:p-2">অন্যান্য আয়</td>
                    <td className="border border-black p-1 sm:p-2 text-right">+{Number(sheet.totalOtherIncome || 0)} ৳</td>
                  </tr>}
                  <tr>
                    <td className="border border-black p-1 sm:p-2">প্রজেক্ট আয়</td>
                    <td className="border border-black p-1 sm:p-2 text-right">+{Number(sheet.totalProjectIncome).toFixed(0)} ৳</td>
                  </tr>
                  <tr>
                    <td className="border border-black p-1 sm:p-2">মূলধন ফেরত</td>
                    <td className="border border-black p-1 sm:p-2 text-right">+{Number(sheet.totalCapitalReturn || 0).toFixed(0)} ৳</td>
                  </tr>
                  <tr>
                    <td className="border border-black p-1 sm:p-2">প্রজেক্ট বিনিয়োগ</td>
                    <td className="border border-black p-1 sm:p-2 text-right">-{Number(sheet.totalProjectExpense || 0).toFixed(0)} ৳</td>
                  </tr>
                  <tr>
                    <td className="border border-black p-1 sm:p-2">সাধারণ খরচ</td>
                    <td className="border border-black p-1 sm:p-2 text-right">-{Number(sheet.totalGeneralExpense || 0).toFixed(0)} ৳</td>
                  </tr>
                  <tr>
                    <td className="border border-black p-1 sm:p-2">বেতন</td>
                    <td className="border border-black p-1 sm:p-2 text-right">-{Number(sheet.totalSalary).toFixed(0)} ৳</td>
                  </tr>
                  <tr>
                    <td className="border border-black p-1 sm:p-2 font-bold">নিট এই মাসে</td>
                    <td className="border border-black p-1 sm:p-2 text-right font-bold">
                      {(Number(sheet.totalMemberIncome) + Number(sheet.totalOtherIncome || 0)
                        + Number(sheet.totalFineIncome || 0)
                        + Number(sheet.totalProjectIncome)
                        + Number(sheet.totalCapitalReturn || 0)
                        - Number(sheet.totalProjectExpense || 0)
                        - Number(sheet.totalSalary)
                        - Number(sheet.totalGeneralExpense || 0)
                      ).toFixed(0)} ৳
                    </td>
                  </tr>
                </tbody>
              </table>

              <h2 className="text-lg sm:text-xl font-bold mt-6 sm:mt-8 mb-3 sm:mb-4">সামগ্রিক ফান্ড অবস্থা</h2>

              <table className="w-full border border-black border-collapse mb-6 sm:mb-8 text-[10px] sm:text-base">
                <tbody>
                  <tr>
                    <td className="border border-black p-1 sm:p-2">আগের ব্যালেন্স</td>
                    <td className="border border-black p-1 sm:p-2 text-right">{Number(sheet.previousBalance).toFixed(0)} ৳</td>
                  </tr>
                  <tr>
                    <td className="border border-black p-1 sm:p-2">হাতে নগদ</td>
                    <td className="border border-black p-1 sm:p-2 text-right">{Number(sheet.cashInHand).toFixed(0)} ৳</td>
                  </tr>
                  <tr>
                    <td className="border border-black p-1 sm:p-2">বিনিয়োগকৃত</td>
                    <td className="border border-black p-1 sm:p-2 text-right">{Number(sheet.totalInvested).toFixed(0)} ৳</td>
                  </tr>
                  <tr>
                    <td className="border border-black p-1 sm:p-2 font-bold">মোট সম্পদ</td>
                    <td className="border border-black p-1 sm:p-2 text-right font-bold">{Number(sheet.totalAsset).toFixed(0)} ৳</td>
                  </tr>
                </tbody>
              </table>

            </div>
          </div>
        ) : null}

      </div>
    </div>
  );
}
