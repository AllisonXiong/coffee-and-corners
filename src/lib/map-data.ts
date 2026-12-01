import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { storeIdFromPlace } from "@/lib/brand-stores";
import { findDuplicateCity } from "@/lib/city-selection";

export type MapRow = Tables<"maps">;
export type Member = Tables<"map_members">;
export type Place = Tables<"places">;
export type Visit = Tables<"visits">;
export type MapData = { places: Place[]; visits: Visit[] };

export const brandStoresQuery = () => queryOptions({
  queryKey: ["brand-stores"],
  queryFn: async () => {
    const { data, error } = await supabase.from("brand_stores").select("*").order("id");
    if (error) throw error;
    return data;
  },
  staleTime: 60 * 60_000,
});

async function resolvedPlaceId(mapId: string, placeId: string): Promise<string> {
  const storeId = storeIdFromPlace(placeId);
  if (!storeId) return placeId;
  const { data, error } = await supabase.rpc("ensure_brand_store_place", { _map_id: mapId, _store_id: storeId });
  if (error) throw error;
  if (!data) throw new Error("Store not found");
  return data;
}

export const membershipQuery = (userId: string) =>
  queryOptions({
    queryKey: ["membership", userId],
    queryFn: async (): Promise<{ map: MapRow | null; members: Member[] }> => {
      const mine = await supabase
        .from("map_members")
        .select("map_id")
        .eq("user_id", userId)
        .maybeSingle();
      if (mine.error) throw mine.error;
      if (!mine.data) return { map: null, members: [] };
      const [map, members] = await Promise.all([
        supabase.from("maps").select("*").eq("id", mine.data.map_id).single(),
        supabase.from("map_members").select("*").eq("map_id", mine.data.map_id).order("slot"),
      ]);
      if (map.error) throw map.error;
      if (members.error) throw members.error;
      return { map: map.data, members: members.data };
    },
  });

export const mapDataQuery = (mapId: string) =>
  queryOptions({
    queryKey: ["mapdata", mapId],
    queryFn: async (): Promise<MapData> => {
      const [places, visits] = await Promise.all([
        supabase.from("places").select("*").eq("map_id", mapId),
        supabase.from("visits").select("*").eq("map_id", mapId),
      ]);
      if (places.error) throw places.error;
      if (visits.error) throw visits.error;
      return { places: places.data, visits: visits.data };
    },
  });

/** Keeps the map in sync with the other member's changes. */
export function useMapRealtime(mapId: string | undefined, userId: string) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!mapId) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let subscribedOnce = false;
    const refresh = (key: readonly unknown[]) => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        void queryClient.invalidateQueries({ queryKey: key });
      }, 150);
    };
    const filter = `map_id=eq.${mapId}`;
    const dataKey = ["mapdata", mapId] as const;
    const memberKey = ["membership", userId] as const;

    let channel = supabase.channel(`map-${mapId}-${Math.random().toString(36).slice(2)}`);
    for (const event of ["INSERT", "UPDATE"] as const) {
      channel = channel
        .on("postgres_changes", { event, schema: "public", table: "places", filter }, () =>
          refresh(dataKey),
        )
        .on("postgres_changes", { event, schema: "public", table: "visits", filter }, () =>
          refresh(dataKey),
        )
        .on("postgres_changes", { event, schema: "public", table: "map_members", filter }, () => {
          void queryClient.invalidateQueries({ queryKey: memberKey });
        });
    }
    channel.subscribe((status) => {
      if (status !== "SUBSCRIBED") return;
      // Changes made while disconnected are not replayed, so refetch after a reconnect.
      if (subscribedOnce) {
        refresh(dataKey);
        void queryClient.invalidateQueries({ queryKey: memberKey });
      }
      subscribedOnce = true;
    });

    return () => {
      clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [queryClient, mapId, userId]);
}

export type VisitPatch = { visited: boolean; visited_on?: string | null; note?: string | null };

