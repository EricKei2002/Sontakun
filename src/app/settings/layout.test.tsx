import { describe, it, expect, vi, beforeEach } from "vitest";

const getUser = vi.fn();
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser } }),
}));
const redirect = vi.fn((path: string) => {
  throw new Error(`NEXT_REDIRECT:${path}`);
});
vi.mock("next/navigation", () => ({ redirect: (p: string) => redirect(p) }));

import SettingsLayout from "./layout";

beforeEach(() => {
  getUser.mockReset();
  redirect.mockClear();
});

describe("/settings layout", () => {
  it("未ログインなら / へ転送する", async () => {
    getUser.mockResolvedValue({ data: { user: null } });
    await expect(SettingsLayout({ children: "x" })).rejects.toThrow("NEXT_REDIRECT:/");
    expect(redirect).toHaveBeenCalledWith("/");
  });

  it("ログイン済みなら子要素を描画する", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "u1" } } });
    const el = await SettingsLayout({ children: "x" });
    expect(redirect).not.toHaveBeenCalled();
    expect(el).toBeTruthy();
  });
});
