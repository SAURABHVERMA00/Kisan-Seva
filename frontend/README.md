# AgroMart Frontend

The web frontend of **AgroMart**, a multi-vendor marketplace where farmers buy fertilizers,
crop protection, seeds and other farm inputs from verified local shops. The backend lives
in `../backend` and is developed separately.

> **Current status: Step 12, design system.** On top of the Step 11 foundation there is now
> a set of design tokens and reusable components (buttons, form controls, cards, badges,
> alerts, loading/empty/error states, and marketplace cards), with a development-only
> preview page. Authentication, real product pages, the cart and the dashboards are not
> built yet.

## Technology stack

| Purpose      | Tool                                                       |
| ------------ | ---------------------------------------------------------- |
| UI           | React 19 + TypeScript 6 (strict)                           |
| Build tool   | Vite 8                                                     |
| Styling      | Tailwind CSS 4 (configured in CSS)                         |
| Routing      | React Router 7 (`react-router-dom`)                        |
| HTTP         | Axios                                                      |
| Server state | TanStack Query 5                                           |
| Forms        | React Hook Form + Zod (used from the next steps on)        |
| Icons        | Lucide React                                               |
| Font         | Inter, bundled with the app (`@fontsource-variable/inter`) |
| Code quality | ESLint + Prettier (same style as the backend)              |

## Getting started

Requires Node.js 20.19+ or 22.12+ (developed on Node 24).

```bash
cd frontend
npm install
cp .env.example .env      # then adjust if your backend is not on port 5000
npm run dev               # http://localhost:5173
```

The dev server always uses port **5173**. The backend only accepts browser requests from
the origins in its `CORS_ALLOWED_ORIGINS`, so `backend/.env` must contain
`CORS_ALLOWED_ORIGINS=http://localhost:5173`. The temporary home page shows whether the
backend can be reached.

## Environment variables

| Variable            | Required | Example                     | Description                                    |
| ------------------- | -------- | --------------------------- | ---------------------------------------------- |
| `VITE_API_BASE_URL` | Yes      | `http://localhost:5000/api` | Base URL of the backend API, no trailing slash |

Variables are validated in `src/config/env.ts` when the app loads. Only variables starting
with `VITE_` reach the browser, and everything that reaches the browser is public: **never
put a secret in the frontend's `.env`**. Restart the dev server after changing it.

## Scripts

| Command                | What it does                                         |
| ---------------------- | ---------------------------------------------------- |
| `npm run dev`          | Development server with hot reload                   |
| `npm run build`        | Type-checks, then builds for production into `dist/` |
| `npm run preview`      | Serves the production build locally                  |
| `npm run typecheck`    | TypeScript check only                                |
| `npm run lint`         | ESLint                                               |
| `npm run format`       | Formats every file with Prettier                     |
| `npm run format:check` | Checks formatting without changing files             |

## Folder structure

```text
src/
├── assets/               # Images imported by components
├── components/
│   ├── common/           # App-wide building blocks (ErrorBoundary, RouteError, ErrorFallback)
│   ├── layout/           # Header, Footer, Container, PageHeader, SectionHeader
│   ├── marketplace/      # CategoryCard, ProductCard, ProductCardSkeleton, TrustFeatureCard
│   └── ui/               # The design system: one folder per component family
│       ├── Alert/  Avatar/  Badge/  Button/  Card/  Divider/
│       ├── Feedback/     # LoadingState, EmptyState, ErrorState
│       ├── Form/         # Input, PasswordInput, SearchInput, Select, Textarea, Checkbox, RadioButton, ...
│       ├── Skeleton/  Spinner/  Tooltip/
│       ├── tones.ts      # The shared list of tones (success, warning, ...) and their colours
│       └── index.ts      # Import everything from '@/components/ui'
├── config/               # env.ts: validated environment variables
├── constants/            # Route paths, query keys, app name, status colours
├── hooks/                # Reusable hooks (data hooks wrap TanStack Query)
├── layouts/              # Page frames (RootLayout: header + page + footer)
├── lib/                  # Configured libraries: Axios instance, QueryClient, ApiError
├── pages/                # One component per route
│   └── design-system/    # Development-only preview page and its sample data
├── routes/               # Router definition and lazy-loaded pages
├── services/             # Functions that call the backend, one file per API area
├── types/                # Shared TypeScript types
├── utils/                # Small pure helpers (cn, formatCurrency, formatStatus)
├── App.tsx               # Providers + router
├── main.tsx              # Entry point
└── index.css             # Tailwind import, design tokens, type scale
```

Import from `src` with the `@/` alias: `import { api } from '@/lib/api'`.

## How data flows

```text
page / component  ->  hook (useQuery)  ->  service function  ->  api (Axios)  ->  backend
```

- **Services** (`src/services`) are the only files that know backend URLs.
- **`src/lib/api.ts`** is the single Axios instance. It turns every failure into an
  `ApiError` with `status`, a user-ready `message`, `fieldErrors` (validation) and
  `retryAfterSeconds` (rate limit), so components never deal with Axios details.
