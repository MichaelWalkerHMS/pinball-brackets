


SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


CREATE SCHEMA IF NOT EXISTS "public";


ALTER SCHEMA "public" OWNER TO "pg_database_owner";


COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE OR REPLACE FUNCTION "public"."guard_bracket_columns"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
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


ALTER FUNCTION "public"."guard_bracket_columns"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."guard_pick_columns"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') OR public.is_admin() THEN
    RETURN NEW;
  END IF;
 
  NEW.is_correct := CASE WHEN TG_OP = 'UPDATE' THEN OLD.is_correct END;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."guard_pick_columns"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."handle_new_user"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  begin
    insert into public.profiles (id, email, display_name)
    values (new.id, new.email, split_part(new.email, '@', 1));
    return new;
  end;
  $$;


ALTER FUNCTION "public"."handle_new_user"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."handle_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
  begin
    new.updated_at = now();
    return new;
  end;
  $$;


ALTER FUNCTION "public"."handle_updated_at"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_admin"() RETURNS boolean
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  begin
    return exists (
      select 1 from public.profiles
      where id = auth.uid() and is_admin = true
    );
  end;
  $$;


ALTER FUNCTION "public"."is_admin"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."protect_bracket_predictions"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
BEGIN
  -- Check if tournament is locked (has results)
  IF EXISTS (
    SELECT 1 FROM public.results
    WHERE public.results.tournament_id = NEW.tournament_id
  ) THEN
    -- Preserve the old prediction values, ignore any attempted changes
    NEW.final_winner_games := OLD.final_winner_games;
    NEW.final_loser_games := OLD.final_loser_games;
  END IF;

  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."protect_bracket_predictions"() OWNER TO "postgres";

SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."brackets" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "tournament_id" "uuid" NOT NULL,
    "name" "text",
    "is_public" boolean DEFAULT true NOT NULL,
    "final_winner_games" integer,
    "final_loser_games" integer,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "score" integer DEFAULT 0,
    "correct_champion" boolean,
    "game_score_diff" integer,
    "total_correct" integer DEFAULT 0,
    CONSTRAINT "brackets_final_loser_games_check" CHECK ((("final_loser_games" >= 0) AND ("final_loser_games" <= 3))),
    CONSTRAINT "brackets_final_winner_games_check" CHECK ((("final_winner_games" >= 1) AND ("final_winner_games" <= 4)))
);


ALTER TABLE "public"."brackets" OWNER TO "postgres";


COMMENT ON COLUMN "public"."brackets"."score" IS 'Total points earned from correct predictions';



COMMENT ON COLUMN "public"."brackets"."correct_champion" IS 'Whether user correctly predicted the finals winner (tiebreaker 1)';



COMMENT ON COLUMN "public"."brackets"."game_score_diff" IS 'Sum of |predicted - actual| for final game scores (tiebreaker 2, lower is better)';



COMMENT ON COLUMN "public"."brackets"."total_correct" IS 'Count of correct predictions (tiebreaker 3)';



CREATE TABLE IF NOT EXISTS "public"."faq_items" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "question" "text" NOT NULL,
    "answer" "text" NOT NULL,
    "sort_order" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."faq_items" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."feedback" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "message" "text" NOT NULL,
    "page_url" "text",
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."feedback" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."picks" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "bracket_id" "uuid" NOT NULL,
    "round" integer NOT NULL,
    "match_position" integer NOT NULL,
    "winner_seed" integer NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "is_correct" boolean
);


ALTER TABLE "public"."picks" OWNER TO "postgres";


COMMENT ON COLUMN "public"."picks"."is_correct" IS 'Cached: whether pick matches result (null = no result yet)';



CREATE TABLE IF NOT EXISTS "public"."players" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tournament_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "seed" integer NOT NULL,
    "ifpa_id" integer,
    "matchplay_id" "text",
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."players" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."profiles" (
    "id" "uuid" NOT NULL,
    "display_name" "text",
    "email" "text",
    "is_admin" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."profiles" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."results" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tournament_id" "uuid" NOT NULL,
    "round" integer NOT NULL,
    "match_position" integer NOT NULL,
    "winner_seed" integer NOT NULL,
    "loser_seed" integer NOT NULL,
    "winner_games" integer,
    "loser_games" integer,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."results" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."seeding_change_log" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tournament_id" "uuid" NOT NULL,
    "changed_by" "uuid" NOT NULL,
    "change_type" "text" NOT NULL,
    "affected_seeds" integer[] NOT NULL,
    "description" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "seeding_change_log_change_type_check" CHECK (("change_type" = ANY (ARRAY['reorder'::"text", 'add'::"text", 'delete'::"text", 'rename'::"text", 'bulk_import'::"text"])))
);


