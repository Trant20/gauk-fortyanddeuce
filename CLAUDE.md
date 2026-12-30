## Forty&Deuce shop

The public Forty&Deuce shop (shop.fortyanddeuce.com). It shows what GMC publishes and sells through GMC's checkout. It has no database and no secrets of its own.

- Products, prices and pictures come from GMC: `GET {GMC_URL}/api/public/shop/catalogue?shop={SHOP_SLUG}` (list) and `&product=<slug>` (one page, `&preview=<token>` for a draft). Types are in `src/lib/catalogue.ts`.
- The blog (`/blog`) comes from `GET {GMC_URL}/api/public/shop/articles?shop={SHOP_SLUG}` (list) and `&article=<slug>` (one article, `&preview=<token>` for a draft). Types are in `src/lib/blog.ts`.
- The Shipping and returns page (`/shipping-returns`) gets its words from `GET {GMC_URL}/api/public/shop/returns?shop={SHOP_SLUG}`. Types are in `src/lib/returns.ts`.
- The Artists page (`/artists`) gets all its words, the number of places and which are taken from `GET {GMC_URL}/api/public/shop/artists?shop={SHOP_SLUG}`. Its form posts pictures to `/artists/photo` and the application to `/artists`. Types are in `src/lib/artists.ts`.
- Customers see their orders and report a problem in their account at gaukauth.com (repo `gauk-auth`, `/account/orders`). Links to it come from `ordersHref` in `src/lib/config.ts`.
- Only the ~900px art preview and the mockups are ever served. Never ask GMC for, or serve, a print file.
- Settings are in `wrangler.jsonc` (GMC_URL, SHOP_SLUG, INDEXABLE). Keys added in Cloudflare as Secrets are never put in this repo.
- INDEXABLE is "false" until the shop address goes live, which adds noindex everywhere.
- Colours, fonts and sizes come from the CSS variables in `src/styles/global.css`. Do not hardcode them in components.

## Development

Builds run on Cloudflare. `astro dev` and `astro build` need Node 22.12 or newer.

Full documentation: https://docs.astro.build
