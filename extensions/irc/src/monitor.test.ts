import { describe, expect, it } from "vitest";
import { resolveIrcInboundTarget } from "./monitor.js";

describe("irc monitor inbound target", () => {
  it("keeps channel target for group messages", () => {
    expect(
      resolveIrcInboundTarget({
        target: "#groupgoki",
        senderNick: "alice",
      }),
    ).toEqual({
      isGroup: true,
      target: "#groupgoki",
      rawTarget: "#groupgoki",
    });
  });

  it("maps DM target to sender nick and preserves raw target", () => {
    expect(
      resolveIrcInboundTarget({
        target: "groupgoki-bot",
        senderNick: "alice",
      }),
    ).toEqual({
      isGroup: false,
      target: "alice",
      rawTarget: "groupgoki-bot",
    });
  });

  it("falls back to raw target when sender nick is empty", () => {
    expect(
      resolveIrcInboundTarget({
        target: "groupgoki-bot",
        senderNick: " ",
      }),
    ).toEqual({
      isGroup: false,
      target: "groupgoki-bot",
      rawTarget: "groupgoki-bot",
    });
  });
});
