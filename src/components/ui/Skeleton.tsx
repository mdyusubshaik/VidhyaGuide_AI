export function SkeletonBlock({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-md bg-slate-200 dark:bg-slate-800 ${className}`}
    />
  );
}

export function JobMatchSkeleton() {
  return (
    <div
      role="status"
      aria-label="Matching your resume to the job description"
      className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4"
    >
      <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 p-4 flex items-center justify-between gap-4">
        <div className="space-y-2 flex-1 min-w-0">
          <SkeletonBlock className="h-3 w-28" />
          <SkeletonBlock className="h-4 w-48 max-w-full" />
          <SkeletonBlock className="h-3 w-40 max-w-full" />
        </div>
        <SkeletonBlock className="h-10 w-16 shrink-0" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {[0, 1].map((col) => (
          <div
            key={col}
            className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3"
          >
            <SkeletonBlock className="h-4 w-36" />
            <SkeletonBlock className="h-12 w-full" />
            <SkeletonBlock className="h-12 w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function RewriteSkeleton() {
  return (
    <div
      role="status"
      aria-label="Preparing a suggested rewrite"
      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
    >
      <SkeletonBlock className="h-3 w-44" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <SkeletonBlock className="h-14 w-full" />
        <SkeletonBlock className="h-14 w-full" />
      </div>
    </div>
  );
}

export function PlanListSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div
      role="status"
      aria-label="Updating your study plan"
      className="space-y-4"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="vg-card p-5 sm:p-6 space-y-3"
        >
          <div className="flex items-center gap-3">
            <SkeletonBlock className="h-5 w-5 shrink-0" />
            <SkeletonBlock className="h-4 w-16" />
            <SkeletonBlock className="h-4 w-48 max-w-full" />
          </div>
          <SkeletonBlock className="h-3 w-3/4" />
          <div className="space-y-2 pt-1">
            <SkeletonBlock className="h-3 w-full" />
            <SkeletonBlock className="h-3 w-5/6" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
            <SkeletonBlock className="h-16 w-full" />
            <SkeletonBlock className="h-16 w-full" />
          </div>
        </div>
      ))}
    </div>
  );
}
