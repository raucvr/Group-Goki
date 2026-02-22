import path from "node:path";
import { describe, expect, it } from "vitest";
import { formatCliCommand } from "./command-format.js";
import { applyCliProfileEnv, parseCliProfileArgs } from "./profile.js";

describe("parseCliProfileArgs", () => {
  it("leaves gateway --dev for subcommands", () => {
    const res = parseCliProfileArgs([
      "node",
      "groupgoki",
      "gateway",
      "--dev",
      "--allow-unconfigured",
    ]);
    if (!res.ok) {
      throw new Error(res.error);
    }
    expect(res.profile).toBeNull();
    expect(res.argv).toEqual(["node", "groupgoki", "gateway", "--dev", "--allow-unconfigured"]);
  });

  it("still accepts global --dev before subcommand", () => {
    const res = parseCliProfileArgs(["node", "groupgoki", "--dev", "gateway"]);
    if (!res.ok) {
      throw new Error(res.error);
    }
    expect(res.profile).toBe("dev");
    expect(res.argv).toEqual(["node", "groupgoki", "gateway"]);
  });

  it("parses --profile value and strips it", () => {
    const res = parseCliProfileArgs(["node", "groupgoki", "--profile", "work", "status"]);
    if (!res.ok) {
      throw new Error(res.error);
    }
    expect(res.profile).toBe("work");
    expect(res.argv).toEqual(["node", "groupgoki", "status"]);
  });

  it("rejects missing profile value", () => {
    const res = parseCliProfileArgs(["node", "groupgoki", "--profile"]);
    expect(res.ok).toBe(false);
  });

  it.each([
    ["--dev first", ["node", "groupgoki", "--dev", "--profile", "work", "status"]],
    ["--profile first", ["node", "groupgoki", "--profile", "work", "--dev", "status"]],
  ])("rejects combining --dev with --profile (%s)", (_name, argv) => {
    const res = parseCliProfileArgs(argv);
    expect(res.ok).toBe(false);
  });
});

describe("applyCliProfileEnv", () => {
  it("fills env defaults for dev profile", () => {
    const env: Record<string, string | undefined> = {};
    applyCliProfileEnv({
      profile: "dev",
      env,
      homedir: () => "/home/peter",
    });
    const expectedStateDir = path.join(path.resolve("/home/peter"), ".groupgoki-dev");
    expect(env.GROUPGOKI_PROFILE).toBe("dev");
    expect(env.GROUPGOKI_STATE_DIR).toBe(expectedStateDir);
    expect(env.GROUPGOKI_CONFIG_PATH).toBe(path.join(expectedStateDir, "groupgoki.json"));
    expect(env.GROUPGOKI_GATEWAY_PORT).toBe("19001");
  });

  it("does not override explicit env values", () => {
    const env: Record<string, string | undefined> = {
      GROUPGOKI_STATE_DIR: "/custom",
      GROUPGOKI_GATEWAY_PORT: "19099",
    };
    applyCliProfileEnv({
      profile: "dev",
      env,
      homedir: () => "/home/peter",
    });
    expect(env.GROUPGOKI_STATE_DIR).toBe("/custom");
    expect(env.GROUPGOKI_GATEWAY_PORT).toBe("19099");
    expect(env.GROUPGOKI_CONFIG_PATH).toBe(path.join("/custom", "groupgoki.json"));
  });

  it("uses GROUPGOKI_HOME when deriving profile state dir", () => {
    const env: Record<string, string | undefined> = {
      GROUPGOKI_HOME: "/srv/groupgoki-home",
      HOME: "/home/other",
    };
    applyCliProfileEnv({
      profile: "work",
      env,
      homedir: () => "/home/fallback",
    });

    const resolvedHome = path.resolve("/srv/groupgoki-home");
    expect(env.GROUPGOKI_STATE_DIR).toBe(path.join(resolvedHome, ".groupgoki-work"));
    expect(env.GROUPGOKI_CONFIG_PATH).toBe(
      path.join(resolvedHome, ".groupgoki-work", "groupgoki.json"),
    );
  });
});

describe("formatCliCommand", () => {
  it.each([
    {
      name: "no profile is set",
      cmd: "groupgoki doctor --fix",
      env: {},
      expected: "groupgoki doctor --fix",
    },
    {
      name: "profile is default",
      cmd: "groupgoki doctor --fix",
      env: { GROUPGOKI_PROFILE: "default" },
      expected: "groupgoki doctor --fix",
    },
    {
      name: "profile is Default (case-insensitive)",
      cmd: "groupgoki doctor --fix",
      env: { GROUPGOKI_PROFILE: "Default" },
      expected: "groupgoki doctor --fix",
    },
    {
      name: "profile is invalid",
      cmd: "groupgoki doctor --fix",
      env: { GROUPGOKI_PROFILE: "bad profile" },
      expected: "groupgoki doctor --fix",
    },
    {
      name: "--profile is already present",
      cmd: "groupgoki --profile work doctor --fix",
      env: { GROUPGOKI_PROFILE: "work" },
      expected: "groupgoki --profile work doctor --fix",
    },
    {
      name: "--dev is already present",
      cmd: "groupgoki --dev doctor",
      env: { GROUPGOKI_PROFILE: "dev" },
      expected: "groupgoki --dev doctor",
    },
  ])("returns command unchanged when $name", ({ cmd, env, expected }) => {
    expect(formatCliCommand(cmd, env)).toBe(expected);
  });

  it("inserts --profile flag when profile is set", () => {
    expect(formatCliCommand("groupgoki doctor --fix", { GROUPGOKI_PROFILE: "work" })).toBe(
      "groupgoki --profile work doctor --fix",
    );
  });

  it("trims whitespace from profile", () => {
    expect(formatCliCommand("groupgoki doctor --fix", { GROUPGOKI_PROFILE: "  jbgroupgoki  " })).toBe(
      "groupgoki --profile jbgroupgoki doctor --fix",
    );
  });

  it("handles command with no args after groupgoki", () => {
    expect(formatCliCommand("groupgoki", { GROUPGOKI_PROFILE: "test" })).toBe(
      "groupgoki --profile test",
    );
  });

  it("handles pnpm wrapper", () => {
    expect(formatCliCommand("pnpm groupgoki doctor", { GROUPGOKI_PROFILE: "work" })).toBe(
      "pnpm groupgoki --profile work doctor",
    );
  });
});
