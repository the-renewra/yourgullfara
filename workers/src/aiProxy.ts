/**
 * AI Proxy handler for Cloudflare Workers.
 * Ported from api/ai-proxy.ts to use Web Crypto auth.
 */

import { verifyToken, extractBearerToken } from './lib/jwks'

interface Env {
  CLERK_JWKS_URL: string
  OPENAI_API_KEY: string
}

interface AIProxyRequest {
  action: 'adjustDifficulty' | 'generateRecommendations'
  userId?: string
  openAiPayload: Record<string, any>
  requestMeta?: {
    model?: string
    estimatedTokens?: number
    requestType?: 'difficulty' | 'recommendations'
  }
}

export async function handleAIProxy(request: Request, env: Env): Promise<Response> {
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

  if (!env.OPENAI_API_KEY) {
    return new Response(JSON.stringify({ error: 'OpenAI API key missing on server' }), {
      status: 500,
      headers: jsonHeaders,
    })
  }

  // Parse request body
  let body: AIProxyRequest
  try {
    body = await request.json()
  } catch (err) {
    return new Response(JSON.stringify({ error: 'Invalid JSON body' }), { status: 400, headers: jsonHeaders })
  }

  const { openAiPayload, requestMeta } = body
  if (!openAiPayload) {
    return new Response(JSON.stringify({ error: 'Missing openAiPayload' }), { status: 400, headers: jsonHeaders })
  }

  try {
    const start = Date.now()

    // Forward request to OpenAI
    const openaiResponse = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.OPENAI_API_KEY}`,
      },
      body: JSON.stringify(openAiPayload),
    })

    const data = await openaiResponse.json<any>()
    const tokensUsed = data.usage?.total_tokens ?? data.usage?.output_tokens ?? requestMeta?.estimatedTokens ?? 0
    const model = openAiPayload.model ?? requestMeta?.model ?? 'gpt-5-nano'

    // Basic cost calculation (adjust rates as needed)
    const costPerToken = 0.000002 // $0.002 per 1K tokens
    const cost = tokensUsed * costPerToken

    console.log('AI proxy response', { userId: authUserId, tokens: tokensUsed, cost, duration: Date.now() - start })

    return new Response(
      JSON.stringify({
        result: data,
        tokensUsed,
        cost,
      }),
      { status: openaiResponse.status, headers: jsonHeaders }
    )
  } catch (error) {
    console.error('AI proxy error:', error)
    return new Response(JSON.stringify({ error: String(error) }), { status: 500, headers: jsonHeaders })
  }
}
