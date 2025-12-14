// ARCHIVED: Supabase-based review function (moved to gulfara/archive/supabase-migration)
// For traceability the original implementation is retained in the archive
// folder. The active codebase uses Firebase/Firestore or the Workers prototype.

export default async function reviewHandler(request: Request) {
  const jsonHeaders = { 'Content-Type': 'application/json' };
  return new Response(JSON.stringify({ error: 'archived', archive: 'gulfara/archive/supabase-migration/functions/review/index.ts' }), { status: 410, headers: jsonHeaders });
}
