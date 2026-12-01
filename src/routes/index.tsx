import { createFileRoute, redirect } from "@tanstack/react-router";

import { APP_DESCRIPTION, APP_NAME, APP_TAGLINE } from "@/lib/brand";

// The map is the whole app; / only forwards to it (the map route sends signed-out visitors to /auth).
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: `${APP_NAME} · ${APP_TAGLINE}` },
      { name: "description", content: APP_DESCRIPTION },
      { property: "og:title", content: `${APP_NAME} · ${APP_TAGLINE}` },
      { property: "og:description", content: APP_DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  beforeLoad: () => {
    throw redirect({ to: "/map" });
  },
});
