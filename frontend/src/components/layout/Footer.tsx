import { Container } from '@/components/layout/Container';
import { APP_NAME, APP_TAGLINE } from '@/constants/app';

export function Footer() {
  return (
    <footer className="border-t border-line bg-surface">
      <Container className="flex flex-col gap-1 py-6 type-small text-ink-muted sm:flex-row sm:items-center sm:justify-between">
        <p>
          &copy; {new Date().getFullYear()} {APP_NAME}
        </p>
        <p>{APP_TAGLINE}</p>
      </Container>
    </footer>
  );
}
