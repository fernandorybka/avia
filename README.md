# avia!

<p align="center">
  <img src="readme-assets/avia-logo.png" alt="avia logo" width="240" />
</p>

Welcome to **avia!**, a template-driven document generation platform.

---

## Live Demo

Try it at: [https://avia-navy.vercel.app/](https://avia-navy.vercel.app/)

---

## Features

- **Template Management**: Upload and manage `.docx` templates.
- **Dynamic Content**: Fill templates with real-time data.
- **Document Generation**: Generate ready-to-download documents from saved templates.
- **Admin AI Preparation**: Convert edital originals with blank lines (`_____`) into wildcard-ready templates.
- **Pluggable AI Providers**: Run slot suggestion with Gemini, Groq, or a local mock provider.
- **Sentry Observability**: Capture frontend/backend errors, traces, logs, and session replay.
- **Fast UX**: Built with a modern Next.js stack.

---

## Tech Stack

- **Framework**: [Next.js](https://nextjs.org/)
- **Styling**: [Tailwind CSS 4](https://tailwindcss.com/) + [shadcn/ui](https://ui.shadcn.com/)
- **Auth**: [Clerk](https://clerk.com/)
- **Database**: [Neon Postgres](https://neon.tech/)
- **ORM**: [Drizzle ORM](https://orm.drizzle.team/)
- **Object Storage**: [Cloudflare R2](https://developers.cloudflare.com/r2/)
- **Document Processing**: [mammoth](https://github.com/mwilliamson/mammoth.js), [docxtemplater](https://docxtemplater.com/), [pizzip](https://github.com/open-xml-templating/pizzip)
- **AI Integrations**: [Google Gemini](https://ai.google.dev/), [Groq](https://groq.com/)
- **Monitoring**: [Sentry for Next.js](https://docs.sentry.io/platforms/javascript/guides/nextjs/)

---

## Architecture and Integrations

![Architecture and integrations](readme-assets/architecture.png)

### Request/Data Flow

1. The browser calls Next.js routes/actions.
2. The Next.js proxy layer (`proxy.ts`) checks route access with Clerk.
3. Next.js uses Drizzle to read/write metadata in Neon Postgres.
4. `.docx` template files are stored and fetched from Cloudflare R2.
5. The DOCX pipeline merges placeholders and returns the generated file.

> This project uses Next.js proxy-based protection in `proxy.ts` with Clerk (`auth.protect()`) for private routes.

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

## Projetos (Monitor de Pagamentos)

Tracks the financial execution of cultural projects: the budget spreadsheet becomes *rubricas* (planned / paid / balance), each payment has a type whose document checklist is marked as done, and a timeline lists every payment.

- **Access**: people with the `projects:use` permission (roles `project_manager` or `admin`). Each project belongs to the person who created it, and nobody sees anyone else's, admins included. Checks run on the server in the layout, in every server action and in the download route (`lib/project-guard.ts`).
- **Encryption**: rubrica names/identifiers/values and payment amount/payee/comment are stored as `enc:v1:` values (`lib/field-encryption.ts`, same key and scheme as Cadastros) and decrypted on the server only for the owner. Amounts are integer cents.
- **Budget files**: `.xlsx` up to 2 MB, validated before parsing (zip size/entries, no macros, row/column limits; formulas are never evaluated). Stored in R2 under `budgets/<owner>/<project>/<uuid>.enc`, encrypted with a subkey derived (HKDF) from `FIELD_VALUE_ENCRYPTION_KEY`. No presigned URLs: downloads go through an authenticated route.
- **Remanejamento**: upload a new version of the spreadsheet; the app shows what changes before applying. Rubricas that leave the budget but have payments stay as "fora do orçamento". Every applied version keeps a snapshot (`budget_version_lines`) for future change history.
- **Telemetry**: Sentry drops request bodies, cookies and query strings for `/projetos` routes (`lib/sentry-scrub.ts`); actions report only the action name and error class.
- **Key rotation (future)**: the `enc:v1:` prefix and the `AVIA-ENC1` file header are versioned, so a new key can be introduced as `v2` and old values re-encrypted in a script without downtime.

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
- [Clerk Dashboard](https://dashboard.clerk.com/) for authentication
- [Neon Console](https://console.neon.tech/) for Postgres
- [Cloudflare R2](https://developers.cloudflare.com/r2/) for file storage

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

| Role | Permissions |
|---|---|
| `admin` | all |
| `merch_seller` | `merch:sell` |
| `merch_manager` | `merch:sell`, `merch:manage_inventory` |
| `project_manager` | `projects:use` |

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

---

## Database Management

Use Drizzle Studio to inspect/edit data:

```bash
npx drizzle-kit studio
```

---

## Built With OpenCode + Antigravity

This project was fully developed using **OpenCode** and **Antigravity** as core parts of the engineering workflow, speeding up implementation, refinement, and iteration.

---

## Contributing

Contributions, ideas, and feedback are welcome. Open an issue or submit a pull request.

Built with ❤️ by [Fernando Rybka](https://github.com/fernandorybka).
