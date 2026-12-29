'use client';

import Link from 'next/link';
import PageLoading, { LoadError } from '@/components/PageLoading';
import { useList } from '@/lib/useList';

export default function ProjectsPage() {
  const { rows: projects, loading, error, retry } = useList('/projects?view=summary');

  if (loading) return <PageLoading />;
  if (error) return <LoadError retry={retry} />;

  const activeProjects = projects.filter(p => p.status === 'active');
  const completedProjects = projects.filter(p => p.status === 'completed');

  return (
    <div className="portal">
      <div className="shell py-8">
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-ink">প্রজেক্টসমূহ</h1>
          <p className="text-muted text-sm mt-1">সকল বিনিয়োগ প্রজেক্টের তালিকা</p>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-3 mb-8">
          {[
            { label: 'মোট প্রজেক্ট', value: projects.length, color: 'text-ink' },
            { label: 'সক্রিয়', value: activeProjects.length, color: 'text-brand' },
            { label: 'সম্পন্ন', value: completedProjects.length, color: 'text-muted' },
          ].map((s, i) => (
            <div key={i} className="panel p-4 text-center">
              <p className={`text-2xl font-bold ${s.color}`}>{s.value}</p>
              <p className="text-xs text-muted mt-1">{s.label}</p>
            </div>
          ))}
        </div>

        {projects.length === 0 ? (
          <div className="text-center py-20">
            <p className="text-5xl mb-4">—</p>
            <p className="text-muted">কোনো প্রজেক্ট নেই</p>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Active */}
            {activeProjects.length > 0 && (
              <div>
                <h2 className="text-sm font-bold text-brand mb-3 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  সক্রিয় প্রজেক্ট
                </h2>
                <div className="space-y-3">
                  {activeProjects.map(project => (
                    <ProjectCard key={project.id} project={project} />
                  ))}
                </div>
              </div>
            )}

            {/* Completed */}
            {completedProjects.length > 0 && (
              <div className="mt-6">
                <h2 className="text-sm font-bold text-muted mb-3 flex items-center gap-1.5">
                  <svg className="w-3.5 h-3.5 text-muted shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                  সম্পন্ন প্রজেক্ট
                </h2>
                <div className="space-y-3">
                  {completedProjects.map(project => (
                    <ProjectCard key={project.id} project={project} />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function ProjectCard({ project }) {
  const s = project.summary;
  const isCompleted = project.status === 'completed';
  const netProfit = s
    ? isCompleted
      ? s.totalProfit + s.capitalReturn - (Number(s.openingInvested) + Number(s.totalExpense))
      : s.totalProfit
    : 0;
  const isProfit = netProfit >= 0;

  return (
    <Link href={`/projects/${project.id}`}
      className="block bg-white border border-line hover:border-amber-500/20 rounded-2xl p-5 transition-colors group">
      <div className="flex items-start justify-between mb-4">
        <div>
          <h3 className="text-base font-bold text-ink group-hover:text-pine transition-colors">{project.name}</h3>
          {project.description && <p className="text-xs text-muted mt-0.5">{project.description}</p>}
          <div className="flex gap-2 mt-1">
            {project.startDate && <span className="text-xs text-muted">শুরু: {new Date(project.startDate).toLocaleDateString('bn-BD')}</span>}
            {project.endDate && <span className="text-xs text-muted">শেষ: {new Date(project.endDate).toLocaleDateString('bn-BD')}</span>}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {s && (
            <span className={`text-xs font-bold px-2.5 py-1 rounded-lg ${isProfit ? 'bg-emerald-500/10 text-brand' : 'bg-red-500/10 text-danger'}`}>
              {isProfit ? `+${netProfit.toFixed(0)} ৳` : `${netProfit.toFixed(0)} ৳`}
            </span>
          )}
          {project.status === 'active' ? (
            <span className="inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-lg border bg-emerald-500/10 text-brand border-emerald-500/20">
              <span className="w-1 h-1 rounded-full bg-emerald-400" />
              সক্রিয়
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-lg border bg-mist text-muted border-line">
              <svg className="w-3 h-3 text-muted shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
              সম্পন্ন
            </span>
          )}
        </div>
      </div>

      {s && (
        <div className={`grid grid-cols-2 ${isCompleted ? "sm:grid-cols-4" : "sm:grid-cols-5"} gap-2`}>
          {[
            { label: 'পুরনো বিনিয়োগ', value: `${Number(s.openingInvested).toFixed(0)} ৳`, color: 'text-ink' },
            { label: 'নতুন বিনিয়োগ', value: `${Number(s.newExpense).toFixed(0)} ৳`, color: 'text-danger' },
            { label: 'মোট মুনাফা', value: `${Number(s.totalProfit).toFixed(0)} ৳`, color: 'text-brand' },
            { label: 'মূলধন ফেরত', value: `${Number(s.capitalReturn).toFixed(0)} ৳`, color: 'text-brand' },
            ...(!isCompleted ? [{ label: 'এখনো বাইরে', value: `${Number(s.stillOutside).toFixed(0)} ৳`, color: 'text-brand' }] : []),
          ].map((item, i) => (
            <div key={i} className={`bg-mist rounded-lg p-3 text-center ${i === 4 ? "col-span-2 sm:col-span-1" : ""}`}>
              <p className={`text-sm font-bold ${item.color}`}>{item.value}</p>
              <p className="text-xs text-muted mt-0.5">{item.label}</p>
            </div>
          ))}
        </div>
      )}
    </Link>
  );
}
