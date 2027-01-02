/** "Share with a Friend" in the header menu, where the browser has no share sheet of its own. */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: null, loading: false, signOut: vi.fn() }) }));
vi.mock("@/integrations/supabase/client", () => {
  const q: unknown = new Proxy(() => q, {
    get: (_, p) => (p === "then" ? (res: (v: unknown) => unknown) => Promise.resolve({ data: [], count: 0, error: null }).then(res) : q),
    apply: () => q,
  });
  return { supabase: q };
});
vi.mock("@/components/SignInButton", () => ({ default: () => null }));
vi.mock("@/components/AnnouncementsBell", () => ({ default: () => null }));
vi.mock("@/contexts/AudioPlayerContext", () => ({ useAudioPlayer: () => ({ playingSlot: null }) }));
vi.mock("@/lib/trackShare", () => ({ trackShare: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import SiteHeader from "@/components/SiteHeader";

const nativeShare = (fn?: unknown) => Object.defineProperty(navigator, "share", { value: fn, configurable: true });
const writeText = vi.fn(async (_t: string) => {});
const openMenu = async () => {
  render(<MemoryRouter><SiteHeader /></MemoryRouter>);
  fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
  return screen.findByRole("button", { name: "Share with a Friend" });
};

beforeEach(() => {
  writeText.mockClear();
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
});
afterEach(() => nativeShare(undefined));

describe("sharing from the menu", () => {
  it("opens the ways to share and keeps them open long enough to use one", async () => {
    nativeShare(undefined);
    fireEvent.click(await openMenu());
    await new Promise((r) => setTimeout(r, 50));
    fireEvent.click(await screen.findByText("Copy Link"));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(expect.stringContaining("dead-set.org")));
  });

  it("hands the site to the phone's own share sheet where there is one", async () => {
    const share = vi.fn(async (_d: ShareData) => {});
    nativeShare(share);
    fireEvent.click(await openMenu());
    expect(share.mock.calls[0][0].url).toBe("https://dead-set.org");
  });
});