export function useSetVisit(mapId: string, userId: string) {
  const queryClient = useQueryClient();
  const key = ["mapdata", mapId] as const;
  return useMutation({
    mutationFn: async ({ placeId, patch, details }: { placeId: string; patch: VisitPatch; details?: { google_place_id?: string; maps_url?: string } }) => {
      const actualId = await resolvedPlaceId(mapId, placeId);
      if (details) {
        const update = await supabase.from("places").update({ ...details, archived: false })
          .eq("id", actualId).eq("map_id", mapId);
        if (update.error) throw update.error;
      }
      const { error } = await supabase.from("visits").upsert(
        {
          place_id: actualId,
          map_id: mapId,
          user_id: userId,
          ...patch,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "place_id,user_id" },
      );
      if (error) throw error;
    },
    onMutate: async ({ placeId, patch }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<MapData>(key);
      if (previous) {
        const storeId = storeIdFromPlace(placeId);
        const linkedId = storeId ? previous.places.find((p) => p.brand_store_id === storeId)?.id : undefined;
        const existing = previous.visits.find(
          (v) => (v.place_id === placeId || v.place_id === linkedId) && v.user_id === userId,
        );
        const next: Visit = {
          id: existing?.id ?? `optimistic-${placeId}`,
          place_id: placeId,
          map_id: mapId,
          user_id: userId,
          visited_on: existing?.visited_on ?? null,
          note: existing?.note ?? null,
          updated_at: new Date().toISOString(),
          ...patch,
        };
        queryClient.setQueryData<MapData>(key, {
          places: previous.places,
          visits: [...previous.visits.filter((v) => v !== existing), next],
        });
      }
      return { previous };
    },
    onError: (_error, _input, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
}

export type NewPlace = {
  kind: "city" | "cafe";
  name: string;
  lat: number;
  lng: number;
  country?: string | null;
  country_code?: string | null;
  name_zh?: string | null;
  name_en?: string | null;
  country_zh?: string | null;
  country_en?: string | null;
  address?: string | null;
  brand?: "blue_bottle" | "other";
  external_id?: string | null;
  google_place_id?: string | null;
  maps_url?: string | null;
  confidence?: string | null;
  names_complete?: boolean;
};

export function useAddPlace(mapId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (place: NewPlace): Promise<Place> => {
      if (place.google_place_id) {
        const existing = await supabase.from("places").select("*").eq("map_id", mapId)
          .eq("google_place_id", place.google_place_id).maybeSingle();
        if (existing.error) throw existing.error;
        if (existing.data) {
          const restored = await supabase.from("places").update({ ...place, archived: false })
            .eq("id", existing.data.id).eq("map_id", mapId).select().single();
          if (restored.error) throw restored.error;
          return restored.data;
        }
      }
      if (place.kind === "city") {
        const existing = await supabase.from("places").select("*").eq("map_id", mapId)
          .eq("kind", "city").eq("archived", false);
        if (existing.error) throw existing.error;
        const duplicate = findDuplicateCity(existing.data, place);
        if (duplicate) {
          if (!place.names_complete) return duplicate;
          const updated = await supabase.from("places").update(place).eq("id", duplicate.id)
            .eq("map_id", mapId).select().single();
          if (updated.error) throw updated.error;
          return updated.data;
        }
      }
      const { data, error } = await supabase
        .from("places")
        .insert({ ...place, map_id: mapId })
        .select()
        .single();
      if (error) {
        if (error.code === "23505" && place.google_place_id) {
          const duplicate = await supabase.from("places").select("*").eq("map_id", mapId)
            .eq("google_place_id", place.google_place_id).single();
          if (!duplicate.error) return duplicate.data;
        }
        throw error;
      }
      return data;
    },
    onSuccess: (place) => {
      queryClient.setQueryData<MapData>(["mapdata", mapId], (old) =>
        old
          ? { places: [...old.places.filter((p) => p.id !== place.id), place], visits: old.visits }
          : old,
      );
      return queryClient.invalidateQueries({ queryKey: ["mapdata", mapId] });
    },
  });
}

export function useArchivePlace(mapId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (placeId: string) => {
      const actualId = await resolvedPlaceId(mapId, placeId);
      const { error } = await supabase.from("places").update({ archived: true }).eq("id", actualId).eq("map_id", mapId);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["mapdata", mapId] }),
  });
}
