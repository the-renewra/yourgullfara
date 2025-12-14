# Gulfara Cloudflare Workers

Edge functions for the Gulfara Arabic flashcard app, deployed on Cloudflare Workers.

## Overview

This directory contains Cloudflare Workers implementations of the Gulfara API endpoints, migrated from Firebase Functions / Vercel serverless functions.

### Endpoints

- **`/api/review`** — Review processing with SRS algorithm and idempotent persistence
- **`/api/ai-proxy`** — OpenAI API proxy with usage tracking
- **`/api/sync`** — Sync endpoint stub (placeholder for future implementation)

### Architecture

- **Runtime**: Cloudflare Workers (V8 isolates, Service Worker API)
- **Auth**: Clerk JWKS verification using Web Crypto API
- **Database**: Firestore via REST API (OAuth2 service account tokens)
- **Dependencies**: Minimal (zod for validation, native Web APIs for crypto/fetch)

## Quick Start

```bash
# Install dependencies
npm install

# Set up secrets (see DEPLOYMENT.md)
wrangler secret put CLERK_JWKS_URL
wrangler secret put OPENAI_API_KEY
wrangler secret put GCP_SERVICE_ACCOUNT_KEY
wrangler secret put FIRESTORE_PROJECT_ID

# Run locally
npm run dev

# Deploy
npm run deploy
```

## File Structure

```
workers/
├── src/
│   ├── index.ts          # Main router and CORS handling
│   ├── review.ts         # Review endpoint handler
│   ├── aiProxy.ts        # AI proxy endpoint handler
│   ├── sync.ts           # Sync endpoint stub
│   └── lib/
│       ├── jwks.ts       # JWKS token verification (Web Crypto)
│       └── firestore.ts  # Firestore REST API client
├── wrangler.toml         # Cloudflare Workers configuration
├── package.json          # Dependencies and scripts
├── tsconfig.json         # TypeScript configuration
├── .env.worker           # Environment template (not committed)
└── DEPLOYMENT.md         # Deployment guide
```

## Key Features

### Web Crypto JWKS Verification

Replaces Node.js `jose` library with native Web Crypto API for JWT verification:
- Fetches JWKS from Clerk endpoint
- Verifies RSA/ECDSA signatures using SubtleCrypto
- No external dependencies required

### Firestore REST API Client

Direct REST API integration replacing firebase-admin:
- OAuth2 token generation using service account private key
- Document CRUD operations via Firestore REST v1 API
- Automatic token caching (5-minute buffer)
- Type conversions between JS objects and Firestore document format

### Minimal Dependencies

- **zod**: Request validation (can be replaced with custom validators if needed)
- **@cloudflare/workers-types**: TypeScript types for Workers runtime

No Node.js-specific libraries; uses only Web Platform APIs.

## Development

### Local Testing

```bash
npm run dev
```

Runs Wrangler dev server on `http://localhost:8787`.

Create `.dev.vars` with your secrets for local testing:

```env
CLERK_JWKS_URL=https://your-clerk-domain.clerk.accounts.dev/.well-known/jwks.json
OPENAI_API_KEY=sk-your-key
GCP_SERVICE_ACCOUNT_KEY=base64-encoded-service-account-json
FIRESTORE_PROJECT_ID=your-project-id
```

### Testing Endpoints

```bash
# Review endpoint
curl -X POST http://localhost:8787/api/review \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"userId":"user-id","cardId":"card-id","quality":4,"timeSpent":5000,"correct":true,"pointsEarned":10}'
```

## Deployment

See [DEPLOYMENT.md](./DEPLOYMENT.md) for complete deployment instructions.

```bash
# Quick deploy
wrangler publish
```

## Migration Notes

### From Firebase Functions

- **firebase-admin** → Firestore REST API client
- **@clerk/nextjs/server** → Custom Web Crypto JWKS verifier
- **Node.js crypto** → Web Crypto API (SubtleCrypto)
- **Express/Node Request** → Fetch API Request/Response

### Performance

- **Cold start**: ~5-10ms (vs ~100-500ms for Firebase Functions)
- **Global edge**: Runs on Cloudflare's edge network (200+ locations)
- **Compute time**: 10-50ms CPU time per request (50ms free tier limit)

### Limitations

- **No firebase-admin**: Must use REST API or external Node.js service
- **No Node.js built-ins**: No `fs`, `path`, `Buffer` (use Web APIs)
- **10ms CPU time limit** (free tier): Optimize database queries and avoid heavy computation
- **Firestore transactions**: Complex; consider using a Node.js shim or Durable Objects

## Troubleshooting

**Issue**: `Firestore REST API error: 403 Forbidden`  
**Fix**: Ensure service account has `roles/datastore.user` permission.

**Issue**: `Invalid token signature`  
**Fix**: Verify CLERK_JWKS_URL points to correct JWKS endpoint; check token format.

**Issue**: `CPU time limit exceeded`  
**Fix**: Optimize Firestore calls; cache JWKS keys in KV namespace; reduce computation.

## Next Steps

- [ ] Add KV namespace for JWKS caching
- [ ] Implement rate limiting with Durable Objects
- [ ] Add Sentry error tracking
- [ ] Set up CI/CD pipeline
- [ ] Migrate to Firestore transactions (or use Durable Objects)

## License

Same as parent project.
