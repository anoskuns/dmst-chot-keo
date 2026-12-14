-- ============================================================================
-- Chốt Kèo — Migration 002: Beta User Feedback & Survey Analytics
-- ============================================================================
-- Run this script once in Supabase SQL Editor (Dashboard -> SQL Editor -> New Query).
-- Safe to re-run (idempotent).
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.beta_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  experience_mode TEXT NOT NULL CHECK (
    experience_mode IN ('group_host', 'group_member', 'solo', 'browsing')
  ),
  device_context TEXT NOT NULL CHECK (
    device_context IN ('mobile_inapp', 'mobile_browser', 'desktop')
  ),
  completed_flow TEXT NOT NULL CHECK (
    completed_flow IN ('yes_smooth', 'yes_friction', 'no_dropped')
  ),
  friction_points TEXT[] NOT NULL DEFAULT '{}',
  rating SMALLINT NOT NULL CHECK (rating >= 1 AND rating <= 5),
  would_reuse TEXT NOT NULL CHECK (
    would_reuse IN ('definitely', 'maybe', 'unlikely')
  ),
  suggestion TEXT NOT NULL DEFAULT '' CHECK (char_length(suggestion) <= 1000),
  contact_info TEXT NOT NULL DEFAULT '' CHECK (char_length(contact_info) <= 160),
  page_context TEXT NOT NULL DEFAULT 'home' CHECK (char_length(page_context) <= 80),
  room_code TEXT NULL CHECK (room_code IS NULL OR char_length(room_code) <= 32),
  user_uid TEXT NULL CHECK (user_uid IS NULL OR char_length(user_uid) <= 128),
  user_agent_summary TEXT NOT NULL DEFAULT '' CHECK (char_length(user_agent_summary) <= 160),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_beta_feedback_created_at
  ON public.beta_feedback (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_beta_feedback_rating
  ON public.beta_feedback (rating);

ALTER TABLE public.beta_feedback ENABLE ROW LEVEL SECURITY;

-- Public (guests & signed-in users) can submit feedback
DROP POLICY IF EXISTS "Public can submit beta feedback" ON public.beta_feedback;
CREATE POLICY "Public can submit beta feedback"
  ON public.beta_feedback
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    rating >= 1
    AND rating <= 5
    AND (array_length(friction_points, 1) IS NULL OR array_length(friction_points, 1) <= 10)
  );

-- Only active admins (super_admin, editor, viewer) can read survey results
DROP POLICY IF EXISTS "Active admins can read beta feedback" ON public.beta_feedback;
CREATE POLICY "Active admins can read beta feedback"
  ON public.beta_feedback
  FOR SELECT
  TO authenticated
  USING (public.is_active_admin());

-- Editors & Super Admins can delete test/spam feedback entries
DROP POLICY IF EXISTS "Editors and super admins can delete beta feedback" ON public.beta_feedback;
CREATE POLICY "Editors and super admins can delete beta feedback"
  ON public.beta_feedback
  FOR DELETE
  TO authenticated
  USING (public.can_edit_content());

GRANT INSERT ON public.beta_feedback TO anon, authenticated;
GRANT SELECT, DELETE ON public.beta_feedback TO authenticated;
