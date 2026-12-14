/// <reference types="astro/client" />

declare module 'cloudflare:workers' {
  export const env: {
    GMC_URL: string
    SHOP_SLUG: string
    INDEXABLE?: string
    STRIPE_PUBLISHABLE_KEY?: string
    POSTHOG_KEY?: string
  }
}
