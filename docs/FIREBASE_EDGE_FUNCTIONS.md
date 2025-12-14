# Firebase-ready Edge Functions

This file contains Firebase Functions (HTTP) implementations converted from the project's Vercel-style edge handlers. Each function is provided as a TypeScript snippet you can drop into a Firebase Functions `src/index.ts` (or `src/handlers/*.ts`) module and deploy with `firebase deploy --only functions`.

Notes:
- These snippets assume the same relative imports used in the repository (for `adminDb`, `srsPersistence`, Clerk auth helpers, etc.). Adjust import paths if you move the files into a different package layout.
- They use the Functions V2 `onRequest` style. If you prefer the legacy SDK, adapt to `functions.https.onRequest`.

---

## 1) `review` — Review processing (idempotent, SRS + points)

```ts
import { onRequest } from 'firebase-functions/v2/https'
import { getAuth } from '@clerk/nextjs/server'
import { verifyToken } from '../../lib/auth/clerk'
import { adminDb } from '../../lib/firebase/admin'
import { ReviewRequestSchema } from '../../src/lib/validation'
import { srsEngine, type SRSData } from '../../src/services/srsEngine'
import { logger } from '../../src/lib/logger'
import { firestorePersistence, type ReviewPersistence } from '../../lib/firestore/srsPersistence'

interface ReviewPayload {
  userId: string
  cardId: string
  quality: number
  timeSpent: number
  correct: boolean
  pointsEarned: number
  reviewId?: string
}

export const review = onRequest(async (req, res) => {
  const jsonHeaders = { 'Content-Type': 'application/json' }

  if (req.method !== 'POST') return res.status(405).send('Method Not Allowed')

  const authHeader = req.get('authorization')
  if (authHeader) {
    try {
      await verifyToken(authHeader)
    } catch (err) {
      logger.warn('Unauthorized review attempt - token verification failed', { message: (err as Error).message })
      return res.status(401).json({ error: 'Unauthorized' })
    }
  }

  const { userId: authUserId } = getAuth(req as unknown as Request)
  if (!authUserId) {
    logger.warn('Unauthenticated review attempt')
    return res.status(401).send('Unauthorized')
  }

  let parsedBody: ReviewPayload
  try {
    const parsed = ReviewRequestSchema.safeParse(req.body)
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid request payload', details: parsed.error.issues })
    }
    parsedBody = parsed.data
  } catch (err) {
    return res.status(400).json({ error: 'Invalid JSON body' })
  }

  if (parsedBody.userId !== authUserId) {
    logger.error('User ID mismatch in review', { authUserId, cardId: parsedBody.cardId, reviewId: parsedBody.reviewId })
    return res.status(403).json({ error: 'Forbidden: user mismatch' })
  }

  const persistence: ReviewPersistence = firestorePersistence
  const requestId = req.get('x-gulfara-request-id') ?? req.get('x-request-id') ?? undefined
  const start = Date.now()

  try {
    logger.info('Review request received', { authUserId, cardId: parsedBody.cardId, reviewId: parsedBody.reviewId })

    const existing = await persistence.readSrs(authUserId, parsedBody.cardId)
    const startingSrs: SRSData = existing ?? {
      cardId: parsedBody.cardId,
      userId: authUserId,
      ease: 2.5,
      interval: 1,
      repetitions: 0,
      lastReview: new Date(),
      nextReview: new Date(),
      quality: 0,
    }

    const updatedSrs = srsEngine.processReview(startingSrs, {
      cardId: parsedBody.cardId,
      quality: parsedBody.quality,
      timeSpent: parsedBody.timeSpent,
      correct: parsedBody.correct,
    })

    let totalPoints: number
    if (typeof (persistence as any).persistReview === 'function') {
      totalPoints = await (persistence as any).persistReview(authUserId, parsedBody.cardId, updatedSrs, parsedBody.pointsEarned ?? 0, requestId)
    } else {
      await (persistence as any).persistSrs?.(authUserId, parsedBody.cardId, updatedSrs)
      totalPoints = await (persistence as any).updatePoints?.(authUserId, parsedBody.pointsEarned ?? 0)
    }

    const responseBody = {
      srsData: updatedSrs,
      points: totalPoints,
      mastery: srsEngine.calculateMastery(updatedSrs),
    }

    logger.info('Review processed', { authUserId, cardId: parsedBody.cardId, reviewId: parsedBody.reviewId, duration: Date.now() - start, points: totalPoints, mastery: responseBody.mastery })

    return res.status(200).json(responseBody)
  } catch (error) {
    logger.error('Review handler failed', { authUserId, cardId: parsedBody?.cardId, reviewId: parsedBody?.reviewId, message: (error as Error).message })
    return res.status(500).json({ error: 'Review processing failed' })
  }
})
```

