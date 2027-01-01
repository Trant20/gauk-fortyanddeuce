/// <reference types="astro/client" />

declare module 'cloudflare:workers' {
  export const env: {
    GMC_URL: string
    SHOP_SLUG: string
    SITE_URL?: string
    INDEXABLE?: string
    STRIPE_PUBLISHABLE_KEY?: string
    POSTHOG_KEY?: string
    UPLOAD_TEST_ORIGIN?: string   // only set by hand on a test machine
  }
}

// Part of the Cloudflare runtime: a stream that says how long it is before it starts.
declare class FixedLengthStream extends TransformStream<Uint8Array, Uint8Array> { constructor(length: number) }
