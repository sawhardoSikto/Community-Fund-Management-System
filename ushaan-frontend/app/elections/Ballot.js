import { useState } from 'react';
import { ArrowRight, CircleMinus, LockKeyhole, Trophy } from 'lucide-react';
import UserAvatar from '@/components/UserAvatar';
import ConfirmDialog from './ConfirmDialog';
import { bn } from './shared';

function Candidate({ person }) {
  return (
    <>
      <UserAvatar user={person} className="size-10 rounded-full" />
      <span className="flex-1 font-semibold">{person.name}
        <span className="block text-xs text-muted font-normal">সদস্য #{bn(person.id)}</span>
      </span>
    </>
  );
}

function PositionResult({ position, turnout }) {
  const { winnerIds, candidates, abstentions } = position;
  const tied = winnerIds.length > 1;
  return (
    <>
      {!winnerIds.length && <p className="text-muted text-sm mt-2">কোনো প্রার্থী ভোট পাননি।</p>}
      {tied && <p className="mt-2 rounded-lg px-3 py-2 bg-sand text-sm">সর্বোচ্চ ভোট সমান। এই পদে একক বিজয়ী নেই।</p>}
      <ol className="divide-y divide-line">
        {[...candidates].sort((a, b) => b.votes - a.votes).map(person => {
          const leading = winnerIds.includes(person.id);
          return (
            <li key={person.id} className="py-4">
              <div className="flex items-center gap-3">
                <Candidate person={person} />
                <span className="text-right text-sm font-bold">
                  {bn(person.votes)} ভোট
                  {leading && <span className="flex items-center gap-1 text-xs text-brand">
                    <Trophy size={14} /> {tied ? 'সমান ভোট' : 'বিজয়ী'}
                  </span>}
                </span>
              </div>
              <div className="mt-2 ml-[52px] h-1.5 overflow-hidden rounded-full bg-mist">
                <div className={`h-full rounded-full ${leading ? 'bg-brand' : 'bg-brand/40'}`}
                  style={{ width: (turnout ? person.votes / turnout * 100 : 0) + '%' }} />
              </div>
            </li>
          );
        })}
      </ol>
      <p className="text-muted text-xs">ভোটদানে বিরত ছিলেন {bn(abstentions)} জন</p>
    </>
  );
}

export default function Ballot({ election, onSaved }) {
  const [selected, setSelected] = useState({});
  const [review, setReview] = useState(false);
  const { positions, status, eligible, hasVoted } = election;
  const voting = status === 'open' && eligible && !hasVoted;
  const completed = Object.keys(selected).length;

  return (
    <div className={voting ? 'space-y-4 screen-only' : 'space-y-4'}>
      {voting && (
        <p className="text-sm text-muted">প্রতি পদে একজন প্রার্থী বেছে নিন। কোনো পদে ভোট দিতে না চাইলে “ভোটদানে বিরত” বাছাই করুন।</p>
      )}
      {positions.map((position, index) => (
        <section className="panel p-5 sm:p-6" key={position.name} aria-labelledby={'office-' + index}>
          <div className="flex items-center gap-3">
            <span className="inline-grid place-items-center rounded-lg size-8 shrink-0 bg-mint text-brand font-bold">{bn(index + 1)}</span>
            <h3 id={'office-' + index} className="font-bold text-lg flex-1">{position.name}</h3>
            <span className="text-muted text-xs">{bn(position.candidates.length)} জন প্রার্থী</span>
          </div>
          {status === 'closed' ? (
            <PositionResult position={position} turnout={election.turnout} />
          ) : voting ? (
            <fieldset className="min-w-0 mt-4 grid gap-3 sm:grid-cols-2" aria-labelledby={'office-' + index}>
              {[...position.candidates, null].map(person => {
                const id = person?.id ?? null;
                return (
                  <label key={id ?? 'skip'} className={`flex cursor-pointer items-center gap-3 p-3 rounded-xl border transition-colors hover:border-brand focus-within:ring-2 focus-within:ring-brand/40 ${selected[index] === id ? 'bg-mint/70 border-brand' : 'border-line'}`}>
                    {person ? <Candidate person={person} /> : (
                      <>
                        <span className="size-10 grid place-items-center rounded-full bg-mist text-muted"><CircleMinus size={19} /></span>
                        <span className="text-muted text-sm flex-1">ভোটদানে বিরত</span>
                      </>
                    )}
                    <input type="radio" name={'office-' + index} className="size-5 shrink-0" autoComplete="off"
                      checked={selected[index] === id} onChange={() => setSelected({ ...selected, [index]: id })} />
                  </label>
                );
              })}
            </fieldset>
          ) : (
            <ul className="mt-4 grid gap-4 sm:grid-cols-2">
              {position.candidates.map(person => (
                <li key={person.id} className="flex items-center gap-3"><Candidate person={person} /></li>
              ))}
            </ul>
          )}
        </section>
      ))}
      {voting && (
        <div className="screen-only flex flex-wrap items-center justify-between gap-4 pt-2">
          <div className="text-sm">
            <p aria-live="polite" className="font-bold">{bn(positions.length)}টি পদের মধ্যে {bn(completed)}টির সিদ্ধান্ত দিয়েছেন</p>
            <p className="mt-1 text-xs text-muted flex items-center gap-1.5"><LockKeyhole size={14} /> আপনার নামের সঙ্গে ভোটের পছন্দ সংরক্ষণ করা হয় না।</p>
          </div>
          <button className="action w-full sm:w-auto" disabled={completed !== positions.length} onClick={() => setReview(true)}>
            ব্যালট যাচাই করুন <ArrowRight size={17} />
          </button>
          {review && <ConfirmDialog action="vote" election={election} onCancel={() => setReview(false)} onSaved={onSaved}
            choices={positions.map((p, i) => ({ position: p.name, candidateId: selected[i] }))} />}
        </div>
      )}
    </div>
  );
}
