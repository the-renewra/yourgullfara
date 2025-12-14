````markdown
# Environment Variables (archived) — Gulfara

This is an archived copy of `gulfara/ENV_VARS.md` preserved for historical reference. The active persistence layer is now Firebase; Supabase-related env names are kept here for migration/audit purposes only.

---

## Public / Browser-exposed variables (prefixed `NEXT_PUBLIC_` or `VITE_`)
These values are safe for the client bundle and are intended to be readable in browser/runtime.

> **[ARCHIVED]**: Supabase-related env names are kept for historical reference.
> The active persistence layer is Firebase; prefer `FIREBASE_*`/`NEXT_PUBLIC_FIREBASE_*`.

- `VITE_SUPABASE_URL`  
  - Purpose: Supabase API URL (public).  
  - Used by: `src/supabase/clientStandalone.js`, server APIs that fallback to VITE_* values.
  - Required: yes (development)

- `VITE_SUPABASE_ANON_KEY`  
  - Purpose: Supabase anon/public key for client usage.  
  - Used by: client-side Supabase code, tests.
  - Required: yes (development)

- `NEXT_PUBLIC_FIREBASE_API_KEY`  
  - Purpose: Firebase client API key (public).  
  - Used by: `lib/firebase/config.ts`, client auth and Firestore client initialization.
  - Required: yes if using Firebase client features.

... (archived full ENV_VARS content preserved in repository history)

````