ALTER TABLE "public"."seeding_change_log" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."site_content" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "page_slug" "text" NOT NULL,
    "title" "text" NOT NULL,
    "content" "text" NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "updated_by" "uuid"
);


ALTER TABLE "public"."site_content" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."tournaments" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "state" "text" NOT NULL,
    "year" integer NOT NULL,
    "start_date" timestamp with time zone NOT NULL,
    "end_date" timestamp with time zone NOT NULL,
    "player_count" integer DEFAULT 24 NOT NULL,
    "status" "text" DEFAULT 'upcoming'::"text" NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "timezone" "text" DEFAULT 'America/New_York'::"text" NOT NULL,
    "scoring_config" "jsonb" DEFAULT '{"semis": 4, "finals": 5, "opening": 1, "quarters": 3, "round_of_16": 2}'::"jsonb" NOT NULL,
    "matchplay_id" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "tournament_type" "text" DEFAULT 'open'::"text" NOT NULL,
    CONSTRAINT "tournaments_status_check" CHECK (("status" = ANY (ARRAY['upcoming'::"text", 'in_progress'::"text", 'completed'::"text", 'completed - results incomplete'::"text"]))),
    CONSTRAINT "tournaments_type_check" CHECK (("tournament_type" = ANY (ARRAY['open'::"text", 'womens'::"text"])))
);


ALTER TABLE "public"."tournaments" OWNER TO "postgres";


COMMENT ON COLUMN "public"."tournaments"."tournament_type" IS 'Tournament type: open or womens';



ALTER TABLE ONLY "public"."brackets"
    ADD CONSTRAINT "brackets_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."faq_items"
    ADD CONSTRAINT "faq_items_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."feedback"
    ADD CONSTRAINT "feedback_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."picks"
    ADD CONSTRAINT "picks_bracket_id_round_match_position_key" UNIQUE ("bracket_id", "round", "match_position");



ALTER TABLE ONLY "public"."picks"
    ADD CONSTRAINT "picks_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."players"
    ADD CONSTRAINT "players_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."players"
    ADD CONSTRAINT "players_tournament_id_seed_key" UNIQUE ("tournament_id", "seed");



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."results"
    ADD CONSTRAINT "results_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."results"
    ADD CONSTRAINT "results_tournament_id_round_match_position_key" UNIQUE ("tournament_id", "round", "match_position");



ALTER TABLE ONLY "public"."seeding_change_log"
    ADD CONSTRAINT "seeding_change_log_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."site_content"
    ADD CONSTRAINT "site_content_page_slug_key" UNIQUE ("page_slug");



ALTER TABLE ONLY "public"."site_content"
    ADD CONSTRAINT "site_content_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."tournaments"
    ADD CONSTRAINT "tournaments_pkey" PRIMARY KEY ("id");



CREATE INDEX "idx_brackets_tournament" ON "public"."brackets" USING "btree" ("tournament_id");



CREATE INDEX "idx_brackets_user" ON "public"."brackets" USING "btree" ("user_id");



CREATE INDEX "idx_faq_items_sort_order" ON "public"."faq_items" USING "btree" ("sort_order");



CREATE INDEX "idx_feedback_created_at" ON "public"."feedback" USING "btree" ("created_at" DESC);



CREATE INDEX "idx_picks_bracket" ON "public"."picks" USING "btree" ("bracket_id");



CREATE INDEX "idx_players_tournament" ON "public"."players" USING "btree" ("tournament_id");



CREATE INDEX "idx_results_tournament" ON "public"."results" USING "btree" ("tournament_id");



CREATE INDEX "idx_results_tournament_id" ON "public"."results" USING "btree" ("tournament_id");



CREATE INDEX "idx_seeding_change_log_tournament" ON "public"."seeding_change_log" USING "btree" ("tournament_id");



CREATE INDEX "idx_site_content_slug" ON "public"."site_content" USING "btree" ("page_slug");



CREATE OR REPLACE TRIGGER "guard_bracket_columns" BEFORE INSERT OR UPDATE ON "public"."brackets" FOR EACH ROW EXECUTE FUNCTION "public"."guard_bracket_columns"();



