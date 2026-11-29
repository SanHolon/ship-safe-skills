# Secret scan over HEAD and git history

Prints only counts per pattern, never the matches, so the output is safe to paste into a report.
Inspect hits locally and rotate every real secret that ever reached the history. Rewriting history does
not un-leak a key that was pushed.

```bash
# Tracked files that look like secrets
git ls-files | /usr/bin/grep -iE '\.env|secret|\.pem|\.p8|\.p12|\.jks|keystore|service.?account'

# Confirm local env files are ignored
git check-ignore -v .env.local

# Full history including deleted files
git log --all -p --no-color > /tmp/history.patch
for pat in \
  'sk_live_[A-Za-z0-9]{10,}' 'rk_live_[A-Za-z0-9]{10,}' 'sk_test_[A-Za-z0-9]{10,}' 'whsec_[A-Za-z0-9]{16,}' \
  'sk-ant-api[0-9A-Za-z_-]{16,}' 'sk-proj-[A-Za-z0-9_-]{16,}' \
  'InNlcnZpY2Vfcm9sZS' 'sb_secret_[A-Za-z0-9_-]{16,}' \
  're_[A-Za-z0-9]{8}_[A-Za-z0-9]{16,}' 'BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY' \
  'AIza[0-9A-Za-z_-]{35}' 'ghp_[A-Za-z0-9]{36}' 'xox[baprs]-[A-Za-z0-9-]{10,}' \
  'CRON_SECRET=[^ ]{8,}'; do
  echo "$(/usr/bin/grep -cE "^\+.*$pat" /tmp/history.patch)  $pat"
done
rm /tmp/history.patch
```

Notes:
- `InNlcnZpY2Vfcm9sZS` is the base64 of `"service_role` and finds Supabase service-role JWTs.
- Firebase web API keys (`AIza…`) are public by design. Note them as expected hits, but check that
  the project's security rules do not rely on the key being secret.
- Placeholders in `.env.example` files are expected hits. Everything else is a finding.
- Use `/usr/bin/grep`. Some shells alias `grep` to `ugrep`, which fails silently on long alternations.
