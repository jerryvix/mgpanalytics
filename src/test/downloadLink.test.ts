import { beforeEach, describe, expect, it } from "vitest";
import { APP_STORE_URL, resetStoreCheck, resolveDownload } from "../../api/share.js";

const apple = (resultCount: number) => async () => new Response(JSON.stringify({ resultCount, results: [] }), { status: 200 });

describe("the download link switches to the App Store by itself (D-138)", () => {
  beforeEach(() => resetStoreCheck());

  it("stays on the web app while Apple doesn't list MGP", async () => {
    expect(await resolveDownload({ fetcher: apple(0), now: 1e12 })).toBe("");
  });

  it("opens the App Store once Apple lists MGP", async () => {
    expect(await resolveDownload({ fetcher: apple(1), now: 1e12 })).toBe(APP_STORE_URL);
    expect(APP_STORE_URL).toBe("https://apps.apple.com/app/id6838568637");
  });

  it("asks Apple at most every 10 minutes", async () => {
    let calls = 0;
    const counting = async () => { calls++; return new Response(JSON.stringify({ resultCount: 0 }), { status: 200 }); };
    await resolveDownload({ fetcher: counting, now: 1e12 });
    await resolveDownload({ fetcher: counting, now: 1e12 + 5 * 60e3 });
    expect(calls).toBe(1);
    expect(await resolveDownload({ fetcher: apple(1), now: 1e12 + 11 * 60e3 })).toBe(APP_STORE_URL);
  });

  it("keeps the last answer when Apple doesn't answer", async () => {
    await resolveDownload({ fetcher: apple(1), now: 1e12 });
    const down = async () => { throw new Error("timeout"); };
    expect(await resolveDownload({ fetcher: down, now: 1e12 + 11 * 60e3 })).toBe(APP_STORE_URL);
    resetStoreCheck();
    expect(await resolveDownload({ fetcher: down, now: 1e12 })).toBe("");
  });
});