CREATE OR REPLACE TRIGGER "guard_pick_columns" BEFORE INSERT OR UPDATE ON "public"."picks" FOR EACH ROW EXECUTE FUNCTION "public"."guard_pick_columns"();



CREATE OR REPLACE TRIGGER "protect_bracket_predictions_trigger" BEFORE UPDATE ON "public"."brackets" FOR EACH ROW EXECUTE FUNCTION "public"."protect_bracket_predictions"();



CREATE OR REPLACE TRIGGER "set_updated_at" BEFORE UPDATE ON "public"."brackets" FOR EACH ROW EXECUTE FUNCTION "public"."handle_updated_at"();



CREATE OR REPLACE TRIGGER "set_updated_at" BEFORE UPDATE ON "public"."profiles" FOR EACH ROW EXECUTE FUNCTION "public"."handle_updated_at"();



CREATE OR REPLACE TRIGGER "set_updated_at" BEFORE UPDATE ON "public"."results" FOR EACH ROW EXECUTE FUNCTION "public"."handle_updated_at"();



CREATE OR REPLACE TRIGGER "set_updated_at" BEFORE UPDATE ON "public"."tournaments" FOR EACH ROW EXECUTE FUNCTION "public"."handle_updated_at"();



ALTER TABLE ONLY "public"."brackets"
    ADD CONSTRAINT "brackets_tournament_id_fkey" FOREIGN KEY ("tournament_id") REFERENCES "public"."tournaments"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."brackets"
    ADD CONSTRAINT "brackets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."picks"
    ADD CONSTRAINT "picks_bracket_id_fkey" FOREIGN KEY ("bracket_id") REFERENCES "public"."brackets"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."players"
    ADD CONSTRAINT "players_tournament_id_fkey" FOREIGN KEY ("tournament_id") REFERENCES "public"."tournaments"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_id_fkey" FOREIGN KEY ("id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."results"
    ADD CONSTRAINT "results_tournament_id_fkey" FOREIGN KEY ("tournament_id") REFERENCES "public"."tournaments"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."seeding_change_log"
    ADD CONSTRAINT "seeding_change_log_changed_by_fkey" FOREIGN KEY ("changed_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."seeding_change_log"
    ADD CONSTRAINT "seeding_change_log_tournament_id_fkey" FOREIGN KEY ("tournament_id") REFERENCES "public"."tournaments"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."site_content"
    ADD CONSTRAINT "site_content_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "public"."profiles"("id");



CREATE POLICY "Admins can create seeding logs" ON "public"."seeding_change_log" FOR INSERT WITH CHECK ("public"."is_admin"());



CREATE POLICY "Admins can delete faq items" ON "public"."faq_items" FOR DELETE TO "authenticated" USING ("public"."is_admin"());



CREATE POLICY "Admins can delete feedback" ON "public"."feedback" FOR DELETE USING ("public"."is_admin"());



CREATE POLICY "Admins can do everything with tournaments" ON "public"."tournaments" USING ("public"."is_admin"());



CREATE POLICY "Admins can insert faq items" ON "public"."faq_items" FOR INSERT TO "authenticated" WITH CHECK ("public"."is_admin"());



CREATE POLICY "Admins can insert site content" ON "public"."site_content" FOR INSERT TO "authenticated" WITH CHECK ("public"."is_admin"());



CREATE POLICY "Admins can manage players" ON "public"."players" USING ("public"."is_admin"());



CREATE POLICY "Admins can manage results" ON "public"."results" USING ("public"."is_admin"());



CREATE POLICY "Admins can update brackets" ON "public"."brackets" FOR UPDATE USING ((EXISTS ( SELECT 1
   FROM "public"."profiles"
  WHERE (("profiles"."id" = ( SELECT "auth"."uid"() AS "uid")) AND ("profiles"."is_admin" = true)))));



CREATE POLICY "Admins can update faq items" ON "public"."faq_items" FOR UPDATE TO "authenticated" USING ("public"."is_admin"());



CREATE POLICY "Admins can update is_correct on any pick" ON "public"."picks" FOR UPDATE USING ((EXISTS ( SELECT 1
   FROM "public"."profiles"
  WHERE (("profiles"."id" = ( SELECT "auth"."uid"() AS "uid")) AND ("profiles"."is_admin" = true))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."profiles"
  WHERE (("profiles"."id" = ( SELECT "auth"."uid"() AS "uid")) AND ("profiles"."is_admin" = true)))));



CREATE POLICY "Admins can update site content" ON "public"."site_content" FOR UPDATE TO "authenticated" USING ("public"."is_admin"());



CREATE POLICY "Admins can update tournaments" ON "public"."tournaments" FOR UPDATE USING ((EXISTS ( SELECT 1
   FROM "public"."profiles"
  WHERE (("profiles"."id" = "auth"."uid"()) AND ("profiles"."is_admin" = true)))));



CREATE POLICY "Admins can view feedback" ON "public"."feedback" FOR SELECT USING ("public"."is_admin"());



CREATE POLICY "Anyone can read faq items" ON "public"."faq_items" FOR SELECT USING (true);



CREATE POLICY "Anyone can read site content" ON "public"."site_content" FOR SELECT USING (true);



CREATE POLICY "Anyone can submit feedback" ON "public"."feedback" FOR INSERT WITH CHECK (true);



CREATE POLICY "Anyone can view active tournaments" ON "public"."tournaments" FOR SELECT USING (("is_active" = true));



CREATE POLICY "Anyone can view picks from public brackets" ON "public"."picks" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "public"."brackets"
  WHERE (("brackets"."id" = "picks"."bracket_id") AND ("brackets"."is_public" = true)))));



