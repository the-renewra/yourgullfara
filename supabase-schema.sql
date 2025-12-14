-- Archived: Supabase schema moved to gulfara/archive/supabase-migration/supabase-schema.sql
-- This file was intentionally archived during the Supabase cleanup.
-- If you need the full schema for migration or audit, use the archived copy.
-- Archived path: gulfara/archive/supabase-migration/supabase-schema.sql

-- NOTE: The production schema now targets Firestore; this SQL is kept
-- only for historical reference.
CREATE POLICY "Users can view own profile" ON profiles
  FOR ALL USING (clerk_user_id = auth.jwt() ->> 'sub');

CREATE POLICY "Users can view own progress" ON user_progress
  FOR ALL USING (user_id IN (
    SELECT id FROM profiles WHERE clerk_user_id = auth.jwt() ->> 'sub'
  ));

CREATE POLICY "Users can view own sessions" ON study_sessions
  FOR ALL USING (user_id IN (
    SELECT id FROM profiles WHERE clerk_user_id = auth.jwt() ->> 'sub'
  ));

CREATE POLICY "Users can view own session cards" ON session_cards
  FOR ALL USING (session_id IN (
    SELECT id FROM study_sessions WHERE user_id IN (
      SELECT id FROM profiles WHERE clerk_user_id = auth.jwt() ->> 'sub'
    )
  ));

CREATE POLICY "Users can view own achievements" ON user_achievements
  FOR ALL USING (user_id IN (
    SELECT id FROM profiles WHERE clerk_user_id = auth.jwt() ->> 'sub'
  ));

CREATE POLICY "Users can view own vouchers" ON user_vouchers
  FOR ALL USING (user_id IN (
    SELECT id FROM profiles WHERE clerk_user_id = auth.jwt() ->> 'sub'
  ));

CREATE POLICY "Users can view own AI adaptations" ON ai_adaptations
  FOR ALL USING (user_id IN (
    SELECT id FROM profiles WHERE clerk_user_id = auth.jwt() ->> 'sub'
  ));

-- Public read access for categories, flashcards, achievements, vouchers
CREATE POLICY "Public read access for categories" ON categories
  FOR SELECT USING (true);

CREATE POLICY "Public read access for flashcards" ON flashcards
  FOR SELECT USING (true);

CREATE POLICY "Public read access for achievements" ON achievements
  FOR SELECT USING (true);

CREATE POLICY "Public read access for vouchers" ON vouchers
  FOR SELECT USING (is_active = true);

-- Functions for updating timestamps
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ language 'plpgsql';

-- Triggers for updated_at
CREATE TRIGGER update_profiles_updated_at BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_flashcards_updated_at BEFORE UPDATE ON flashcards
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_user_progress_updated_at BEFORE UPDATE ON user_progress
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Function to calculate user level based on points
CREATE OR REPLACE FUNCTION calculate_user_level(points INTEGER)
RETURNS INTEGER AS $$
BEGIN
  RETURN GREATEST(1, FLOOR(points / 500) + 1);
END;
$$ LANGUAGE plpgsql;

-- Function to update user stats after study session
CREATE OR REPLACE FUNCTION update_user_stats()
RETURNS TRIGGER AS $$
DECLARE
  user_points INTEGER;
  user_level INTEGER;
  total_cards INTEGER;
  correct_cards INTEGER;
  accuracy DECIMAL(5,2);
BEGIN
  -- Get current user stats
  SELECT total_points INTO user_points
  FROM profiles
  WHERE id = NEW.user_id;
  
  -- Calculate new level
  user_level := calculate_user_level(user_points + NEW.points_earned);
  
  -- Calculate accuracy
  total_cards := NEW.cards_studied;
  correct_cards := NEW.correct_answers;
  accuracy := CASE 
    WHEN total_cards > 0 THEN (correct_cards::DECIMAL / total_cards) * 100
    ELSE 0
  END;
  
  -- Update user profile
  UPDATE profiles SET
    total_points = total_points + NEW.points_earned,
    level = user_level,
    total_study_time = total_study_time + NEW.time_spent,
    average_accuracy = CASE 
      WHEN average_accuracy = 0 THEN accuracy
      ELSE (average_accuracy + accuracy) / 2
    END,
    updated_at = NOW()
  WHERE id = NEW.user_id;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to update user stats after study session
CREATE TRIGGER update_user_stats_trigger
  AFTER INSERT ON study_sessions
  FOR EACH ROW
  EXECUTE FUNCTION update_user_stats();
