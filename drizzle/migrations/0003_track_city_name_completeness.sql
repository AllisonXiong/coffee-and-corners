ALTER TABLE public.places
  ADD COLUMN names_complete boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.places.names_complete IS 'False until bilingual city/country names have been backfilled by the future places-search integration.';