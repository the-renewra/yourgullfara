/**
 * Review handler for Cloudflare Workers.
 * Ported from api/review.ts to use Web Crypto + Firestore REST API.
 */

import { verifyToken, extractBearerToken } from './lib/jwks'
import { FirestoreREST } from './lib/firestore'

interface Env {
  CLERK_JWKS_URL: string
  GCP_SERVICE_ACCOUNT_KEY: string
  FIRESTORE_PROJECT_ID: string
}

interface ReviewPayload {
  userId: string
  cardId: string
  quality: number
  timeSpent: number
  correct: boolean
  pointsEarned: number
  reviewId?: string
}

interface SRSData {
  cardId: string
  userId: string
  ease: number
  interval: number
  repetitions: number
  lastReview: Date
  nextReview: Date
  quality: number
}

// Minimal SRS engine (inline for Workers; import full engine if needed)
function processReview(current: SRSData, review: { quality: number; correct: boolean }): SRSData {
  const { quality } = review
  const ease = Math.max(1.3, current.ease + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)))
  const interval = quality >= 3 ? Math.ceil(current.interval * ease) : 1
  const repetitions = quality >= 3 ? current.repetitions + 1 : 0
  const nextReview = new Date(Date.now() + interval * 86400000)

  return {
    ...current,
    ease,
    interval,
    repetitions,
    quality,
    lastReview: new Date(),
    nextReview,
  }
}

function calculateMastery(srs: SRSData): number {
  const maxReps = 10
  const repScore = Math.min(srs.repetitions / maxReps, 1) * 50
  const easeScore = Math.min((srs.ease - 1.3) / 1.2, 1) * 30
  const qualityScore = (srs.quality / 5) * 20
  return Math.round(repScore + easeScore + qualityScore)
}

export async function handleReview(request: Request, env: Env): Promise<Response> {
  const jsonHeaders = { 'Content-Type': 'application/json' }

  if (request.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 })
  }

  // Verify authorization
  const authHeader = request.headers.get('authorization')
  const token = extractBearerToken(authHeader)
  if (!token) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: jsonHeaders })
  }

  let payload: Record<string, any>
  try {
    payload = await verifyToken(token, env.CLERK_JWKS_URL)
  } catch (err) {
    return new Response(JSON.stringify({ error: 'Unauthorized', message: (err as Error).message }), {
      status: 401,
      headers: jsonHeaders,
    })
  }

  const authUserId = payload.sub
  if (!authUserId) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: jsonHeaders })
  }

  // Parse request body
  let body: ReviewPayload
  try {
    body = await request.json()
  } catch (err) {
    return new Response(JSON.stringify({ error: 'Invalid JSON body' }), { status: 400, headers: jsonHeaders })
  }

  if (body.userId !== authUserId) {
    return new Response(JSON.stringify({ error: 'Forbidden: user mismatch' }), { status: 403, headers: jsonHeaders })
  }

  // Initialize Firestore REST client
  const firestore = new FirestoreREST(env.FIRESTORE_PROJECT_ID, env.GCP_SERVICE_ACCOUNT_KEY)

  try {
    // Read existing SRS data
    let existingSrs: SRSData | null = null
    try {
      existingSrs = await firestore.getDocument('srsData', `${authUserId}_${body.cardId}`)
    } catch (err) {
      // Document doesn't exist; create default
    }

    const startingSrs: SRSData = existingSrs ?? {
      cardId: body.cardId,
      userId: authUserId,
      ease: 2.5,
      interval: 1,
      repetitions: 0,
      lastReview: new Date(),
      nextReview: new Date(),
      quality: 0,
    }

    // Process review
    const updatedSrs = processReview(startingSrs, { quality: body.quality, correct: body.correct })

    // Persist SRS data
    await firestore.setDocument('srsData', `${authUserId}_${body.cardId}`, updatedSrs)

    // Update user points (simplified; full version would use transaction)
    let userPoints = 0
    try {
      const userProgress = await firestore.getDocument('userProgress', authUserId)
      userPoints = (userProgress?.totalPoints ?? 0) + (body.pointsEarned ?? 0)
      await firestore.setDocument('userProgress', authUserId, { totalPoints: userPoints })
    } catch (err) {
      // Create new progress doc
      userPoints = body.pointsEarned ?? 0
      await firestore.createDocument('userProgress', { totalPoints: userPoints }, authUserId)
    }

    // Record idempotency (optional; simplified)
    const requestId = request.headers.get('x-gulfara-request-id') ?? request.headers.get('x-request-id')
    if (requestId) {
      await firestore.createDocument('idempotency', { requestId, timestamp: new Date() })
    }

    return new Response(
      JSON.stringify({
        srsData: updatedSrs,
        points: userPoints,
        mastery: calculateMastery(updatedSrs),
      }),
      { status: 200, headers: jsonHeaders }
    )
  } catch (error) {
    console.error('Review handler failed:', error)
    return new Response(JSON.stringify({ error: 'Review processing failed' }), { status: 500, headers: jsonHeaders })
  }
}