CREATE POLICY "Anyone can view players" ON "public"."players" FOR SELECT USING (true);



CREATE POLICY "Anyone can view profiles" ON "public"."profiles" FOR SELECT USING (true);



CREATE POLICY "Anyone can view public brackets" ON "public"."brackets" FOR SELECT USING (("is_public" = true));



CREATE POLICY "Anyone can view results" ON "public"."results" FOR SELECT USING (true);



CREATE POLICY "Anyone can view seeding logs" ON "public"."seeding_change_log" FOR SELECT USING (true);



CREATE POLICY "Users can create brackets before lock" ON "public"."brackets" FOR INSERT WITH CHECK ((("user_id" = ( SELECT "auth"."uid"() AS "uid")) AND (NOT (EXISTS ( SELECT 1
   FROM "public"."results"
  WHERE ("results"."tournament_id" = "brackets"."tournament_id"))))));



CREATE POLICY "Users can create picks before lock" ON "public"."picks" FOR INSERT WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."brackets"
  WHERE (("brackets"."id" = "picks"."bracket_id") AND ("brackets"."user_id" = ( SELECT "auth"."uid"() AS "uid")) AND (NOT (EXISTS ( SELECT 1
           FROM "public"."results"
          WHERE ("results"."tournament_id" = "brackets"."tournament_id"))))))));



CREATE POLICY "Users can delete own brackets before lock" ON "public"."brackets" FOR DELETE USING ((("user_id" = ( SELECT "auth"."uid"() AS "uid")) AND (NOT (EXISTS ( SELECT 1
   FROM "public"."results"
  WHERE ("results"."tournament_id" = "brackets"."tournament_id"))))));



CREATE POLICY "Users can delete picks before lock" ON "public"."picks" FOR DELETE USING ((EXISTS ( SELECT 1
   FROM "public"."brackets"
  WHERE (("brackets"."id" = "picks"."bracket_id") AND ("brackets"."user_id" = ( SELECT "auth"."uid"() AS "uid")) AND (NOT (EXISTS ( SELECT 1
           FROM "public"."results"
          WHERE ("results"."tournament_id" = "brackets"."tournament_id"))))))));



CREATE POLICY "Users can update own brackets" ON "public"."brackets" FOR UPDATE USING (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Users can update picks before lock" ON "public"."picks" FOR UPDATE USING ((EXISTS ( SELECT 1
   FROM "public"."brackets"
  WHERE (("brackets"."id" = "picks"."bracket_id") AND ("brackets"."user_id" = ( SELECT "auth"."uid"() AS "uid")) AND (NOT (EXISTS ( SELECT 1
           FROM "public"."results"
          WHERE ("results"."tournament_id" = "brackets"."tournament_id"))))))));



CREATE POLICY "Users can update their own profile" ON "public"."profiles" FOR UPDATE USING (("id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Users can view their own brackets" ON "public"."brackets" FOR SELECT USING (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Users can view their own picks" ON "public"."picks" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "public"."brackets"
  WHERE (("brackets"."id" = "picks"."bracket_id") AND ("brackets"."user_id" = ( SELECT "auth"."uid"() AS "uid"))))));



