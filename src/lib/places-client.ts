import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { enrichCityNames, placesSearch } from "@/lib/places-search.functions";
import { placesCacheKey, type EnrichCityInput, type PlacesError, type PlacesQuery } from "@/lib/places-contract";

export class PlacesServiceError extends Error {
  constructor(public code: PlacesError) { super(code); }
}
export function placesErrorKey(error: unknown) {
  return error instanceof PlacesServiceError && error.code === "rate_limited" ? "placesRateLimited" as const : "placesFailed" as const;
}

export function usePlacesApi(userId: string) {
  const queryClient = useQueryClient();
  const requestSearch = useServerFn(placesSearch);
  const requestEnrichment = useServerFn(enrichCityNames);
  return {
    search: (query: PlacesQuery) => queryClient.fetchQuery({
      queryKey: placesCacheKey(userId, query), staleTime: Infinity, gcTime: Infinity, retry: false,
      queryFn: async () => {
        const reply = await requestSearch({ data: query });
        if (!reply.ok) throw new PlacesServiceError(reply.error);
        if (!("results" in reply)) throw new PlacesServiceError("unavailable");
        return reply.results;
      },
    }),
    enrich: (city: EnrichCityInput) => queryClient.fetchQuery({
      queryKey: ["city-enrichment", userId, city.google_place_id ?? city.name, city.lat, city.lng],
      staleTime: Infinity, gcTime: Infinity, retry: false,
      queryFn: async () => {
        const reply = await requestEnrichment({ data: city });
        if (!reply.ok) throw new PlacesServiceError(reply.error);
        return reply.fields;
      },
    }),
    backfill: async () => {
      const reply = await requestSearch({ data: { backfill: true } });
      if (!reply.ok) throw new PlacesServiceError(reply.error);
      if (!("processed" in reply)) throw new PlacesServiceError("unavailable");
      return reply;
    },
  };
}