-- Non-sensitive single-row heartbeat table so Postgres and Supabase Data API keep-alive checks read and write a real row.
CREATE TABLE "KeepAlive" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "pingedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "KeepAlive_pkey" PRIMARY KEY ("id")
);

INSERT INTO "KeepAlive" ("id", "pingedAt")
VALUES (1, CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;

-- Allow only reading the non-sensitive heartbeat row (id = 1) through the Data API; writes happen only server-side via Prisma.
ALTER TABLE "KeepAlive" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow public read of keepalive row"
    ON "KeepAlive"
    FOR SELECT
    TO anon, authenticated
    USING ("id" = 1);
