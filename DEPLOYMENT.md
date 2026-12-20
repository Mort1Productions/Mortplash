# Cloudflare deployment

Mortplash 4.4.2 includes its prebuilt website in `site/`. No frontend build is required on Cloudflare.

Existing Worker: `mortplash`.

Connect this repository to the existing Cloudflare Worker. Leave the build command empty and use `npx wrangler deploy` as the deploy command. The root `wrangler.jsonc` deploys the prebuilt assets from `site/`.

Never commit Cloudflare API tokens or Supabase server credentials. Backend migrations are separate from website publishing. The 4.2.0 backend migration was already installed.

For future source changes, run `npm ci`, `npm run check`, and `npm run build` locally, copy `dist/client/` into `site/`, then commit source and prebuilt files together.

## 8.1.0 release
Current connected Cloudflare GitHub build uses `npm run build` and publishes `dist/client` from the main branch. Apply `backend/learn-810.sql` before publishing. Cached Learn 8 clients receive a refresh message; Classic and Quiz are unaffected. The migration expands permitted profile settings and preserves all progress/history. Do not drop reading settings or historical rows on rollback; a backend-compatible rollback must retain the expanded schema or explicitly adapt the previous Learn client.
