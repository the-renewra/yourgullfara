/*
  Archived deckManager

  The original implementation depended on Supabase. To avoid accidental runtime imports
  and bundling of Supabase in active builds, this file has been replaced with a minimal
  stub that preserves type shapes but throws at runtime with a clear pointer to the
  archived sources under `gulfara/archive/supabase-migration/`.

  To restore the original implementation, retrieve the archived version and restore it.
*/

import type { PrefetchedDeck } from './deckPrefetcher';
import type { ProfileRecord } from '@/hooks/useEnsureProfile';

export type UserDeckRow = {
  id: string;
  user_id: string;
  seed_id: string | null;
  deck: PrefetchedDeck | any;
  categories: string[];
  difficulty_level: string | null;
  generated_at: string;
};

export interface EnsureDeckResult {
  deck: PrefetchedDeck | any;
  record: UserDeckRow;
  source: 'existing' | 'generated';
}

const ARCHIVE_PATH = 'gulfara/archive/supabase-migration/';

function stubThrow() {
  throw new Error(`This runtime is archived. See ${ARCHIVE_PATH} for the original Supabase-backed implementation.`);
}

export const getPreferredCategories = (_profile: ProfileRecord): string[] => stubThrow();
export const getPreferredDifficulty = (_profile: ProfileRecord): string => stubThrow();
export const getLearningGoals = (_profile: ProfileRecord): string[] => stubThrow();
export const fetchLatestDeckRecord = async (_supabase: unknown, _userId: string): Promise<UserDeckRow | null> => { stubThrow(); };
export const generateAndStoreDeck = async (_supabase: unknown, _profile: ProfileRecord, _categories: string[], _difficultyLevel: string, _learningGoals: string[]): Promise<EnsureDeckResult> => { stubThrow(); };
export const ensureDeckForProfile = async (_supabase: unknown, _profile: ProfileRecord, _opts?: any): Promise<EnsureDeckResult> => { stubThrow(); };



