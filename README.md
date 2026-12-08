# avia!

<p align="center">
  <img src="readme-assets/avia-logo.png" alt="avia logo" width="240" />
</p>

Welcome to **avia!**, a workspace for cultural producers: template-driven document generation, plus modules for project budgets, box office history and merch sales.

---

## Live Demo

Try it at: [https://avia-navy.vercel.app/](https://avia-navy.vercel.app/)

---

## Features

- **Template Management**: Upload `.docx` templates, organize them with colored tags, search and paginate.
- **Document Generation**: Fill templates and download the result, either from saved values or from the values currently on screen.
- **Cadastros**: Saved sets of field values, encrypted at rest, grouped in reorderable levels and reusable across documents.
- **Modelos Prontos**: Public library of ready-made edital templates, managed by admins (single upload, batch publishing, categories).
- **Admin AI Preparation**: Convert edital originals with blank lines (`_____`) into wildcard-ready templates, with Gemini, Groq, or a local mock provider.
- **Projetos**: Budget and payment tracking for cultural projects, with encrypted data and budget revisions (remanejamento).
- **Borderô**: Audience and box office for every performance, printable borderô and per-show analysis.
- **Lojinha (Merch)**: Sell screen, sales log, products, sizes and stock.
- **Home and Favorites**: Home page with one card per area the person can access, and pinned templates/projects.
- **Role-based access**: Permissions bundled into roles, granted per e-mail in `/admin/usuarios`.
- **Sentry Observability**: Frontend/backend errors, traces, logs and session replay, with sensitive routes scrubbed.

---

## Tech Stack

- **Framework**: [Next.js](https://nextjs.org/)
- **Styling**: [Tailwind CSS 4](https://tailwindcss.com/) + [shadcn/ui](https://ui.shadcn.com/)
- **Auth**: [Clerk](https://clerk.com/)
- **Database**: [Neon Postgres](https://neon.tech/)
- **ORM**: [Drizzle ORM](https://orm.drizzle.team/)
- **Object Storage**: [Cloudflare R2](https://developers.cloudflare.com/r2/)
- **Document Processing**: [mammoth](https://github.com/mwilliamson/mammoth.js), [docxtemplater](https://docxtemplater.com/), [pizzip](https://github.com/open-xml-templating/pizzip)
- **Spreadsheets**: [read-excel-file](https://gitlab.com/catamphetamine/read-excel-file) (budget `.xlsx` import)
- **Forms and Validation**: [React Hook Form](https://react-hook-form.com/) + [Zod](https://zod.dev/)
- **Drag and Drop**: [dnd-kit](https://dndkit.com/)
- **AI Integrations**: [Google Gemini](https://ai.google.dev/), [Groq](https://groq.com/)
- **Monitoring**: [Sentry for Next.js](https://docs.sentry.io/platforms/javascript/guides/nextjs/)

---

## Architecture and Integrations

![Architecture and integrations](readme-assets/architecture.png)

### Request/Data Flow

1. The browser calls Next.js routes/actions.
2. The Next.js proxy layer (`proxy.ts`) checks route access with Clerk.
3. Next.js uses Drizzle to read/write metadata in Neon Postgres. The Neon HTTP driver goes through `db/retrying-fetch.ts`, which retries transient network failures (and, for failures after the request was sent, only read-only queries).
4. `.docx` template files are stored and fetched from Cloudflare R2.
5. The DOCX pipeline merges placeholders and returns the generated file.

> This project uses Next.js proxy-based protection in `proxy.ts` with Clerk (`auth.protect()`) for private routes. Layouts are not a security boundary: every server action, service read and API route checks the user and the permission again.

---

## AI Integrations

The admin prepared-template flow uses a provider abstraction (`lib/ai/template-suggester.ts`) to suggest canonical `fieldKey` names for placeholders.

Supported providers:
- **`gemini`**: Uses `GEMINI_API_KEY` + `GEMINI_MODEL`.
- **`groq`**: Uses `GROQ_API_KEY` + `GROQ_MODEL`.
- **`mock`**: Local deterministic fallback for development/testing.

How AI output is handled:
- Responses are constrained to JSON and normalized before use.
- Suggested keys are resolved against the app's canonical wildcard catalog.
- Missing/uncertain slots are auto-filled as `CAMPO_<n>` to keep templates complete.

---

## Sentry Monitoring

Sentry is integrated across the full Next.js runtime:
- **Client**: initialized in `instrumentation-client.ts` with tracing, logs, and replay.
- **Server + Edge**: initialized in `instrumentation.ts`, `sentry.server.config.ts`, and `sentry.edge.config.ts`.
- **Build plugin**: enabled via `withSentryConfig` in `next.config.ts` (source-map upload + tunnel route).

---

## Cloudflare R2 Storage

Uploaded `.docx` templates are stored in **Cloudflare R2**. The database stores only a reference (`storageUrl` in `r2:<key>` format), while the binary file remains in the bucket.

Storage lifecycle:
- **Upload**: file is validated/processed and sent to R2.
- **Persist**: app saves only the object pointer in Postgres.
- **Generate/Download**: template is fetched from R2 to build the final document.
- **Delete**: template removal also deletes the related object from R2.

---

## Cadastros

A *cadastro* is a named set of field values (name, CPF, address, bank data…) used to fill templates. Values are stored encrypted (`enc:v1:`, AES-256-GCM, `lib/field-encryption.ts`) and decrypted on the server only for the owner.

- **Levels**: cadastros can be grouped under a parent level; the order of the levels is set by drag and drop and saved per user (`cadastro_group_order`).
- **Reuse**: any value can be copied from the Cadastros page, and from a project's header, to paste elsewhere.
- **Live download**: `POST /api/download` generates a document from the values on screen without saving them first; `GET` uses the saved values.

---

## Projetos (Monitor de Pagamentos)

Tracks the financial execution of cultural projects: the budget spreadsheet becomes *rubricas* (planned / paid / balance), each payment has a type whose document checklist is marked as done, and a timeline lists every payment.

- **Access**: people with the `projects:use` permission (roles `project_manager` or `admin`). Each project belongs to the person who created it, and nobody sees anyone else's, admins included. Checks run on the server in the layout, in every server action and in the download route (`lib/project-guard.ts`).
- **Encryption**: rubrica names/identifiers/values and payment amount/payee/comment are stored as `enc:v1:` values (`lib/field-encryption.ts`, same key and scheme as Cadastros) and decrypted on the server only for the owner. Amounts are integer cents.
- **Budget files**: `.xlsx` up to 2 MB, validated before parsing (zip size/entries, no macros, row/column limits; formulas are never evaluated). Stored in R2 under `budgets/<owner>/<project>/<uuid>.enc`, encrypted with a subkey derived (HKDF) from `FIELD_VALUE_ENCRYPTION_KEY`. No presigned URLs: downloads go through an authenticated route.
- **Remanejamento**: upload a new version of the spreadsheet; the app shows what changes before applying. Rubricas that leave the budget but have payments stay as "fora do orçamento". Every applied version keeps a snapshot (`budget_version_lines`) for future change history.
- **Telemetry**: Sentry drops request bodies, cookies and query strings for `/projetos` routes (`lib/sentry-scrub.ts`); actions report only the action name and error class.
- **Key rotation (future)**: the `enc:v1:` prefix and the `AVIA-ENC1` file header are versioned, so a new key can be introduced as `v2` and old values re-encrypted in a script without downtime.

---

## Borderô

Replaces the old box office spreadsheet: one row per performance, with totals computed on the fly (nothing is typed twice). Access requires `bordero:manage` (admin only for now).

- **Apresentações**: list, filter by show, create and edit performances; each one has a printable borderô.
- **Importar**: paste rows copied from the spreadsheet. The browser shows a preview, and the server parses the text again with limits; rows already registered (show + date + time + venue) are skipped.
- **Análise**: per show and event (first performance, count, audience, revenue, averages), plus rankings by city and venue.
- **Formulas** (`lib/bordero.ts`): audience = free + PQP + full + half + guests; box office = PQP amount + full × price + half × price; result = box office − venue share − expenses + fee.
- Show names are trimmed and compared case-insensitively; a show with performances cannot be deleted. The full design is in `docs/plans/2026-12-03-bordero.md`.

---

## Lojinha (Merch)

Sales and stock of the band's t-shirts.

- **Vender** (`merch:sell`): pick product and size, register the sale (with a size filter); today's sales use the `America/Sao_Paulo` day.
- **Vendas** (`merch:sell`): sales log, where sales can be fixed or deleted.
- **Produtos** (`merch:manage_inventory`): products, colors, sizes and stock.
- `scripts/seed-merch.ts` imports the initial stock (one-off; does nothing if products exist).

---

## Home and Favorites

The home page shows one card per area the person can access, and their favorites. Templates and projects can be pinned with the star button. To make something else favoritable: add its kind to `lib/favorites.ts`, a resolver in `services/favorite-services.ts`, and render `<FavoriteButton kind="..." targetId={...} />` on its page.

---

## Getting Started

### 1) Clone the repository

```bash
git clone https://github.com/fernandorybka/avia.git
cd avia
```

### 2) Install dependencies

```bash
npm install
```

### 3) Configure environment variables

```bash
cp .env.example .env.local
```

Create accounts and get keys from:
- [Clerk Dashboard](https://dashboard.clerk.com/) for authentication (`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`)
- [Neon Console](https://console.neon.tech/) for Postgres (`DATABASE_URL`)
- [Cloudflare R2](https://developers.cloudflare.com/r2/) for file storage

Required encryption key (cadastro values, project data and budget files). Keep it safe: data encrypted with it cannot be read without it.

```bash
# generate with: openssl rand -base64 32
FIELD_VALUE_ENCRYPTION_KEY=your-32-byte-base64-key
```

Break-glass admins (comma-separated, verified Clerk e-mails):

```bash
ADMIN_EMAILS=you@example.com
```

Required R2 variables in `.env.local`:

```bash
R2_BUCKET_NAME=avia-modelos
R2_ENDPOINT=https://YOUR_ACCOUNT_ID.r2.cloudflarestorage.com
R2_ACCESS_KEY_ID=your-r2-access-key-id
R2_SECRET_ACCESS_KEY=your-r2-secret-access-key
```

Optional AI variables (admin flow for prepared templates):

```bash
AI_TEMPLATE_PROVIDER=groq
GROQ_API_KEY=your-groq-api-key
GROQ_MODEL=llama-3.3-70b-versatile

# optional alternative provider
GEMINI_API_KEY=your-gemini-api-key
GEMINI_MODEL=gemini-2.0-flash
```

Optional Sentry variable (recommended in CI for source maps upload):

```bash
SENTRY_AUTH_TOKEN=your-sentry-auth-token
```

### Access control (RBAC)

The code checks **permissions**, never role names. Permissions and the roles that bundle them live in `lib/permissions.ts`; server-side checks (`can`, `requirePermission`) in `lib/authz.ts`.

| Permission | Gives access to |
|---|---|
| `prepared_templates:manage` | `/admin/modelos-prontos` (upload, AI, batch, categories) |
| `users:manage` | `/admin/usuarios` (grant and revoke roles) |
| `merch:sell` | Lojinha: sell screen and sales log |
| `merch:manage_inventory` | Lojinha: products, sizes and stock |
| `projects:use` | Projetos (each person sees only their own projects) |
| `bordero:manage` | Borderô |

| Role | Permissions |
|---|---|
| `admin` | all |
| `merch_seller` | `merch:sell` |
| `merch_manager` | `merch:sell`, `merch:manage_inventory` |
| `project_manager` | `projects:use` |

Templates and Cadastros need only a signed-in account.

Roles are granted per e-mail in `/admin/usuarios` (table `user_roles`); only **verified** Clerk e-mails match.

The e-mail comes from the session token, so checks need no call to the Clerk API. This needs a custom claim in the Clerk dashboard (**Sessions → Customize session token**): `{ "email": "{{user.primary_email_address}}" }`. Only the **primary** e-mail counts then. Without the claim the code falls back to `currentUser()`, which costs about 1 s per check, cached for 60 s. `ADMIN_EMAILS` (env) still grants `admin` as a break-glass list. To add a feature: add a permission, put it in the roles that should have it, and call `can("x:y")` in the page and `requirePermission("x:y")` in its actions.

### 4) Push database schema

```bash
npx drizzle-kit push
```

### 5) Start development server

```bash
npm run dev
```

Open `http://localhost:3000`.

### 6) Run the tests

```bash
npm test
```

Runs the unit tests in `lib/*.test.ts` with Node's test runner (via `tsx`).

---

## Database Management

Use Drizzle Studio to inspect/edit data:

```bash
npx drizzle-kit studio
```

Run `npx drizzle-kit push` before deploying any change to `db/schema.ts`: some pages query new tables right away (for example, the admin home counts Borderô performances).

One-off scripts (run with `npx tsx <script>`, after `drizzle-kit push`):
- `scripts/migrate-roles.ts`: copies the old access lists (`merch_members`, `PROJECT_MANAGER_EMAILS`, `ADMIN_EMAILS`) into `user_roles`. Safe to run twice.
- `scripts/seed-merch.ts`: initial Lojinha stock.

---

## Built With OpenCode + Antigravity

This project was fully developed using **OpenCode** and **Antigravity** as core parts of the engineering workflow, speeding up implementation, refinement, and iteration.

---

## Contributing

Contributions, ideas, and feedback are welcome. Open an issue or submit a pull request.

Built with ❤️ by [Fernando Rybka](https://github.com/fernandorybka).
