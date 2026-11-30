CREATE TABLE public.brand_stores (
 id text PRIMARY KEY,
 brand text NOT NULL DEFAULT 'blue_bottle' CHECK (brand = 'blue_bottle'),
 name text NOT NULL,
 addr text NOT NULL,
 region text NOT NULL,
 lat double precision NOT NULL CHECK (lat BETWEEN -90 AND 90),
 lng double precision NOT NULL CHECK (lng BETWEEN -180 AND 180),
 confidence text NOT NULL,
 coord_quality text NOT NULL
);
GRANT SELECT ON public.brand_stores TO anon, authenticated;
GRANT ALL ON public.brand_stores TO service_role;
ALTER TABLE public.brand_stores ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read brand catalog" ON public.brand_stores FOR SELECT TO anon, authenticated USING (true);
ALTER TABLE public.places ADD COLUMN brand_store_id text REFERENCES public.brand_stores(id);
CREATE UNIQUE INDEX places_map_brand_store_unique ON public.places(map_id, brand_store_id);
CREATE OR REPLACE FUNCTION public.ensure_brand_store_place(_map_id uuid, _store_id text) RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE result_id uuid;
BEGIN
 IF NOT public.is_map_member(_map_id) THEN RAISE EXCEPTION 'NOT_MAP_MEMBER'; END IF;
 INSERT INTO public.places (map_id, kind, name, address, country, country_code, brand, lat, lng, brand_store_id, created_by)
 SELECT _map_id, 'cafe', name, addr, 'United States', 'US', brand, lat, lng, id, auth.uid() FROM public.brand_stores WHERE id = _store_id
 ON CONFLICT (map_id, brand_store_id) DO NOTHING;
 SELECT id INTO result_id FROM public.places WHERE map_id = _map_id AND brand_store_id = _store_id;
 IF result_id IS NULL THEN RAISE EXCEPTION 'INVALID_STORE'; END IF;
 RETURN result_id;
