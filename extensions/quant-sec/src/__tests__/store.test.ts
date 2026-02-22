import { describe, expect, it } from "vitest";
import { addEntry, getEntry, removeEntry, updateEntry } from "../store.js";
import type { FilingWatchEntry, FilingWatchlist } from "../types.js";

function makeEntry(overrides: Partial<FilingWatchEntry> = {}): FilingWatchEntry {
  return {
    cik: "0000320193",
    ticker: "AAPL",
    companyName: "Apple Inc.",
    filingType: "10-K",
    status: "watching",
    ...overrides,
  };
}

function makeWatchlist(entries: FilingWatchEntry[] = []): FilingWatchlist {
  return {
    version: 1,
    entries,
    updatedAt: "2025-01-01T00:00:00.000Z",
  };
}

describe("store", () => {
  describe("addEntry", () => {
    it("adds an entry to an empty watchlist", () => {
      const wl = makeWatchlist();
      const entry = makeEntry();
      const result = addEntry(wl, entry);

      expect(result.entries).toHaveLength(1);
      expect(result.entries[0]!.ticker).toBe("AAPL");
      expect(result.updatedAt).not.toBe(wl.updatedAt);
    });

    it("preserves existing entries", () => {
      const existing = makeEntry({ ticker: "MSFT", cik: "0000789019", companyName: "Microsoft" });
      const wl = makeWatchlist([existing]);
      const newEntry = makeEntry();
      const result = addEntry(wl, newEntry);

      expect(result.entries).toHaveLength(2);
      expect(result.entries[0]!.ticker).toBe("MSFT");
      expect(result.entries[1]!.ticker).toBe("AAPL");
    });

    it("throws on duplicate ticker", () => {
      const wl = makeWatchlist([makeEntry()]);
      expect(() => addEntry(wl, makeEntry())).toThrow("already on the watchlist");
    });

    it("throws on duplicate ticker (case insensitive)", () => {
      const wl = makeWatchlist([makeEntry()]);
      expect(() => addEntry(wl, makeEntry({ ticker: "aapl" }))).toThrow("already on the watchlist");
    });

    it("returns a new object (immutability)", () => {
      const wl = makeWatchlist();
      const result = addEntry(wl, makeEntry());
      expect(result).not.toBe(wl);
      expect(result.entries).not.toBe(wl.entries);
    });
  });

  describe("removeEntry", () => {
    it("removes an existing entry", () => {
      const wl = makeWatchlist([makeEntry()]);
      const result = removeEntry(wl, "AAPL");
      expect(result.entries).toHaveLength(0);
    });

    it("removes case-insensitively", () => {
      const wl = makeWatchlist([makeEntry()]);
      const result = removeEntry(wl, "aapl");
      expect(result.entries).toHaveLength(0);
    });

    it("does not throw on missing ticker", () => {
      const wl = makeWatchlist([makeEntry()]);
      const result = removeEntry(wl, "MSFT");
      expect(result.entries).toHaveLength(1);
    });

    it("returns a new object", () => {
      const wl = makeWatchlist([makeEntry()]);
      const result = removeEntry(wl, "AAPL");
      expect(result).not.toBe(wl);
    });
  });

  describe("updateEntry", () => {
    it("updates fields immutably", () => {
      const wl = makeWatchlist([makeEntry()]);
      const result = updateEntry(wl, "AAPL", { status: "pre-filing" });

      expect(result.entries[0]!.status).toBe("pre-filing");
      expect(wl.entries[0]!.status).toBe("watching"); // original unchanged
    });

    it("throws on missing ticker", () => {
      const wl = makeWatchlist([makeEntry()]);
      expect(() => updateEntry(wl, "MSFT", { status: "pre-filing" })).toThrow("not found");
    });

    it("handles case-insensitive ticker match", () => {
      const wl = makeWatchlist([makeEntry()]);
      const result = updateEntry(wl, "aapl", { expectedDate: "2025-10-30" });
      expect(result.entries[0]!.expectedDate).toBe("2025-10-30");
    });
  });

  describe("getEntry", () => {
    it("returns entry by ticker", () => {
      const wl = makeWatchlist([makeEntry()]);
      const entry = getEntry(wl, "AAPL");
      expect(entry).toBeDefined();
      expect(entry!.cik).toBe("0000320193");
    });

    it("returns undefined for missing ticker", () => {
      const wl = makeWatchlist([makeEntry()]);
      expect(getEntry(wl, "MSFT")).toBeUndefined();
    });

    it("matches case-insensitively", () => {
      const wl = makeWatchlist([makeEntry()]);
      expect(getEntry(wl, "aapl")).toBeDefined();
    });
  });
});
