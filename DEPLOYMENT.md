# Cloudflare deployment

Mortplash 4.2.0 includes its prebuilt website in `site/`. No frontend build is required on Cloudflare.

Existing Worker: `mortplash`.

Connect this repository to the existing Cloudflare Worker. Leave the build command empty and use `npx wrangler deploy` as the deploy command. The root `wrangler.jsonc` deploys the prebuilt assets from `site/`.

Never commit Cloudflare API tokens or Supabase server credentials. Backend migrations are separate from website publishing. The 4.2.0 backend migration was already installed.

For future source changes, run `npm ci`, `npm run check`, and `npm run build` locally, copy `dist/client/` into `site/`, then commit source and prebuilt files together.