- **`src/lib/queryClient.ts`** retries only network failures and 5xx answers, never 4xx,
  and never repeats a mutation.

## Design system

### Viewing it

```bash
npm run dev
# then open http://localhost:5173/design-system
```

The preview page shows every token and component with all variants and states. It is for
development only: the route is not registered and the page's code is not included when
building for production, where `/design-system` shows the normal "Page not found". The
products, brands, sellers and prices on it are sample data.

### Colour tokens

Colours are written once, in `src/index.css`. Components use the token names below (as
`bg-…`, `text-…`, `border-…`), never hex values. Tailwind's built-in palette (`red-500`,
`gray-200`, …) is switched off, so only these colours exist.

| Token                                 | Value                                      | Use                                                           |
| ------------------------------------- | ------------------------------------------ | ------------------------------------------------------------- |
| `primary`                             | `#14532D` Forest Green                     | Brand, primary buttons, headings                              |
| `primary-hover`                       | `#166534` Deep Green                       | Hover and active states                                       |
| `fresh`                               | `#22C55E` Fresh Green                      | Small highlights only, not text                               |
| `primary-soft`, `primary-line`        | pale green tints                           | Quiet green surfaces and their borders                        |
| `accent`                              | `#D4A843` Earthy Gold                      | Sparing accents, not text                                     |
| `accent-ink`, `accent-soft`           | dark gold, pale gold                       | Gold text (eyebrows) and gold badges                          |
| `beige`                               | `#F7F5EF` Warm Beige                       | Image areas, alternate sections                               |
| `surface`                             | `#FFFFFF`                                  | Cards, inputs, header                                         |
| `canvas`                              | `#F8FAF8`                                  | Page background                                               |
| `line`, `line-strong`                 | `#E5E7EB`, `#D1D5DB`                       | Borders; the stronger one for inputs                          |
| `ink`, `ink-muted`                    | `#1F2937`, `#6B7280`                       | Primary and secondary text                                    |
| `success`, `warning`, `error`, `info` | `#16A34A`, `#D97706`, `#DC2626`, `#2563EB` | Meaning. Each also has `-soft` (background) and `-ink` (text) |

Gold and Fresh Green are too light to read as text on white, which is why `accent-ink`
exists and why `fresh` is kept for decoration.

### Type scale

One class per kind of text: `type-page-title`, `type-section-title`, `type-card-title`,
`type-body`, `type-small`, `type-label`, `type-button`, `type-nav`, `type-eyebrow`. They set
size, weight and line height; add a colour class next to them.

### Components

Import from `@/components/ui`, `@/components/layout/...` and `@/components/marketplace`.

| Group       | Components                                                                                                                                                                                                                            |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Buttons     | `PrimaryButton`, `SecondaryButton`, `OutlineButton`, `DangerButton`, `IconButton`. All are built on `Button`: sizes `sm`/`md`/`lg`, `loading`, `leftIcon`/`rightIcon`, `fullWidth`. `buttonStyles()` makes a link look like a button. |
| Forms       | `Input`, `PasswordInput`, `SearchInput`, `Select`, `Textarea`, `Checkbox`, `RadioButton` + `RadioGroup`, `FormLabel`, `FormError`                                                                                                     |
| Display     | `Card`, `Badge`, `StatusBadge`, `Avatar`, `Divider`, `Tooltip`                                                                                                                                                                        |
| Feedback    | `Alert`, `Spinner`, `LoadingState`, `EmptyState`, `ErrorState`, `SkeletonLoader`                                                                                                                                                      |
| Layout      | `Container`, `PageHeader`, `SectionHeader`                                                                                                                                                                                            |
| Marketplace | `CategoryCard`, `ProductCard`, `ProductCardSkeleton`, `TrustFeatureCard`                                                                                                                                                              |

Form controls bring their own label, hint and error message and work with React Hook Form:

```tsx
<Input label="Email" type="email" {...register('email')} error={errors.email?.message} />
```

`StatusBadge` takes a status code as the backend sends it (`READY_FOR_DISPATCH`) and looks
its colour up in `src/constants/statuses.ts`.

### Conventions

- Corners are modest (`rounded-control` for buttons, inputs and badges; `rounded-card` for
  cards and alerts). Shadows are subtle; borders do most of the work.
- Controls are 44px tall by default, a comfortable touch target.
- Icons come from Lucide. Animation is limited to spinners and skeletons.
- In a CSS grid, always give the phone layout an explicit `grid-cols-1`: without it a long
  unbreakable text can push a card wider than the screen.

## Adding a page

1. Create `src/pages/SomethingPage.tsx` with a default export.
2. Add its path to `src/constants/routes.ts`.
3. Add it to `src/routes/lazyPages.ts` and to the route list in `src/routes/router.tsx`
   (above the `*` route).
