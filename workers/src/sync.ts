/**
 * Sync handler stub for Cloudflare Workers.
 * Placeholder for future Firestore sync implementation.
 */

export async function handleSync(request: Request): Promise<Response> {
  if (request.method !== 'GET') {
    return new Response('Method Not Allowed', { status: 405 })
  }

  console.warn('sync handler: Supabase removed, implement Firebase persistence')

  return new Response(
    JSON.stringify({
      data: [],
      message: 'Sync endpoint stubbed during migration',
    }),
    {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }
  )
}