ALTER TABLE "public"."brackets" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."faq_items" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."feedback" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."picks" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."players" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."profiles" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."results" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."seeding_change_log" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."site_content" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."tournaments" ENABLE ROW LEVEL SECURITY;


GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";



GRANT ALL ON FUNCTION "public"."guard_bracket_columns"() TO "anon";
GRANT ALL ON FUNCTION "public"."guard_bracket_columns"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."guard_bracket_columns"() TO "service_role";



GRANT ALL ON FUNCTION "public"."guard_pick_columns"() TO "anon";
GRANT ALL ON FUNCTION "public"."guard_pick_columns"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."guard_pick_columns"() TO "service_role";



GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "anon";
GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "service_role";



GRANT ALL ON FUNCTION "public"."handle_updated_at"() TO "anon";
GRANT ALL ON FUNCTION "public"."handle_updated_at"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."handle_updated_at"() TO "service_role";



GRANT ALL ON FUNCTION "public"."is_admin"() TO "anon";
GRANT ALL ON FUNCTION "public"."is_admin"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_admin"() TO "service_role";



GRANT ALL ON FUNCTION "public"."protect_bracket_predictions"() TO "anon";
GRANT ALL ON FUNCTION "public"."protect_bracket_predictions"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."protect_bracket_predictions"() TO "service_role";



GRANT ALL ON TABLE "public"."brackets" TO "anon";
GRANT ALL ON TABLE "public"."brackets" TO "authenticated";
GRANT ALL ON TABLE "public"."brackets" TO "service_role";



GRANT ALL ON TABLE "public"."faq_items" TO "anon";
GRANT ALL ON TABLE "public"."faq_items" TO "authenticated";
GRANT ALL ON TABLE "public"."faq_items" TO "service_role";



GRANT ALL ON TABLE "public"."feedback" TO "anon";
GRANT ALL ON TABLE "public"."feedback" TO "authenticated";
GRANT ALL ON TABLE "public"."feedback" TO "service_role";



GRANT ALL ON TABLE "public"."picks" TO "anon";
GRANT ALL ON TABLE "public"."picks" TO "authenticated";
GRANT ALL ON TABLE "public"."picks" TO "service_role";



GRANT ALL ON TABLE "public"."players" TO "anon";
GRANT ALL ON TABLE "public"."players" TO "authenticated";
GRANT ALL ON TABLE "public"."players" TO "service_role";



GRANT REFERENCES,DELETE,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."profiles" TO "anon";
GRANT REFERENCES,DELETE,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."profiles" TO "authenticated";
GRANT ALL ON TABLE "public"."profiles" TO "service_role";



GRANT SELECT("id") ON TABLE "public"."profiles" TO "anon";
GRANT SELECT("id") ON TABLE "public"."profiles" TO "authenticated";



GRANT SELECT("display_name") ON TABLE "public"."profiles" TO "anon";
GRANT SELECT("display_name"),UPDATE("display_name") ON TABLE "public"."profiles" TO "authenticated";



GRANT SELECT("is_admin") ON TABLE "public"."profiles" TO "authenticated";



GRANT SELECT("created_at") ON TABLE "public"."profiles" TO "anon";
GRANT SELECT("created_at") ON TABLE "public"."profiles" TO "authenticated";



GRANT SELECT("updated_at") ON TABLE "public"."profiles" TO "anon";
GRANT SELECT("updated_at") ON TABLE "public"."profiles" TO "authenticated";



GRANT ALL ON TABLE "public"."results" TO "anon";
GRANT ALL ON TABLE "public"."results" TO "authenticated";
GRANT ALL ON TABLE "public"."results" TO "service_role";



GRANT ALL ON TABLE "public"."seeding_change_log" TO "anon";
GRANT ALL ON TABLE "public"."seeding_change_log" TO "authenticated";
GRANT ALL ON TABLE "public"."seeding_change_log" TO "service_role";



GRANT ALL ON TABLE "public"."site_content" TO "anon";
GRANT ALL ON TABLE "public"."site_content" TO "authenticated";
GRANT ALL ON TABLE "public"."site_content" TO "service_role";



GRANT ALL ON TABLE "public"."tournaments" TO "anon";
GRANT ALL ON TABLE "public"."tournaments" TO "authenticated";
GRANT ALL ON TABLE "public"."tournaments" TO "service_role";



ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";







