ALTER TABLE public.places
  ADD COLUMN name_zh text,
  ADD COLUMN name_en text,
  ADD COLUMN country_zh text,
  ADD COLUMN country_en text;

COMMENT ON COLUMN public.places.name_zh IS 'Simplified Chinese place name; falls back to name_en or name.';
COMMENT ON COLUMN public.places.name_en IS 'English place name; falls back to name_zh or name.';
COMMENT ON COLUMN public.places.country_zh IS 'Simplified Chinese country name; falls back to country_en or country.';
COMMENT ON COLUMN public.places.country_en IS 'English country name; falls back to country_zh or country.';