import { act, cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { I18nProvider, useI18n } from "@/lib/i18n";

const auth = vi.hoisted(() => ({ getSession: vi.fn(), updateUser: vi.fn(), onAuthStateChange: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth } }));
let controller: ReturnType<typeof useI18n> | undefined;
function Probe() { controller = useI18n(); return null; }
function mount() { render(<I18nProvider><Probe /></I18nProvider>); }

beforeEach(() => {
  window.localStorage.clear();
  controller = undefined;
  auth.getSession.mockResolvedValue({ data: { session: null } });
  auth.updateUser.mockResolvedValue({ error: null });
  auth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("global language preference", () => {
  it("handles restored accounts whose profile metadata is null", async () => {
    auth.getSession.mockResolvedValue({ data: { session: { user: { id: "owner", user_metadata: null } } } });
    mount();
    await waitFor(() => expect(auth.updateUser).toHaveBeenCalledWith({ data: { language: "en" } }));
    expect(controller?.lang).toBe("en");
  });
  it("defaults to English on a new device", async () => {
    mount();
    await waitFor(() => expect(controller?.lang).toBe("en"));
  });
  it("restores localStorage when signed out", async () => {
    window.localStorage.setItem("our-map-lang", "zh");
    mount();
    await waitFor(() => expect(controller?.lang).toBe("zh"));
  });
  it("restores account language ahead of a different device preference", async () => {
    window.localStorage.setItem("our-map-lang", "en");
    auth.getSession.mockResolvedValue({ data: { session: { user: { id: "owner", user_metadata: { language: "zh" } } } } });
    mount();
    await waitFor(() => expect(controller?.lang).toBe("zh"));
    expect(window.localStorage.getItem("our-map-lang")).toBe("zh");
  });
  it("saves a selected language on the device and in the user profile", async () => {
    auth.getSession.mockResolvedValue({ data: { session: { user: { id: "owner", user_metadata: { language: "en" } } } } });
    mount();
    await waitFor(() => expect(auth.getSession).toHaveBeenCalled());
    await act(async () => { controller?.setLang("zh"); });
    await waitFor(() => expect(auth.updateUser).toHaveBeenCalledWith({ data: { language: "zh" } }));
    expect(window.localStorage.getItem("our-map-lang")).toBe("zh");
    expect(controller?.lang).toBe("zh");
  });
  it("keeps the local preference and exposes a failure if account saving fails", async () => {
    auth.getSession.mockResolvedValue({ data: { session: { user: { id: "owner", user_metadata: { language: "en" } } } } });
    auth.updateUser.mockResolvedValue({ error: { message: "offline" } });
    mount();
    await waitFor(() => expect(auth.getSession).toHaveBeenCalled());
    await act(async () => { controller?.setLang("zh"); });
    await waitFor(() => expect(controller?.languageError).toBe(true));
    expect(window.localStorage.getItem("our-map-lang")).toBe("zh");
  });
});