import { createFileRoute, redirect } from "@tanstack/react-router";

// The map is the whole app; / only forwards to it (the map route sends signed-out visitors to /auth).
export const Route = createFileRoute("/")({
  beforeLoad: () => {
    throw redirect({ to: "/map" });
  },
});
