import { Clock3, LockKeyhole } from 'lucide-react';
import { bn, labels, when } from './shared';

export default function ElectionHeader({ election, children }) {
  const { id, title, positionCount, positions, status, turnout, electorate, openedAt, endsAt } = election;
  const draft = status === 'draft';
  const live = status === 'open';
  const percent = electorate ? turnout / electorate * 100 : 0;
  return (
    <div className="flex flex-wrap gap-5 items-center justify-between rounded-2xl bg-pine text-white p-5 sm:p-7">
      <div className="flex-1 min-w-[min(17rem,100%)]">
        <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1">
            <span className={`size-2 rounded-full ${live ? 'bg-emerald-300' : 'bg-amber-300'}`} />
            {labels[status]}
            {live && <span className="border-l border-white/25 pl-2 text-emerald-200">লাইভ</span>}
          </span>
          <span className="text-mint">নির্বাচন #{bn(id)} · {bn(positionCount ?? positions.length)}টি পদ</span>
        </div>
        <h2 className="text-2xl mt-3 font-bold wrap-anywhere">{title}</h2>
        {draft ? <p className="mt-2 text-mint text-sm">শুধু আপনি এই খসড়া দেখতে পাচ্ছেন।</p> : (
          <div className="mt-2 flex items-start gap-2 text-xs text-mint">
            <Clock3 size={15} className="mt-0.5 shrink-0" />
            <div>
              <p>শুরু {when(openedAt)}</p>
              {endsAt && <p>{status === 'closed' ? 'শেষ হয়েছে' : 'শেষ হবে'} {when(endsAt)}</p>}
              <p className="opacity-80">বাংলাদেশ সময়</p>
            </div>
          </div>
        )}
      </div>
      {!draft && (
        <div className="w-full sm:w-56" aria-live="polite" aria-atomic="true">
          <div className="flex items-end justify-between gap-3">
            <p className="text-sm text-mint">ভোট পড়েছে</p>
            <strong className="text-2xl text-[#ffd480]">{bn(percent)}%</strong>
          </div>
          <div className="my-2 rounded-full bg-white/20 h-2 overflow-hidden">
            <div className="bg-[#ffd480] h-full rounded-full" style={{ width: percent + '%' }} />
          </div>
          <p className="text-sm">{bn(electorate)} জনের মধ্যে {bn(turnout)} জন</p>
        </div>
      )}
      {live && (
        <div className="w-full flex flex-wrap items-center justify-between gap-3 border-t border-white/15 pt-4 text-sm">
          <p className="flex items-start gap-2 text-mint">
            <LockKeyhole size={16} className="mt-0.5 shrink-0" />
            <span><strong className="text-white">গোপন ব্যালট।</strong> কাকে ভোট দিয়েছেন, তা আপনার পরিচয়ের সঙ্গে সংরক্ষণ করা হয় না।</span>
          </p>
          {children}
        </div>
      )}
    </div>
  );
}
