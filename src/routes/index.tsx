import { createFileRoute, redirect } from "@tanstack/react-router";

// The map is the whole app; / only forwards to it (the map route sends signed-out visitors to /auth).
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Our Map · A map for two" },
      { name: "description", content: "Your shared world check-in map for cafés and cities." },
      { property: "og:title", content: "Our Map · A map for two" },
      { property: "og:description", content: "Your shared world check-in map for cafés and cities." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  beforeLoad: () => {
    throw redirect({ to: "/map" });
  },
});
