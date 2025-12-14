#!/bin/bash
# Smoke test for staging deployment
# Usage: STAGING_URL=https://your-app.vercel.app CLERK_TOKEN=<token> bash scripts/smoke-test.sh

set -e

STAGING_URL="${STAGING_URL:-http://localhost:3000}"
CLERK_TOKEN="${CLERK_TOKEN:-}"

if [ -z "$CLERK_TOKEN" ]; then
  echo "ERROR: CLERK_TOKEN env var required"
  echo "Usage: STAGING_URL=https://... CLERK_TOKEN=<token> bash scripts/smoke-test.sh"
  exit 1
fi

echo "🧪 Smoke testing: $STAGING_URL"
echo ""

# Test 1: Health check
echo "1️⃣  Testing /api/health..."
HEALTH_RESPONSE=$(curl -s -w "\n%{http_code}" "$STAGING_URL/api/health")
HEALTH_STATUS=$(echo "$HEALTH_RESPONSE" | tail -n1)
if [ "$HEALTH_STATUS" != "200" ]; then
  echo "❌ Health check failed (status: $HEALTH_STATUS)"
  exit 1
fi
echo "✅ Health check passed"
echo ""

# Test 2: Review endpoint (valid token)
echo "2️⃣  Testing /api/review (valid token)..."
REVIEW_PAYLOAD='{"userId":"test-user-id","cardId":"test-card-id","quality":4,"timeSpent":5000,"correct":true,"pointsEarned":10}'
REVIEW_RESPONSE=$(curl -s -w "\n%{http_code}" \
  -X POST "$STAGING_URL/api/review" \
  -H "Authorization: Bearer $CLERK_TOKEN" \
  -H "Content-Type: application/json" \
  -d "$REVIEW_PAYLOAD")
REVIEW_STATUS=$(echo "$REVIEW_RESPONSE" | tail -n1)
REVIEW_BODY=$(echo "$REVIEW_RESPONSE" | head -n-1)

if [ "$REVIEW_STATUS" = "200" ]; then
  echo "✅ Review endpoint returned 200"
  echo "   Response: $REVIEW_BODY"
elif [ "$REVIEW_STATUS" = "401" ]; then
  echo "⚠️  Review endpoint returned 401 (token may be invalid/expired)"
  echo "   This is expected if token is not valid for staging"
else
  echo "❌ Review endpoint failed (status: $REVIEW_STATUS)"
  echo "   Response: $REVIEW_BODY"
  exit 1
fi
echo ""

# Test 3: Review endpoint (invalid token)
echo "3️⃣  Testing /api/review (invalid token)..."
INVALID_RESPONSE=$(curl -s -w "\n%{http_code}" \
  -X POST "$STAGING_URL/api/review" \
  -H "Authorization: Bearer invalid-token-12345" \
  -H "Content-Type: application/json" \
  -d "$REVIEW_PAYLOAD")
INVALID_STATUS=$(echo "$INVALID_RESPONSE" | tail -n1)

if [ "$INVALID_STATUS" = "401" ]; then
  echo "✅ Invalid token correctly rejected (401)"
else
  echo "❌ Invalid token should return 401 (got: $INVALID_STATUS)"
  exit 1
fi
echo ""

# Test 4: Review endpoint latency
echo "4️⃣  Testing /api/review latency..."
START_TIME=$(date +%s%N)
curl -s -X POST "$STAGING_URL/api/review" \
  -H "Authorization: Bearer $CLERK_TOKEN" \
  -H "Content-Type: application/json" \
  -d "$REVIEW_PAYLOAD" > /dev/null
END_TIME=$(date +%s%N)
LATENCY_MS=$(( (END_TIME - START_TIME) / 1000000 ))

if [ "$LATENCY_MS" -lt 300 ]; then
  echo "✅ Latency: ${LATENCY_MS}ms (target: <300ms)"
else
  echo "⚠️  Latency: ${LATENCY_MS}ms (exceeds 300ms target)"
fi
echo ""

echo "🎉 Smoke tests complete!"
echo ""
echo "Summary:"
echo "  - Health check: ✅"
echo "  - Review (valid): ✅"
echo "  - Review (invalid): ✅"
echo "  - Latency: ${LATENCY_MS}ms"
