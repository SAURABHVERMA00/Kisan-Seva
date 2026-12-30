import { ErrorState } from '@/components/ui';

interface ErrorFallbackProps {
  /** Shown only while developing, to help find the cause. Never shown to real users. */
  details?: string;
}

/** What the user sees when a part of the app crashed. */
export function ErrorFallback({ details }: ErrorFallbackProps) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-4">
      <ErrorState
        message="This page could not be shown. Reloading usually fixes it. If it keeps happening, please try again a little later."
        retryLabel="Reload the page"
        onRetry={() => window.location.reload()}
      />
      {details ? (
        <pre className="max-w-full overflow-x-auto rounded-card border border-line bg-surface p-4 text-left text-xs text-ink">
          {details}
        </pre>
      ) : null}
    </div>
  );
}
