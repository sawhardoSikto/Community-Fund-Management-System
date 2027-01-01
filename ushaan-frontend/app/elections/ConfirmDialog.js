import { useEffect, useRef, useState } from 'react';
import { LockKeyhole } from 'lucide-react';
import api from '@/lib/api';
import { bn, errorMessage } from './shared';

const actions = {
  open: ['ভোট গ্রহণ শুরু করবেন?', 'ভোট শুরু করুন'],
  close: ['ভোট গ্রহণ শেষ করবেন?', 'শেষ করে ফল প্রকাশ করুন'],
  delete: ['নির্বাচন মুছে ফেলবেন?', 'মুছে ফেলুন'],
  deleteDraft: ['খসড়া মুছে ফেলবেন?', 'মুছে ফেলুন'],
  deleteNotifications: ['নোটিফিকেশন মুছে ফেলবেন?', 'নোটিফিকেশন মুছুন'],
  vote: ['আপনার ব্যালট যাচাই করুন', 'ভোট জমা দিন'],
};

export default function ConfirmDialog({ election, action, choices, onCancel, onSaved }) {
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const draft = election.status === 'draft';
  const [title, label] = actions[action === 'delete' && draft ? 'deleteDraft' : action];
  const destructive = action === 'delete' || action === 'deleteNotifications';

  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  async function confirm(event) {
    event.preventDefault();
    const deadline = new FormData(event.currentTarget).get('deadline');
    const url = '/elections/' + election.id;
    setBusy(true);
    setError('');
    try {
      if (action === 'delete') await api.delete(url, { params: { status: election.status } });
      else if (action === 'deleteNotifications') await api.delete(url + '/notifications');
      else if (action === 'vote') await api.post(url + '/vote', { choices });
      else if (action === 'open') await api.post(url + '/open', deadline ? { endsAt: new Date(deadline + '+06:00').toISOString() } : {});
      else await api.post(url + '/close');
      await onSaved(action);
    } catch (error) {
      setError(errorMessage(error));
      setBusy(false);
    }
  }

  return (
    <dialog ref={ref} aria-labelledby="confirm-title" onCancel={event => busy ? event.preventDefault() : onCancel()}
      className="m-auto max-h-[90dvh] w-[92%] max-w-md rounded-2xl bg-white p-5 text-ink sm:p-6 backdrop:bg-black/50">
      <h2 id="confirm-title" className="font-bold text-xl">{title}</h2>
      <p className="text-brand mt-1 font-semibold">{destructive && `#${bn(election.id)} · `}{election.title}</p>
      <form onSubmit={confirm} className="mt-4 text-sm">
        <fieldset disabled={busy} className="min-w-0 space-y-4">
          {action === 'vote' && (
            <>
              <dl className="divide-y divide-line bg-mist rounded-xl px-4">
                {choices.map(({ position, candidateId }, index) => {
                  const selected = election.positions[index].candidates.find(c => c.id === candidateId);
                  return (
                    <div key={position} className="flex gap-3 justify-between py-3">
                      <dt className="text-muted">{position}</dt>
                      <dd className="text-right font-bold">{selected ? selected.name + ' · #' + bn(selected.id) : 'ভোটদানে বিরত'}</dd>
                    </div>
                  );
                })}
              </dl>
              <p className="flex gap-2"><LockKeyhole className="text-brand shrink-0" size={17} />
                জমা দেওয়ার পর আপনার পছন্দ আর দেখা বা পরিবর্তন করা যাবে না।</p>
            </>
          )}
          {action === 'open' && (
            <>
              <p>এখন অনুমোদিত ও সক্রিয় সব সদস্য ভোট দিতে পারবেন। শুরু হলে পদ, প্রার্থী ও ভোটার তালিকা আর বদলানো যাবে না।</p>
              <label className="block font-semibold">ভোট শেষের সময় (বাংলাদেশ সময়)
                <input type="datetime-local" name="deadline" className="auth-input mt-1 block" />
              </label>
              <p className="text-xs text-muted">সময় খালি রাখলে আপনি শেষ করা পর্যন্ত ভোট চলবে। ভোট শেষ হলেই ফল প্রকাশ হবে।</p>
            </>
          )}
          {action === 'close' && (
            <p>{bn(election.electorate)} জনের মধ্যে {bn(election.turnout)} জন ভোট দিয়েছেন। এখন শেষ করলে সবাই ফলাফল দেখতে পাবেন। ভোট আবার চালু করা যাবে না।</p>
          )}
          {action === 'deleteNotifications' && (
            <p>সব ভোটারের ইনবক্স থেকে এই নির্বাচন শুরুর নোটিফিকেশন স্থায়ীভাবে মুছে যাবে। নির্বাচন ও ফলাফল অক্ষত থাকবে।</p>
          )}
          {action === 'delete' && (
            <p className="text-danger">
              {draft ? 'এই খসড়ার সব পদ ও প্রার্থীর তালিকা মুছে যাবে।' : 'নির্বাচন, ফলাফল ও ভোটার তালিকা স্থায়ীভাবে মুছে যাবে।'}
              {election.hasNotifications && ' সব ভোটারের ইনবক্স থেকে এই নির্বাচনের নোটিফিকেশনও মুছে যাবে।'}
            </p>
          )}
          {error && <p role="alert" className="text-danger">{error}</p>}
          <div className="flex flex-wrap gap-4 items-center justify-end pt-2">
            <button type="button" onClick={onCancel}>{action === 'vote' ? 'ফিরে যান' : 'বাতিল'}</button>
            <button type="submit" className={destructive ? 'bg-danger text-white rounded-lg px-4 py-2' : 'action compact'}>
              {busy ? 'অপেক্ষা করুন…' : label}
            </button>
          </div>
        </fieldset>
      </form>
    </dialog>
  );
}
