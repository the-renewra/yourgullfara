/**
 * Cloudflare Workers entry point for Gulfara edge functions.
 * Routes requests to review, aiProxy, and sync handlers.
 */

import { handleReview } from './review'
import { handleAIProxy } from './aiProxy'
import { handleSync } from './sync'

interface Env {
  CLERK_JWKS_URL: string
  OPENAI_API_KEY: string
  GCP_SERVICE_ACCOUNT_KEY: string
  FIRESTORE_PROJECT_ID: string
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url)
    const path = url.pathname

    // CORS headers for preflight
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-gulfara-user-id, x-gulfara-request-id',
          'Access-Control-Max-Age': '86400',
        },
      })
    }

    let response: Response

    // Route to appropriate handler
    if (path === '/api/review' || path === '/review') {
      response = await handleReview(request, env)
    } else if (path === '/api/ai-proxy' || path === '/ai-proxy') {
      response = await handleAIProxy(request, env)
    } else if (path === '/api/sync' || path === '/sync') {
      response = await handleSync(request)
    } else {
      response = new Response(JSON.stringify({ error: 'Not Found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      })
    }

    // Add CORS headers to response
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-gulfara-user-id, x-gulfara-request-id',
    }

    const newHeaders = new Headers(response.headers)
    Object.entries(corsHeaders).forEach(([key, value]) => {
      newHeaders.set(key, value)
    })

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: newHeaders,
    })
  },
}
