import { NextRequest, NextResponse } from 'next/server'

// This route has been archived. The original implementation validated a Supabase
// session and minted a Firebase custom token. To avoid depending on Supabase at
// runtime this endpoint now returns HTTP 410 with a pointer to the archived source.

export async function POST(_req: NextRequest) {
  return NextResponse.json({
    error: 'This endpoint has been archived. See gulfara/archive/supabase-migration/srs-gulfara for the original implementation.'
  }, { status: 410 })
}