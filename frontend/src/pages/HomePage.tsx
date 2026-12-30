import { CircleAlert, CircleCheck, RotateCw } from 'lucide-react';
import { Container } from '@/components/layout/Container';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card, LoadingState, OutlineButton } from '@/components/ui';
import { env } from '@/config/env';
import { APP_NAME, APP_TAGLINE } from '@/constants/app';
import { useApiHealth } from '@/hooks/useApiHealth';
import { getErrorMessage } from '@/lib/ApiError';

/** Live check that this frontend can talk to the backend. */
function ApiStatusCard() {
  const { data, error, isPending, isFetching, refetch } = useApiHealth();

  return (
    <Card>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="type-card-title text-ink">Backend connection</h2>
          <p className="mt-1 type-small break-all text-ink-muted">{env.apiBaseUrl}</p>
        </div>
        <OutlineButton
          className="self-start"
          leftIcon={RotateCw}
          onClick={() => void refetch()}
          disabled={isFetching}
        >
          Check again
        </OutlineButton>
      </div>

      <div className="mt-5 border-t border-line pt-5" aria-live="polite">
        {isPending || isFetching ? (
          <LoadingState size="sm" label="Checking the API" />
        ) : error ? (
          <div className="flex items-start gap-3 type-small">
            <CircleAlert className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden="true" />
            <div>
              <p className="font-semibold text-ink">Not connected</p>
              <p className="mt-1 text-ink-muted">{getErrorMessage(error)}</p>
              <p className="mt-1 text-ink-muted">
                Start the backend, and make sure its <code>CORS_ALLOWED_ORIGINS</code> includes{' '}
                <code>{window.location.origin}</code>.
              </p>
            </div>
          </div>
        ) : (
          <div className="flex items-start gap-3 type-small">
            <CircleCheck className="mt-0.5 size-5 shrink-0 text-success" aria-hidden="true" />
            <div>
              <p className="font-semibold text-ink">Connected</p>
              <p className="mt-1 text-ink-muted">
                The API answered with status &ldquo;{data.status}&rdquo;.
              </p>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}

/**
 * TEMPORARY home page. It only proves that the foundation works: styling,
 * routing, and a real request to the backend through Axios and TanStack Query.
 * The real home page replaces it in a later step.
 */
export default function HomePage() {
  return (
    <Container className="py-16 sm:py-24">
      <div className="max-w-2xl">
        <PageHeader
          eyebrow="Project foundation"
          title={`${APP_NAME} is set up`}
          description={`${APP_TAGLINE} A marketplace where farmers buy fertilizers, crop protection, seeds and other farm inputs from verified local shops. This placeholder page confirms that the application renders; the real pages come in the next steps.`}
        />
        <div className="mt-10">
          <ApiStatusCard />
        </div>
      </div>
    </Container>
  );
}
