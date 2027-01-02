import Link from 'next/link';
import { ArrowRight, FilePlus2, FolderTree, HandCoins, ReceiptText } from 'lucide-react';
import { sections } from '@/lib/accounting';

const icons = { income: FilePlus2, chart: FolderTree, receive: HandCoins, expense: ReceiptText };

export default function AccountingLinks({ quick = false, incomeOnly = false }) {
  const keys = !quick ? ['chart'] : incomeOnly ? ['income'] : ['income', 'receive', 'expense'];
  return (
    <section>
      {quick && <h2 className="font-bold mb-3">দ্রুত কাজ</h2>}
      <div className={'grid gap-3 ' + (keys.length > 1 ? 'lg:grid-cols-3' : 'max-w-xl')}>
        {keys.map(key => {
          const { title, path, detail } = sections[key];
          const Icon = icons[key];
          return (
            <Link key={key} href={path} className="panel group p-5 flex items-center gap-3">
              <span className={'rounded-xl p-3 ' + (key === 'expense' ? 'bg-sand text-amber-800' : 'bg-mint text-brand')}>
                <Icon size={24} />
              </span>
              <span>
                <strong lang="en" className="text-pine">{title}</strong>
                <span className="block text-sm text-muted mt-1">{detail}</span>
              </span>
              <ArrowRight className="ml-auto text-muted group-hover:text-brand shrink-0" size={18} />
            </Link>
          );
        })}
      </div>
    </section>
  );
}
