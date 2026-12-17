import { afterEach, describe, expect, it, vi } from "vitest";

const upsertMock = vi.fn();
const countMock = vi.fn();

vi.mock("@/lib/db", () => ({
  db: {
    keepAlive: { upsert: upsertMock },
    student: { count: countMock },
  },
}));

describe("GET /api/health", () => {
  const origEnv = { ...process.env };
  const origFetch = globalThis.fetch;

  afterEach(() => {
    process.env = { ...origEnv };
    globalThis.fetch = origFetch;
    vi.clearAllMocks();
  });

  it("rejects missing or invalid CRON_SECRET", async () => {
    process.env.CRON_SECRET = "test-secret";
    const { GET } = await import("./route");

    const res = await GET(new Request("https://aalopp.vercel.app/api/health"));
    expect(res.status).toBe(401);
    expect(upsertMock).not.toHaveBeenCalled();
  });

  it("upserts KeepAlive, reads Student count, and verifies a non-empty Data API row", async () => {
    process.env.CRON_SECRET = "test-secret";
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test";

    upsertMock.mockResolvedValue({ id: 1, pingedAt: new Date("2026-12-17T14:00:00.000Z") });
    countMock.mockResolvedValue(1);
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify([{ id: 1, pingedAt: "2026-12-17T14:00:00.000Z" }]), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ name: "GoTrue" }), { status: 200 }));
    globalThis.fetch = fetchMock as typeof fetch;

    const { GET } = await import("./route");
    const res = await GET(
      new Request("https://aalopp.vercel.app/api/health", {
        headers: { authorization: "Bearer test-secret" },
      }),
    );

    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; pingedAt: string };
    expect(body.ok).toBe(true);
    expect(body.pingedAt).toBe("2026-12-17T14:00:00.000Z");
    expect(upsertMock).toHaveBeenCalledTimes(1);
    expect(countMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "https://example.supabase.co/rest/v1/KeepAlive?select=id,pingedAt&id=eq.1",
      expect.objectContaining({ headers: { apikey: "sb_publishable_test" }, cache: "no-store" }),
    );
  });

  it("returns 502 if the Data API returns no KeepAlive rows", async () => {
    process.env.CRON_SECRET = "test-secret";
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test";

    upsertMock.mockResolvedValue({ id: 1, pingedAt: new Date() });
    countMock.mockResolvedValue(1);
    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response("[]", { status: 200 })) as typeof fetch;

    const { GET } = await import("./route");
    const res = await GET(
      new Request("https://aalopp.vercel.app/api/health", {
        headers: { authorization: "Bearer test-secret" },
      }),
    );
    expect(res.status).toBe(502);
  });
});
