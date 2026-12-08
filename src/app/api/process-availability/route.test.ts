import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const single = vi.fn();
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    from: () => ({
      select: () => ({ eq: () => ({ single }) }),
      update: () => ({ eq: async () => ({ error: null }) }),
      insert: async () => ({ error: null }),
    }),
  }),
}));
vi.mock("@/lib/gemini", () => ({ geminiExtractConstraints: vi.fn(async () => ({ ok: true })) }));

import { POST } from "./route";
import { INTERNAL_SIGNATURE_HEADER, signInternalBody } from "@/lib/internal-auth";

const URL = "http://localhost/api/process-availability";
const post = (body?: string, headers: Record<string, string> = {}) =>
  POST(new NextRequest(URL, { method: "POST", body, headers }));
const signed = (body: string) => post(body, { [INTERNAL_SIGNATURE_HEADER]: signInternalBody(body) });

beforeEach(() => {
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role-key";
  delete process.env.INTERNAL_API_SECRET;
  single.mockReset();
});

describe("POST /api/process-availability", () => {
  it("未認証・本文なしは 401", async () => {
    expect((await post()).status).toBe(401);
  });

  it("未認証で {} を送っても 401", async () => {
    expect((await post("{}")).status).toBe(401);
  });

  it("署名が不一致なら 401", async () => {
    expect((await post('{"availabilityId":"a"}', { [INTERNAL_SIGNATURE_HEADER]: "deadbeef" })).status).toBe(401);
  });

  it("署名付きでも壊れた JSON は 400", async () => {
    expect((await signed("{not json")).status).toBe(400);
  });

  it("署名付きで本文が空は 400", async () => {
    expect((await signed("")).status).toBe(400);
  });

  it("署名付きで availabilityId なしは 400", async () => {
    expect((await signed("{}")).status).toBe(400);
    expect((await signed("null")).status).toBe(400);
  });

  it("署名付きの正常リクエストは処理される", async () => {
    single
      .mockResolvedValueOnce({
        data: { raw_text: "x", interview_id: "i1", interviews: { user_id: "u1", title: "t" } },
        error: null,
      })
      .mockResolvedValueOnce({ data: null, error: null });
    const res = await signed('{"availabilityId":"a1"}');
    expect(res.status).toBe(200);
  });
});