---

## 2) `aiProxy` — AI proxy to OpenAI with usage logging

```ts
import { onRequest } from 'firebase-functions/v2/https'
import { getAuth } from '@clerk/nextjs/server'
import { verifyToken } from '../../lib/auth/clerk'
import { logger } from '../../src/lib/logger'
import { adminDb } from '../../lib/firebase/admin'
import { AIProxyRequestSchema } from '../../src/lib/validation'
import { apiUsagePersistence } from '../../lib/firestore/apiUsagePersistence'

export const aiProxy = onRequest(async (req, res) => {
  const OPENAI_API_KEY = process.env.OPENAI_API_KEY
  if (req.method !== 'POST') return res.status(405).send('Method Not Allowed')

  const authHeader = req.get('authorization')
  if (authHeader) {
    try {
      await verifyToken(authHeader)
    } catch (err) {
      logger.warn('Unauthorized AI proxy request - token verification failed', { message: (err as Error).message })
      return res.status(401).json({ error: 'Unauthorized' })
    }
  }

  const { userId: authUserId } = getAuth(req as unknown as Request)
  if (!authUserId) {
    logger.warn('AI proxy unauthenticated request')
    return res.status(401).json({ error: 'Unauthorized' })
  }

  if (!OPENAI_API_KEY) {
    return res.status(500).json({ error: 'OpenAI API key missing on server.' })
  }

  let body: any
  try {
    body = req.body
  } catch (err) {
    return res.status(400).json({ error: 'Invalid JSON body' })
  }

  const validated = AIProxyRequestSchema.safeParse(body)
  if (!validated.success) {
    return res.status(400).json({ error: 'Invalid OpenAI payload', details: validated.error.issues })
  }

  const normalizedPayload = validated.data
  try {
    const start = Date.now()
    const openaiResponse = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${OPENAI_API_KEY}`,
      },
      body: JSON.stringify(normalizedPayload),
    })

    const data = await openaiResponse.json()
    const tokensUsed = data.usage?.total_tokens ?? data.usage?.output_tokens ?? 0
    const model = normalizedPayload.model ?? 'gpt-5-nano'
    const cost = 0 // calculate if needed; keep logic from original project if required

    logger.info('AI proxy response', { userId: authUserId, tokens: tokensUsed, cost, duration: Date.now() - start })

    // Optionally persist usage via apiUsagePersistence
    // await apiUsagePersistence.logUsage(authUserId, { tokens: tokensUsed, cost, model })

    return res.status(openaiResponse.status).json({ result: data, tokensUsed, cost })
  } catch (error) {
    logger.error('AI proxy error', { userId: authUserId, message: (error as Error).message })
    return res.status(500).json({ error: String(error) })
  }
})
```

---

## 3) `sync` — lightweight sync stub (HTTP GET)

```ts
import { onRequest } from 'firebase-functions/v2/https'
import { adminDb } from '../../lib/firebase/admin'

export const sync = onRequest(async (req, res) => {
  if (req.method !== 'GET') return res.status(405).send('Method Not Allowed')
  // TODO: Implement Firebase/Firestore sync logic.
  console.warn('sync handler: Supabase removed, implement Firebase persistence.')
  return res.status(200).json({ data: [], message: 'Sync endpoint stubbed during migration' })
})
```

---

## Deployment

- Add these exports to your Firebase Functions `src/index.ts` (or import the files from `src/handlers`) and ensure `tsconfig.json` and `package.json` are configured for Firebase Functions.
- Deploy with:

```bash
firebase deploy --only functions
```

If your project uses the Firebase Functions monorepo layout, place the files under `functions/src/` and update imports accordingly.

---

If you'd like, I can also:
- Create the TypeScript files under `gulfara/functions/src/` with these exact contents.
- Add a minimal `package.json` + `tsconfig.json` for the `functions/` folder if not present.
