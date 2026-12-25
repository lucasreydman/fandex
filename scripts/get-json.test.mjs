import { createServer } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getJson } from "./get-json.mjs";

let calls = 0;
const server = createServer(() => { calls++; }); // takes the call, never answers
beforeAll(() => new Promise((r) => server.listen(0, "127.0.0.1", r)));
afterAll(() => { server.closeAllConnections(); server.close(); });

describe("a feed that never answers", () => {
  it("is given up on for the rest of the run", async () => {
    const url = `http://127.0.0.1:${server.address().port}/a`;
    const ask = () => getJson(url, 5, { timeout: 40 });
    await expect(ask()).rejects.toThrow("does not answer in time");
    expect(calls).toBe(3);
    const before = Date.now();
    for (let i = 0; i < 10; i++) await expect(ask()).rejects.toThrow("does not answer in time");
    expect(calls).toBe(3);
    expect(Date.now() - before).toBeLessThan(500);
  }, 15000);
});
