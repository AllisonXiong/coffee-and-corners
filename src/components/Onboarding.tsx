import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useI18n, type I18nKey } from "@/lib/i18n";

export function rpcErrorKey(message: string): I18nKey {
  if (message.includes("INVALID_CODE")) return "errInvalidCode";
  if (message.includes("MAP_FULL")) return "errMapFull";
  if (message.includes("LETTER_TAKEN") || message.includes("map_members_map_id_letter_key"))
    return "errLetterTaken";
  if (message.includes("INVALID_LETTER") || message.includes("letter_check"))
    return "errInvalidLetter";
  return "errGeneric";
}

export function Onboarding({ userId }: { userId: string }) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<"create" | "join">("create");
  const [letter, setLetter] = useState("");
  const [code, setCode] = useState("");

  const submit = useMutation({
    mutationFn: async () => {
      const result =
        mode === "create"
          ? await supabase.rpc("create_map", { _letter: letter })
          : await supabase.rpc("join_map", { _code: code, _letter: letter });
      if (result.error) throw new Error(result.error.message);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["membership", userId] }),
  });

  const valid = /^[A-Za-z]$/.test(letter) && (mode === "create" || code.trim().length === 6);

  return (
    <main className="paper-dots flex min-h-screen items-center justify-center bg-background p-4">
      <div className="relative w-full max-w-md rounded-3xl border-2 border-dashed border-border bg-card p-8 shadow-soft">
        <span className="washi" aria-hidden />
        <h1 className="text-center font-display text-3xl font-semibold">{t("appName")}</h1>
        <p className="mt-1 text-center text-sm text-muted-foreground">{t("tagline")}</p>
        <h2 className="mt-6 text-center font-display text-xl font-semibold">{t("startTitle")}</h2>
        <p className="mt-2 text-center text-sm text-muted-foreground">{t("startBody")}</p>

        <div className="mt-6 grid grid-cols-2 gap-1 rounded-full bg-secondary p-1 text-sm font-semibold">
          {(["create", "join"] as const).map((m) => (
            <Button variant="plain" size="plain"
              key={m}
              type="button"
              onClick={() => {
                setMode(m);
                submit.reset();
              }}
              aria-pressed={mode === m}
              className={`rounded-full px-3 py-2 transition-colors ${
                mode === m ? "bg-card shadow-soft" : "text-muted-foreground"
              }`}
            >
              {t(m === "create" ? "createMap" : "joinMap")}
            </Button>
          ))}
        </div>

        <form
          className="mt-6 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid) submit.mutate();
          }}
        >
          {mode === "join" && (
            <div className="space-y-1.5">
              <Label htmlFor="invite-code">{t("inviteCode")}</Label>
              <Input
                id="invite-code"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase().slice(0, 6))}
                placeholder={t("codePlaceholder")}
                autoComplete="off"
                className="h-12 rounded-2xl text-center font-display text-xl tracking-[0.4em]"
              />
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="letter">{t("pickLetter")}</Label>
            <Input
              id="letter"
              value={letter}
              onChange={(e) => setLetter(e.target.value.replace(/[^A-Za-z]/g, "").slice(-1).toUpperCase())}
              placeholder="O"
              autoComplete="off"
              className="h-14 w-20 rounded-2xl text-center font-display text-2xl"
            />
          </div>
          {submit.error && (
            <p role="alert" className="text-sm text-destructive">
              {t(rpcErrorKey(submit.error.message))}
            </p>
          )}
          <Button
            type="submit"
            disabled={!valid || submit.isPending}
            className="h-12 w-full rounded-full font-display text-base"
          >
            {t(mode === "create" ? "create" : "join")}
          </Button>
        </form>
      </div>
    </main>
  );
}
