-- Archived copy: gulfara/supabase-schema.sql
-- This file was moved to the archive during Supabase cleanup.
-- Original content retained for audit/migration reference.

-- Gulfara Database Schema
-- Supabase PostgreSQL schema for the Gulfara Arabic learning app

-- Enable necessary extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Users table (extends Clerk user data)
CREATE TABLE profiles (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  clerk_user_id TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  avatar_url TEXT,
  gender TEXT CHECK (gender IN ('male', 'female', 'other')),
  age_range TEXT CHECK (age_range IN ('18-25', '26-35', '36-45', '46-55', '55+')),
  occupation TEXT,
  learning_goals TEXT[],
  difficulty_level TEXT CHECK (difficulty_level IN ('A1', 'A2', 'B1', 'B2', 'C1')),
  preferred_categories TEXT[],
  total_points INTEGER DEFAULT 0,
  level INTEGER DEFAULT 1,
  streak INTEGER DEFAULT 0,
  total_study_time INTEGER DEFAULT 0, -- in minutes
  average_accuracy DECIMAL(5,2) DEFAULT 0.00,
  coins INTEGER DEFAULT 1000,
  onboarding_completed BOOLEAN DEFAULT FALSE,
  onboarding_data JSONB,
  preferences JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- (rest of schema truncated here — full original retained in repository history)
