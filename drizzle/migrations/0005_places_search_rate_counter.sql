CREATE TABLE public.places_search_limits (user_id uuid PRIMARY KEY, requests timestamptz[] NOT NULL DEFAULT '{}');
GRANT ALL ON public.places_search_limits TO service_role;
ALTER TABLE public.places_search_limits ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION public.consume_places_search_request() RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid(); kept timestamptz[]; instant timestamptz := clock_timestamp();
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.map_members WHERE user_id = uid) THEN RAISE EXCEPTION 'Map membership required' USING ERRCODE = '42501'; END IF;
 INSERT INTO public.places_search_limits(user_id) VALUES(uid) ON CONFLICT DO NOTHING;
 SELECT ARRAY(SELECT t FROM unnest(requests) t WHERE t > instant - interval '60 seconds') INTO kept FROM public.places_search_limits WHERE user_id = uid FOR UPDATE;
 IF cardinality(kept) >= 20 THEN RETURN false; END IF;
 UPDATE public.places_search_limits SET requests = array_append(kept, instant) WHERE user_id = uid;
 RETURN true;
END; $$;
REVOKE ALL ON FUNCTION public.consume_places_search_request() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.consume_places_search_request() TO authenticated;