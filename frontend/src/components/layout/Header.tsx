import { Palette, Sprout } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Container } from '@/components/layout/Container';
import { env } from '@/config/env';
import { APP_NAME } from '@/constants/app';
import { ROUTES } from '@/constants/routes';

/** Site header. Navigation, search and the account menu are added in later steps. */
export function Header() {
  return (
    <header className="border-b border-line bg-surface">
      <Container className="flex h-16 items-center justify-between gap-4">
        <Link
          to={ROUTES.home}
          className="flex items-center gap-2.5"
          aria-label={`${APP_NAME} home`}
        >
          <span className="flex size-9 items-center justify-center rounded-control bg-primary text-white">
            <Sprout className="size-5" aria-hidden="true" />
          </span>
          <span className="text-lg font-semibold tracking-tight text-primary">{APP_NAME}</span>
        </Link>

        {/* Only while developing: the link and its route are left out of production builds. */}
        {env.isDevelopment ? (
          <Link
            to={ROUTES.designSystem}
            className="flex items-center gap-1.5 type-nav text-ink-muted hover:text-primary"
          >
            <Palette className="size-4" aria-hidden="true" />
            Design system
          </Link>
        ) : null}
      </Container>
    </header>
  );
}
