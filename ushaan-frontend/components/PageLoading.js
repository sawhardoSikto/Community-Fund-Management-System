export default function PageLoading() {
  return (
    <div role="status" className="shell page-loading">
      <p className="flex gap-3 items-center"><span className="loading loading-spinner loading-sm" />তথ্য লোড হচ্ছে…</p>
      <div className="skeleton-line" />
      <div className="skeleton-line" />
    </div>
  );
}

export function LoadError({ retry }) {
  return (
    <div className="shell text-center py-24" role="alert">
      <p className="mb-4">তথ্য লোড করা যায়নি। সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।</p>
      <button className="action" onClick={retry}>আবার চেষ্টা করুন</button>
    </div>
  );
}