END; $$;
REVOKE ALL ON FUNCTION public.ensure_brand_store_place(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ensure_brand_store_place(uuid,text) TO authenticated;
INSERT INTO public.brand_stores (id,name,addr,region,lat,lng,confidence,coord_quality) VALUES
('sf-pacific-heights','Pacific Heights','2453 Fillmore St, San Francisco, CA','sf',37.7915,-122.4337,'B_official_blog_list','estimated'),
('sf-mint-plaza','Mint Plaza','66 Mint Plaza, San Francisco, CA','sf',37.7824,-122.4076,'B_official_blog_list','estimated'),
('sf-mission-bay','Mission Bay','1385 4th St, San Francisco, CA','sf',37.7703,-122.3922,'B_official_blog_list','estimated'),
('sf-ferry-building','Ferry Building','1 Ferry Building, Shop 7, San Francisco, CA','sf',37.7956,-122.3937,'C_unverified_may_be_closed','estimated'),
('sf-hayes-valley','Hayes Valley Kiosk','315 Linden St, San Francisco, CA','sf',37.7765,-122.4222,'C_unverified_may_be_closed','estimated'),
('oak-webster','Jack London (Roastery)','300 Webster St, Oakland, CA','sf',37.7955,-122.2767,'C_unverified_may_be_closed','estimated'),
('berkeley-downtown','Downtown Berkeley','2118 University Ave, Berkeley, CA','sf',37.8723,-122.2688,'B_official_blog_list','estimated'),
('paloalto-university','Palo Alto','456 University Ave, Palo Alto, CA','sf',37.4448,-122.1621,'B_official_blog_list','estimated'),
('paloalto-stanford','Stanford','660 Stanford Shopping Center, Palo Alto, CA','sf',37.4439,-122.1717,'B_official_blog_list','estimated'),
('sanmateo-b-street','B Street','201 S B St, San Mateo, CA','sf',37.5639,-122.3237,'B_official_blog_list','estimated'),
('sanmateo-bay-meadows','Bay Meadows','3081 Delaware St, San Mateo, CA','sf',37.5405,-122.2965,'B_official_blog_list','estimated'),
('la-arts-district','Arts District','582 Mateo St, Los Angeles, CA','la',34.0391,-118.2326,'B_third_party_listings','estimated'),
('la-beverly-grove','Beverly Grove','8301 Beverly Blvd, Los Angeles, CA','la',34.0762,-118.3687,'B_official_blog_list','estimated'),
('la-robertson','Robertson Boulevard','116 N Robertson Blvd, Los Angeles, CA','la',34.0742,-118.3846,'B_official_blog_list','estimated'),
('la-fairfax','Fairfax','830 N Fairfax Ave, Los Angeles, CA','la',34.0869,-118.3611,'B_official_blog_list','estimated'),
('la-chapman-court','Chapman Court','555 S Alexandria Ave, Los Angeles, CA','la',34.0636,-118.295,'B_official_blog_list','estimated'),
('la-brentwood','Brentwood Town Center','13050 San Vicente Blvd, Los Angeles, CA','la',34.0527,-118.4694,'B_official_blog_list','estimated'),
('la-century-city','Century City','10250 Santa Monica Blvd, Los Angeles, CA','la',34.0593,-118.4198,'C_unverified_may_be_closed','estimated'),
('la-venice','Venice (Abbot Kinney)','1103 Abbot Kinney Blvd, Venice, CA','la',33.9926,-118.4693,'C_unverified_may_be_closed','estimated'),
('la-playa-vista','Playa Vista','12105 W Waterfront Dr, Los Angeles, CA','la',33.9759,-118.4262,'B_official_blog_list','estimated'),
('la-edgemar','Edgemar','2439 Main St, Santa Monica, CA','la',34.0003,-118.4796,'B_official_blog_list','estimated'),
('la-malibu','Malibu','23401 Civic Center Way, Malibu, CA','la',34.0376,-118.6855,'B_official_blog_list','estimated'),
('la-woodland-hills','Valley Country Market','20929 Ventura Blvd, Woodland Hills, CA','la',34.1716,-118.5951,'B_official_blog_list','estimated'),
('newport-via-lido','Via Lido','3366 Via Lido, Newport Beach, CA','la',33.6075,-117.9268,'B_official_blog_list','estimated'),
('sd-one-paseo','One Paseo','3725 Paseo Pl, San Diego, CA','sd',32.9371,-117.2325,'B_official_blog_list','estimated'),
('nyc-midtown-east','Midtown East','10 E 53rd St, New York, NY','nyc',40.7608,-73.9755,'B_official_blog_list','estimated'),
('nyc-hudson-yards','Hudson Yards','20 Hudson Yards, New York, NY','nyc',40.7536,-74.0006,'B_official_blog_list','estimated'),
('nyc-gramercy','Gramercy Park','257 Park Ave S, New York, NY','nyc',40.7389,-73.9855,'B_official_blog_list','estimated'),
('nyc-walker','The Walker','396 Broadway','nyc',40.7192,-74.0027,'B_official_blog_list','estimated'),
('nyc-wtc','World Trade Center','150 Greenwich St, New York, NY','nyc',40.7116,-74.012,'B_official_blog_list','estimated'),
('nyc-broad-street','Broad Street','22 Broad St, New York, NY','nyc',40.7059,-74.0112,'B_official_blog_list','estimated'),
('nyc-amsterdam','Amsterdam Ave','279 Amsterdam Ave, New York, NY','nyc',40.7799,-73.9805,'B_official_blog_list','estimated'),
('nyc-morningside','Morningside Heights','2901 Broadway, New York, NY','nyc',40.8068,-73.9654,'B_official_blog_list','estimated'),
('bk-williamsburg','Williamsburg','76 N 4th St, Brooklyn, NY','nyc',40.7183,-73.9627,'B_official_blog_list','estimated'),
('bk-dean-street','Dean Street','85 Dean St, Brooklyn, NY','nyc',40.6866,-73.9899,'B_official_blog_list','estimated'),
('bk-park-slope','Park Slope','203 7th Ave, Brooklyn, NY','nyc',40.6692,-73.9806,'B_official_blog_list','estimated'),
('bos-newbury','Newbury Street','163 Newbury St, Boston, MA','bos',42.3516,-71.0757,'B_official_blog_list','estimated'),
('bos-pru','The Pru','800 Boylston St, Boston, MA','bos',42.347,-71.0824,'B_official_blog_list','estimated'),
('cambridge-kendall','Kendall Square','88 Ames St, Cambridge, MA','bos',42.3626,-71.0877,'B_official_blog_list','estimated'),
('chestnut-hill','Chestnut Hill','33 Boylston St, Chestnut Hill, MA','bos',42.3264,-71.1653,'B_official_blog_list','estimated'),
('chi-wolf-point','Wolf Point','313 W Wolf Point Plaza, Chicago, IL','chi',41.8884,-87.6362,'B_official_blog_list','estimated'),
('dc-georgetown','Georgetown','1046 Potomac St NW, Washington, DC','dc',38.9047,-77.0618,'B_official_blog_list','estimated'),
('dc-union-market','Union Market','1250 4th St NE, Washington, DC','dc',38.9082,-77,'B_official_blog_list','estimated'),
('dc-midtown-center','Midtown Center','1100 15th St NW, Washington, DC','dc',38.904,-77.0346,'C_unverified_may_be_closed','estimated'),
('sf-mission-rock','Mission Rock','300 Toni Stone Crossing Ste E, San Francisco, CA 94158','sf',37.7735,-122.3877,'B_scrapehero_aug2026_sample','estimated'),
('oak-piedmont','Piedmont','4001 Piedmont Ave, Oakland, CA 94611','sf',37.8266,-122.2518,'B_scrapehero_aug2026_sample','estimated'),
('santaclara-valley-fair','Valley Fair Kiosk','2855 Stevens Creek Blvd Space 9225, Santa Clara, CA 95050','sf',37.3258,-121.9449,'B_scrapehero_aug2026_sample','estimated'),
('sd-utc','University Town Center','4577 La Jolla Village Dr Ste 1210, San Diego, CA 92122','sd',32.8714,-117.2111,'B_third_party_listings','estimated'),
('sd-downtown','Downtown San Diego','180 Broadway Ste 101, San Diego, CA 92101','sd',32.716,-117.1632,'B_third_party_listings','listing'),
('chi-mag-mile','Magnificent Mile','435 N Michigan Ave Ste 114, Chicago, IL 60611','chi',41.8904,-87.623,'B_third_party_listings','listing'),
('chi-old-orchard','Old Orchard','4999 Old Orchard Center Ste B35, Skokie, IL 60077','chi',42.0603,-87.7603,'B_news_and_scrapehero','estimated'),
('chi-oakbrook','Oakbrook Center','701 Oakbrook Center, Oak Brook, IL 60523','chi',41.8504,-87.9535,'B_scrapehero_aug2026_sample','estimated'),
('lv-uncommons','UnCommons','6815 Tom Rodriguez St Ste 105, Las Vegas, NV 89113','lv',36.0645,-115.2771,'B_third_party_listings','listing'),
('lv-fashion-show','Fashion Show','3200 Las Vegas Blvd S Ste 1095, Las Vegas, NV 89109','lv',36.127,-115.1717,'B_scrapehero_aug2026_sample','estimated'),
('va-tysons','Tysons Corner Center (kiosk)','Tysons Corner Center, McLean, VA 22102','va',38.9187,-77.2217,'B_news_aug2026_kiosk_only','estimated');