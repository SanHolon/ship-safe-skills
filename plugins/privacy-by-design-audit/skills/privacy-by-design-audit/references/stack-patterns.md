# Stack patterns

Concrete weak spots and fixes for common stacks. Each entry: what to look for, why it matters, the fix.

## Supabase (Postgres + RLS)

- **Table without RLS or with `using (true)`.** Any client can read everything through PostgREST.
  Fix: `alter table t enable row level security;` and owner policies with `auth.uid() = user_id`.
- **Profile table readable by every signed-in user.** Leaks email, birth date and metadata.
  Fix: owner-only policy, public display fields through a view or a SECURITY DEFINER RPC returning only those columns.
- **SECURITY DEFINER function without `search_path` and with EXECUTE for PUBLIC.**
  Fix: `set search_path = ''`, fully qualified names, `revoke all on function f from public`, grant only what is needed.
- **Admin client (service role) used in request handlers for convenience.** Bypasses RLS, so one missing check leaks data.
  Fix: use the user's JWT client by default. Mark and justify every service-role use.
- **Storage bucket public by default.** Fix: private bucket, signed URLs with short expiry, policies per folder (`auth.uid()::text = (storage.foldername(name))[1]`).

## Firebase (Firestore, Auth)

- **Rules like `allow read, write: if request.auth != null`.** Every signed-in user can read every document.
  Fix: `allow read, write: if request.auth.uid == resource.data.userId` and validate `request.resource.data` on writes.
- **Entitlements in a client-writable document.** Users can grant themselves premium.
  Fix: custom claims set only by a server function after a verified payment webhook, read in rules via `request.auth.token`.
- **Web API key treated as a secret.** It is public by design. Security must come from rules and App Check, not from hiding the key.

## Payments (Stripe, app stores)

- **Webhook handler that parses JSON before verifying.** The signature is computed over the raw body.
  Fix: read the raw body, `stripe.webhooks.constructEvent(raw, sig, secret)`, then parse.
- **Credits granted twice on webhook retries.** Fix: unique constraint on the event or transaction id, insert first, grant in the same transaction.
- **Price or amount from the client.** Fix: price ids only, amounts from the server catalog or the provider.
- **Storing card data.** Never. Use the provider's hosted fields or checkout.

## Email and marketing (for example Brevo, Resend, Mailchimp)

- **Newsletter signup without double opt-in** in jurisdictions that expect it (common practice in Germany to prove consent).
  Fix: confirmation mail, store consent text version and timestamp.
- **Transactional and marketing lists mixed.** Fix: separate lists, marketing only with consent, unsubscribe in every marketing mail.
- **Full user objects sent to the mail provider.** Fix: send only email and the fields the template needs.

## Analytics and error tracking

- **Analytics loaded before consent.** Fix: load scripts only after opt-in, or use a cookieless setup that does not need
  consent under the applicable ePrivacy rules, and document why.
- **Personal data in URLs** (emails, tokens, invite codes in query strings) ends up in analytics and logs.
  Fix: keep secrets in the fragment or the body, strip query strings before page-view events.
- **Error tracking capturing request bodies, cookies or user emails.** Fix: scrub in `beforeSend`, disable default PII
  (`sendDefaultPii: false` in Sentry), set short retention.
- **Internal accounts in metrics.** Not a privacy issue, but exclude them and honour Art. 21 objections in the same filter.

## AI features (LLM APIs)

- **No disclosure that a response or suggestion is AI-generated.** Fix: visible label at the point of use (Art. 50 where applicable).
- **Badge without real editability.** Fix: the user can edit, accept or discard, and the stored version records who changed it.
- **Whole records sent as prompt context.** Fix: send only the fields the task needs, pseudonymise ids, never special-category data without its own basis.
- **Provider may train on inputs.** Fix: use the API terms or settings that exclude training, document the processor agreement and transfer basis.
- **Prompts and responses logged with personal data.** Fix: log metadata (tokens, latency, cost), not content, or redact.

## Logging

- **`console.log(user)` or full request logging in production.** Fix: structured logs with an allowlist of fields, no tokens, no emails.
- **Indefinite log retention.** Fix: set retention on the logging platform (for example 7 to 30 days).

## Native apps (Capacitor, React Native)

- **Tokens in plain local storage.** Fix: Keychain or Keystore, or an encrypted preferences plugin.
- **`allowBackup="true"` on Android** copies app data into cloud backups. Fix: `false`, or exclude sensitive files.
- **Permission prompts without a clear purpose string.** Fix: request only when the feature is used, explain why.
