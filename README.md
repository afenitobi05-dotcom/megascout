# MegaScout

MegaScout is a multi-account email outreach, campaign management, and reply-tracking workspace. It connects up to 20 sending inboxes and keeps recipient lists, campaigns, delivery status, and every reply in one dashboard.

Built with Next.js 15 (App Router), TypeScript, Tailwind CSS, SQLite (better-sqlite3), Nodemailer, ImapFlow, Gmail API, and Microsoft Graph.

## Quick start

```bash
npm install
cp .env.example .env.local
# Set APP_SECRET, ENCRYPTION_KEY, and APP_URL in .env.local
npm run dev
```

Open `http://localhost:3000`, then choose **Explore the demo workspace** on the sign-in page. The demo loads sample accounts, lists, campaigns, replies, and notifications, and lets you run the full send → reply → answer workflow without provider credentials.

Demo sign-in: `demo@megascout.app` / `demo1234`.

Generate secrets:

```bash
openssl rand -base64 32   # APP_SECRET
openssl rand -base64 32   # ENCRYPTION_KEY (must decode to 32 bytes)
```

## What works

- **Accounts:** register, sign in, sign out, forgot/reset password, private per-user workspaces, profile, signature, notification preferences, password change.
- **Email Accounts:** up to 20 accounts; Gmail and Outlook OAuth; custom SMTP/IMAP with app passwords; demo inboxes; connection status and health; daily/hourly limits; disconnect and reconnect.
- **Recipient Manager:** paste or upload CSV; normalize, validate, and remove duplicates; show removed entries with reasons; remove individual recipients; save, update, and delete lists.
- **Compose Email:** rich text editor, links, variables (`{{first_name}}`, `{{last_name}}`, `{{company}}`, `{{email}}`), attachments, email preview, test email, draft save.
- **Campaigns:** review and consent confirmation, single sender or smart rotation, live progress, pause/resume/cancel, per-recipient delivery table, campaign history.
- **Replies & Conversations:** unmatched replies are ignored; matched replies show the sender address, receiving account, original campaign, timestamp, and full thread. Unread/read/replied/needs-attention views, reply from MegaScout, auto-flag for unsubscribe requests.
- **Notifications:** replies, bounces, disconnected accounts, finished campaigns, sending errors, with per-type preferences.
- **Compliance:** consent confirmation before sending, unsubscribe link and signed one-year token in every campaign, suppression list enforced at queue time, account limits, campaign auto-pause when limits are reached.
- **Background worker:** in-process worker sends queued campaigns, processes demo bounces/replies, and syncs real inboxes about once a minute. `POST /api/cron/tick` with `x-cron-secret` supports an external scheduler.

## Email provider setup

### Gmail (OAuth)

1. Create a Google Cloud project and enable the **Gmail API**.
2. Configure the OAuth consent screen and add your test users.
3. Create an OAuth client of type **Web application**.
4. Add the authorized redirect URI: `{APP_URL}/api/accounts/callback/gmail`.
5. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.

Scopes requested: `openid`, `email`, `profile`, `gmail.send`, `gmail.readonly`. Gmail accounts default to 400 sends/day and 45/hour in MegaScout.

### Outlook (Microsoft Graph)

1. Register an app in Microsoft Entra ID.
2. Add a **Web** redirect URI: `{APP_URL}/api/accounts/callback/outlook`.
3. Create a client secret.
4. Add delegated Microsoft Graph permissions: `User.Read`, `Mail.Send`, `Mail.Read` (and `offline_access`).
5. Set `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET`, and optionally `MICROSOFT_TENANT_ID` (default `common`).

Outlook accounts default to 300 sends/day and 40/hour.

### SMTP / IMAP

Use the **SMTP / IMAP** tab when connecting an account. Enter an app password rather than your main password. Credentials are encrypted at rest with AES-256-GCM and never returned by the API. The worker reads the IMAP INBOX to find replies. Default caps: 250/day and 35/hour.

### Password reset email

Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, and `SMTP_FROM` to send reset emails. Without SMTP, the reset link is shown on screen only in development. In production it is not exposed unless `EXPOSE_RESET_LINK=true`.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `APP_URL` | Public app origin used for OAuth callbacks, unsubscribe links, and reset links. |
| `APP_SECRET` | Signs OAuth state and unsubscribe tokens, and derives the fallback encryption key when `ENCRYPTION_KEY` is not set. |
| `ENCRYPTION_KEY` | 32-byte base64 key for AES-256-GCM credential encryption. |
| `DATABASE_PATH` | SQLite file path. Default `./data/megascout.db`. |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Gmail OAuth. |
| `MICROSOFT_CLIENT_ID` / `MICROSOFT_CLIENT_SECRET` / `MICROSOFT_TENANT_ID` | Outlook OAuth. |
| `SMTP_*` | Password reset email delivery. |
| `CRON_SECRET` | Shared secret for `POST /api/cron/tick` (`x-cron-secret` header). |
| `ENABLE_WORKER` | Set `false` to disable the in-process worker. |

## Security notes

- Passwords use bcrypt hashes. Sessions use random 256-bit tokens stored as SHA-256 hashes in HttpOnly, SameSite=Lax cookies (Secure in production).
- OAuth tokens and SMTP app passwords are encrypted with AES-256-GCM. Demo accounts never contact an external mail server.
- Every API route scopes account, list, campaign, conversation, and notification access to the signed-in user.
- Inbound HTML is sanitized before storage and display. Email previews render inside a sandboxed iframe.
- Unsubscribe tokens are HMAC-signed, expire after one year, and are checked again when each campaign is queued.
- In production, set strong secrets, serve over HTTPS, configure SMTP for password resets, and do not enable `EXPOSE_RESET_LINK` on a public server.

## Scaling notes

The default setup is a single Node process with SQLite and an in-process worker. It is appropriate for a single instance or a small private deployment. For horizontal scaling:

- Move the database to a shared server database and replace `lib/db.ts` queries.
- Disable the in-process worker with `ENABLE_WORKER=false` and run one worker instance (or call `/api/cron/tick` from a scheduler).
- Use a durable job queue for sending and inbox sync, and a transactional email provider for password reset mail.
- Add rate limiting at the edge for authentication endpoints.

## Project map

- `app/api/*` — route handlers for auth, accounts, lists, campaigns, conversations, notifications, settings, unsubscribe, and cron ticks.
- `app/(app)/*` — authenticated pages: dashboard, accounts, recipients, compose, campaigns, campaign detail, replies, notifications, settings.
- `app/(auth pages)` — login, register, forgot-password, reset-password, public unsubscribe page.
- `lib/worker.ts` — campaign sender, demo reply/bounce simulator, inbox sync loop.
- `lib/mailer.ts` — Gmail API, Microsoft Graph, and SMTP sending.
- `lib/inbox-sync.ts` / `lib/inbox.ts` — inbox fetching, sanitization, reply matching, threading.
- `lib/demo-seed.ts` — sample workspace data.

## Checks

```bash
npm run typecheck
npm run build
```
