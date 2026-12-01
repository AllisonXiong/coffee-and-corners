ALTER TABLE public.brand_stores
  ADD COLUMN country_code text NOT NULL DEFAULT 'US',
  ADD COLUMN country text NOT NULL DEFAULT 'United States';

CREATE OR REPLACE FUNCTION public.ensure_brand_store_place(_map_id uuid, _store_id text)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE result_id uuid;
BEGIN
 IF NOT public.is_map_member(_map_id) THEN RAISE EXCEPTION 'NOT_MAP_MEMBER'; END IF;
 INSERT INTO public.places (map_id, kind, name, address, country, country_code, brand, lat, lng, brand_store_id, created_by)
 SELECT _map_id, 'cafe', name, addr, country, country_code, brand, lat, lng, id, auth.uid() FROM public.brand_stores WHERE id = _store_id
 ON CONFLICT (map_id, brand_store_id) DO NOTHING;
 SELECT id INTO result_id FROM public.places WHERE map_id = _map_id AND brand_store_id = _store_id;
 IF result_id IS NULL THEN RAISE EXCEPTION 'INVALID_STORE'; END IF;
 RETURN result_id;
END; $function$;