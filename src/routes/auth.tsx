import { useMutation } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in · Our Map" },
      { name: "description", content: "Sign in with a magic link to open the map you share." },
      { property: "og:title", content: "Sign in · Our Map" },
      { property: "og:description", content: "Sign in with a magic link to open the map you share." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const { t, lang, setLang } = useI18n();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);

  // Arriving from the magic link, or already signed in: go straight to the map.
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) void navigate({ to: "/map", replace: true });
    });
  }, [navigate]);

  const send = useMutation({
    mutationFn: async (address: string) => {
      const { error } = await supabase.auth.signInWithOtp({
        email: address,
        options: { emailRedirectTo: `${window.location.origin}/auth` },
      });
      if (error) throw new Error(error.message);
      return address;
    },
    onSuccess: (address) => setSentTo(address),
  });

  return (
    <main className="paper-dots flex min-h-screen flex-col items-center justify-center bg-background p-4">
      <div className="relative w-full max-w-md rounded-3xl border-2 border-dashed border-border bg-card p-8 shadow-soft">
        <span className="washi" aria-hidden />
        <p className="text-center text-4xl" aria-hidden>
          🗺️
        </p>
        <h1 className="mt-2 text-center font-display text-3xl font-semibold">{t("appName")}</h1>
        <p className="mt-1 text-center text-sm text-muted-foreground">{t("tagline")}</p>

        {sentTo ? (
          <div className="mt-8 text-center">
            <h2 className="font-display text-xl font-semibold">💌 {t("checkInbox")}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{t("checkInboxBody", { email: sentTo })}</p>
            <Button variant="plain" size="plain"
              type="button"
              className="mt-4 text-sm font-semibold underline decoration-dotted underline-offset-4"
              onClick={() => setSentTo(null)}
            >
              {t("useAnotherEmail")}
            </Button>
          </div>
        ) : (
          <form
            className="mt-8 space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (email.trim()) send.mutate(email.trim());
            }}
          >
            <p className="text-sm text-muted-foreground">{t("signInBody")}</p>
            <div className="space-y-1.5">
              <Label htmlFor="email">{t("email")}</Label>
              <Input
                id="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="h-12 rounded-2xl"
              />
            </div>
            {send.error && (
              <p role="alert" className="text-sm text-destructive">
                {send.error.message}
              </p>
            )}
            <Button
              type="submit"
              disabled={send.isPending}
              className="h-12 w-full rounded-full font-display text-base"
            >
              {send.isPending ? t("sending") : t("sendLink")}
            </Button>
          </form>
        )}
      </div>
      <Button variant="plain" size="plain"
        type="button"
        onClick={() => setLang(lang === "en" ? "zh" : "en")}
        className="mt-6 text-sm font-semibold text-muted-foreground underline decoration-dotted underline-offset-4"
      >
        {lang === "en" ? "简体中文" : "English"}
      </Button>
    </main>
  );
}
