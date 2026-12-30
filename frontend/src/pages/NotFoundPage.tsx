import { ArrowLeft, Compass } from 'lucide-react';
import { Link } from 'react-router-dom';
import { buttonStyles } from '@/components/ui';
import { ROUTES } from '@/constants/routes';

/** Shown for any URL the app does not know. */
export function NotFoundPage() {
  return (
    <section className="flex min-h-[60vh] flex-col items-center justify-center px-4 py-16 text-center">
      <span className="flex size-12 items-center justify-center rounded-card bg-primary-soft text-primary">
        <Compass className="size-6" aria-hidden="true" />
      </span>
      <p className="mt-5 type-eyebrow text-accent-ink">Error 404</p>
      <h1 className="mt-2 type-page-title text-primary">Page not found</h1>
      <p className="mt-3 max-w-md type-body text-ink-muted">
        The page you are looking for does not exist or has been moved.
      </p>
      <Link to={ROUTES.home} className={buttonStyles({ className: 'mt-7' })}>
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to home
      </Link>
    </section>
  );
}
