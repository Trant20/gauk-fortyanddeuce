// @ts-check
import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';

// The shop is drawn fresh on each visit, so prices are always right for the shopper's market.
// It uses no sessions and does not resize pictures itself (GMC serves them ready to show), so neither Cloudflare resource is created.
export default defineConfig({
  output: 'server',
  session: false,
  adapter: cloudflare({ imageService: 'passthrough' }),
});
