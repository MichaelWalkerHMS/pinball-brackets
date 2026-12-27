-- Stop signed-in users from changing or reading what isn't theirs to change or read.
--
-- Row Level Security decides which rows a person can touch, not which columns. The
-- policies below let people update their own profile and bracket rows, so every column
-- in those rows was writable through the API, including is_admin and score.
-- See: https://supabase.com/docs/guides/database/postgres/column-level-security

-- Profiles: people can change only their display name. New rows come from the sign-up
-- trigger, and the first admin is set by hand in the SQL editor.
REVOKE INSERT, UPDATE ON public.profiles FROM anon, authenticated;
GRANT UPDATE (display_name) ON public.profiles TO authenticated;

-- Profiles: signed-in users could read everyone's email. Visitors already couldn't
-- (20260116130000). is_admin stays readable because the app and the policies check it.
REVOKE SELECT ON public.profiles FROM authenticated;
GRANT SELECT (id, display_name, is_admin, created_at, updated_at) ON public.profiles TO authenticated;

-- Brackets and picks: scores are written by an admin's session when results change, so
-- column grants can't tell an admin from a player. Triggers can. These also keep a
-- bracket in its tournament, and keep created_at, which breaks ties on the leaderboard.
CREATE OR REPLACE FUNCTION public.guard_bracket_columns()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  -- Only limit people using the API, not admins, the service key or the SQL editor
  IF current_user NOT IN ('anon', 'authenticated') OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.created_at := now();
    NEW.score := 0;
    NEW.total_correct := 0;
    NEW.correct_champion := NULL;
    NEW.game_score_diff := NULL;
    RETURN NEW;
  END IF;

  NEW.created_at := OLD.created_at;
  NEW.tournament_id := OLD.tournament_id;
  NEW.score := OLD.score;
  NEW.total_correct := OLD.total_correct;
  NEW.correct_champion := OLD.correct_champion;
  NEW.game_score_diff := OLD.game_score_diff;
  RETURN NEW;
END;
$$;

-- Triggers run in name order. This must come before protect_bracket_predictions_trigger,
-- which uses tournament_id to decide whether the predictions are locked.
CREATE TRIGGER guard_bracket_columns
  BEFORE INSERT OR UPDATE ON public.brackets
  FOR EACH ROW EXECUTE FUNCTION public.guard_bracket_columns();

CREATE OR REPLACE FUNCTION public.guard_pick_columns()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  NEW.is_correct := CASE WHEN TG_OP = 'UPDATE' THEN OLD.is_correct END;
  RETURN NEW;
END;
$$;

CREATE TRIGGER guard_pick_columns
  BEFORE INSERT OR UPDATE ON public.picks
  FOR EACH ROW EXECUTE FUNCTION public.guard_pick_columns();
