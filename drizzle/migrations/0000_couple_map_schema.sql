CREATE TABLE public.maps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invite_code text NOT NULL UNIQUE,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.maps TO authenticated;
GRANT ALL ON public.maps TO service_role;
ALTER TABLE public.maps ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.map_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  map_id uuid NOT NULL REFERENCES public.maps(id) ON DELETE CASCADE,
  user_id uuid NOT NULL UNIQUE,
  slot smallint NOT NULL CHECK (slot IN (1, 2)),
  letter text NOT NULL CHECK (letter ~ '^[A-Z]$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (map_id, slot),
  UNIQUE (map_id, letter)
);
GRANT SELECT ON public.map_members TO authenticated;
GRANT UPDATE (letter) ON public.map_members TO authenticated;
GRANT ALL ON public.map_members TO service_role;
ALTER TABLE public.map_members ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_map_member(_map_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.map_members
    WHERE map_id = _map_id AND user_id = auth.uid()
  )
$$;
REVOKE EXECUTE ON FUNCTION public.is_map_member(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_map_member(uuid) TO authenticated, service_role;

CREATE POLICY "Members can view their map" ON public.maps
  FOR SELECT TO authenticated USING (public.is_map_member(id));

CREATE POLICY "Members can view map members" ON public.map_members
  FOR SELECT TO authenticated USING (public.is_map_member(map_id));
CREATE POLICY "Members can update their own letter" ON public.map_members
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE TABLE public.places (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  map_id uuid NOT NULL REFERENCES public.maps(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('city', 'cafe')),
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
  country text,
  country_code text,
  address text CHECK (address IS NULL OR char_length(address) <= 300),
  brand text NOT NULL DEFAULT 'other' CHECK (brand IN ('blue_bottle', 'other')),
  lat double precision NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng double precision NOT NULL CHECK (lng BETWEEN -180 AND 180),
  external_id text,
  archived boolean NOT NULL DEFAULT false,
  created_by uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, map_id)
);
CREATE INDEX places_map_id_idx ON public.places (map_id);
CREATE UNIQUE INDEX places_city_unique ON public.places (map_id, external_id)
  WHERE kind = 'city' AND external_id IS NOT NULL AND NOT archived;
GRANT SELECT, INSERT, UPDATE ON public.places TO authenticated;
GRANT ALL ON public.places TO service_role;
ALTER TABLE public.places ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members can view places" ON public.places
  FOR SELECT TO authenticated USING (public.is_map_member(map_id));
CREATE POLICY "Members can add places" ON public.places
  FOR INSERT TO authenticated
  WITH CHECK (public.is_map_member(map_id) AND created_by = auth.uid());
CREATE POLICY "Members can edit places" ON public.places
  FOR UPDATE TO authenticated
  USING (public.is_map_member(map_id)) WITH CHECK (public.is_map_member(map_id));

CREATE TABLE public.visits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  place_id uuid NOT NULL,
  map_id uuid NOT NULL,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  visited boolean NOT NULL DEFAULT true,
  visited_on date,
  note text CHECK (note IS NULL OR char_length(note) <= 1000),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (place_id, user_id),
  FOREIGN KEY (place_id, map_id) REFERENCES public.places(id, map_id) ON DELETE CASCADE
);
CREATE INDEX visits_map_id_idx ON public.visits (map_id);
GRANT SELECT, INSERT, UPDATE ON public.visits TO authenticated;
GRANT ALL ON public.visits TO service_role;
ALTER TABLE public.visits ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members can view visits" ON public.visits
  FOR SELECT TO authenticated USING (public.is_map_member(map_id));
CREATE POLICY "Members can add their own visits" ON public.visits
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND public.is_map_member(map_id));
CREATE POLICY "Members can edit their own visits" ON public.visits
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid() AND public.is_map_member(map_id))
  WITH CHECK (user_id = auth.uid() AND public.is_map_member(map_id));

CREATE OR REPLACE FUNCTION public.create_map(_letter text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
  _code text;
  _map_id uuid;
  _alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'NOT_SIGNED_IN'; END IF;
  IF upper(_letter) !~ '^[A-Z]$' THEN RAISE EXCEPTION 'INVALID_LETTER'; END IF;
  IF EXISTS (SELECT 1 FROM public.map_members WHERE user_id = _uid) THEN
    RAISE EXCEPTION 'ALREADY_IN_MAP';
  END IF;
  LOOP
    SELECT string_agg(substr(_alphabet, 1 + floor(random() * 32)::int, 1), '')
      INTO _code FROM generate_series(1, 6);
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.maps WHERE invite_code = _code);
  END LOOP;
  INSERT INTO public.maps (invite_code, created_by) VALUES (_code, _uid) RETURNING id INTO _map_id;
  INSERT INTO public.map_members (map_id, user_id, slot, letter) VALUES (_map_id, _uid, 1, upper(_letter));
  RETURN _map_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.join_map(_code text, _letter text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
  _map_id uuid;
  _count int;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'NOT_SIGNED_IN'; END IF;
  IF upper(_letter) !~ '^[A-Z]$' THEN RAISE EXCEPTION 'INVALID_LETTER'; END IF;
  IF EXISTS (SELECT 1 FROM public.map_members WHERE user_id = _uid) THEN
    RAISE EXCEPTION 'ALREADY_IN_MAP';
  END IF;
  SELECT id INTO _map_id FROM public.maps WHERE invite_code = upper(trim(_code)) FOR UPDATE;
  IF _map_id IS NULL THEN RAISE EXCEPTION 'INVALID_CODE'; END IF;
  SELECT count(*) INTO _count FROM public.map_members WHERE map_id = _map_id;
  IF _count >= 2 THEN RAISE EXCEPTION 'MAP_FULL'; END IF;
  IF EXISTS (SELECT 1 FROM public.map_members WHERE map_id = _map_id AND letter = upper(_letter)) THEN
    RAISE EXCEPTION 'LETTER_TAKEN';
  END IF;
  INSERT INTO public.map_members (map_id, user_id, slot, letter)
  VALUES (
    _map_id, _uid,
    CASE WHEN EXISTS (SELECT 1 FROM public.map_members WHERE map_id = _map_id AND slot = 1) THEN 2 ELSE 1 END,
    upper(_letter)
  );
  RETURN _map_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.create_map(text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.join_map(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_map(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.join_map(text, text) TO authenticated;

ALTER PUBLICATION supabase_realtime ADD TABLE public.places;
ALTER PUBLICATION supabase_realtime ADD TABLE public.visits;
ALTER PUBLICATION supabase_realtime ADD TABLE public.map_members;