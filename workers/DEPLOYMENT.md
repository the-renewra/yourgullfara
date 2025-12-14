# Cloudflare Workers Deployment Guide

This guide covers deploying the Gulfara edge functions to **Cloudflare Workers**.

---

## Prerequisites

1. **Cloudflare Account**: Sign up at [cloudflare.com](https://cloudflare.com) and obtain your **Account ID**.
2. **Wrangler CLI**: Install globally:
   ```bash
   npm install -g wrangler
   ```
3. **Authenticate Wrangler**:
   ```bash
   wrangler login
   ```

---

## Setup Steps

### 1. Install Dependencies

```bash
cd workers
npm install
```

### 2. Configure `wrangler.toml`

Update the following in `wrangler.toml`:
- `account_id`: Your Cloudflare Account ID (find in Cloudflare dashboard → Workers → Overview)
- Optionally configure routes and zone_id for production deployment

### 3. Set Secrets

Set the required environment secrets using Wrangler:

```bash
wrangler secret put CLERK_JWKS_URL
# Enter: https://glowing-stud-76.clerk.accounts.dev/.well-known/jwks.json

wrangler secret put OPENAI_API_KEY
# Enter your OpenAI API key

wrangler secret put GCP_SERVICE_ACCOUNT_KEY
# Generate base64-encoded service account JSON:
# cat path/to/service-account.json | base64 -w 0
# Then paste the result

wrangler secret put FIRESTORE_PROJECT_ID
# Enter your GCP project ID (e.g., gulfara-prod)
```

### 4. Local Development

For local testing, create `.dev.vars` (not committed):

```env
CLERK_JWKS_URL=https://glowing-stud-76.clerk.accounts.dev/.well-known/jwks.json
OPENAI_API_KEY=sk-your-openai-key
GCP_SERVICE_ACCOUNT_KEY=base64-encoded-service-account-json
FIRESTORE_PROJECT_ID=your-gcp-project-id
```

Run locally:

```bash
npm run dev
# or
wrangler dev
```

Test endpoints:
```bash
# Review endpoint
curl -X POST http://localhost:8787/api/review \
  -H "Authorization: Bearer YOUR_TEST_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"userId":"test-user","cardId":"test-card","quality":4,"timeSpent":5000,"correct":true,"pointsEarned":10}'

# AI Proxy endpoint
curl -X POST http://localhost:8787/api/ai-proxy \
  -H "Authorization: Bearer YOUR_TEST_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"action":"adjustDifficulty","openAiPayload":{"model":"gpt-4","messages":[{"role":"user","content":"test"}]}}'

# Sync endpoint
curl http://localhost:8787/api/sync
```

---

## Deployment

### Development Deployment

```bash
npm run deploy
# or
wrangler publish
```

This deploys to `*.workers.dev` (your-worker-name.your-subdomain.workers.dev).

### Production Deployment

1. **Set up custom domain** in Cloudflare dashboard (Workers → Routes → Add Route)
2. Update `wrangler.toml` with production route and zone_id:
   ```toml
   [env.production]
   route = "https://api.gulfara.com/*"
   zone_id = "YOUR_ZONE_ID"
   ```
3. Deploy to production:
   ```bash
   wrangler publish --env production
   ```

---

## Post-Deployment Checklist

- [ ] Verify all secrets are set: `wrangler secret list`
- [ ] Test each endpoint in staging/dev environment
- [ ] Run integration tests against deployed Worker URLs
- [ ] Update frontend API URLs to point to Workers endpoints
- [ ] Monitor logs: `npm run tail` or `wrangler tail`
- [ ] Set up error tracking (Sentry, Cloudflare analytics, etc.)

---

## Troubleshooting

**Issue**: `Error: No account_id found`  
**Fix**: Update `account_id` in `wrangler.toml` with your Cloudflare Account ID.

**Issue**: `401 Unauthorized` on requests  
**Fix**: Verify `CLERK_JWKS_URL` secret is set and accessible. Check token format.

**Issue**: `Firestore REST API error`  
**Fix**: Ensure `GCP_SERVICE_ACCOUNT_KEY` is base64-encoded correctly and service account has Firestore permissions.

**Issue**: Worker exceeds CPU time limit  
**Fix**: Optimize Firestore calls; consider caching JWKS keys in KV namespace.

---

## Migration from Firebase Functions

Key differences:
- **No firebase-admin**: Uses Firestore REST API with OAuth2 tokens
- **Web Crypto API**: Replaces Node.js crypto/jose for JWKS verification
- **No Node.js runtime**: Uses Service Worker API; no fs, Buffer, etc.
- **Secrets management**: Use `wrangler secret` instead of environment variables

---

## Next Steps

- [ ] Add KV namespace for JWKS caching (reduces latency)
- [ ] Implement rate limiting using Durable Objects
- [ ] Add comprehensive error logging (Sentry integration)
- [ ] Set up CI/CD pipeline for automated deployments
- [ ] Migrate remaining endpoints (if any)

---

## Useful Commands

```bash
# Local development
wrangler dev

# Deploy
wrangler publish

# View logs
wrangler tail

# List secrets
wrangler secret list

# Delete a secret
wrangler secret delete SECRET_NAME

# Check configuration
wrangler whoami
```

---

For questions or issues, consult the [Cloudflare Workers documentation](https://developers.cloudflare.com/workers/).
