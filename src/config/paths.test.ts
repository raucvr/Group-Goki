import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  resolveDefaultConfigCandidates,
  resolveConfigPathCandidate,
  resolveConfigPath,
  resolveOAuthDir,
  resolveOAuthPath,
  resolveStateDir,
} from "./paths.js";

describe("oauth paths", () => {
  it("prefers GROUPGOKI_OAUTH_DIR over GROUPGOKI_STATE_DIR", () => {
    const env = {
      GROUPGOKI_OAUTH_DIR: "/custom/oauth",
      GROUPGOKI_STATE_DIR: "/custom/state",
    } as NodeJS.ProcessEnv;

    expect(resolveOAuthDir(env, "/custom/state")).toBe(path.resolve("/custom/oauth"));
    expect(resolveOAuthPath(env, "/custom/state")).toBe(
      path.join(path.resolve("/custom/oauth"), "oauth.json"),
    );
  });

  it("derives oauth path from GROUPGOKI_STATE_DIR when unset", () => {
    const env = {
      GROUPGOKI_STATE_DIR: "/custom/state",
    } as NodeJS.ProcessEnv;

    expect(resolveOAuthDir(env, "/custom/state")).toBe(path.join("/custom/state", "credentials"));
    expect(resolveOAuthPath(env, "/custom/state")).toBe(
      path.join("/custom/state", "credentials", "oauth.json"),
    );
  });
});

describe("state + config path candidates", () => {
  async function withTempRoot(prefix: string, run: (root: string) => Promise<void>): Promise<void> {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), prefix));
    try {
      await run(root);
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  }

  function expectGroupGokiHomeDefaults(env: NodeJS.ProcessEnv): void {
    const configuredHome = env.GROUPGOKI_HOME;
    if (!configuredHome) {
      throw new Error("GROUPGOKI_HOME must be set for this assertion helper");
    }
    const resolvedHome = path.resolve(configuredHome);
    expect(resolveStateDir(env)).toBe(path.join(resolvedHome, ".groupgoki"));

    const candidates = resolveDefaultConfigCandidates(env);
    expect(candidates[0]).toBe(path.join(resolvedHome, ".groupgoki", "groupgoki.json"));
  }

  it("uses GROUPGOKI_STATE_DIR when set", () => {
    const env = {
      GROUPGOKI_STATE_DIR: "/new/state",
    } as NodeJS.ProcessEnv;

    expect(resolveStateDir(env, () => "/home/test")).toBe(path.resolve("/new/state"));
  });

  it("uses GROUPGOKI_HOME for default state/config locations", () => {
    const env = {
      GROUPGOKI_HOME: "/srv/groupgoki-home",
    } as NodeJS.ProcessEnv;
    expectGroupGokiHomeDefaults(env);
  });

  it("prefers GROUPGOKI_HOME over HOME for default state/config locations", () => {
    const env = {
      GROUPGOKI_HOME: "/srv/groupgoki-home",
      HOME: "/home/other",
    } as NodeJS.ProcessEnv;
    expectGroupGokiHomeDefaults(env);
  });

  it("orders default config candidates in a stable order", () => {
    const home = "/home/test";
    const resolvedHome = path.resolve(home);
    const candidates = resolveDefaultConfigCandidates({} as NodeJS.ProcessEnv, () => home);
    const expected = [
      path.join(resolvedHome, ".groupgoki", "groupgoki.json"),
      path.join(resolvedHome, ".groupgoki", "clawdbot.json"),
      path.join(resolvedHome, ".groupgoki", "moldbot.json"),
      path.join(resolvedHome, ".groupgoki", "moltbot.json"),
      path.join(resolvedHome, ".clawdbot", "groupgoki.json"),
      path.join(resolvedHome, ".clawdbot", "clawdbot.json"),
      path.join(resolvedHome, ".clawdbot", "moldbot.json"),
      path.join(resolvedHome, ".clawdbot", "moltbot.json"),
      path.join(resolvedHome, ".moldbot", "groupgoki.json"),
      path.join(resolvedHome, ".moldbot", "clawdbot.json"),
      path.join(resolvedHome, ".moldbot", "moldbot.json"),
      path.join(resolvedHome, ".moldbot", "moltbot.json"),
      path.join(resolvedHome, ".moltbot", "groupgoki.json"),
      path.join(resolvedHome, ".moltbot", "clawdbot.json"),
      path.join(resolvedHome, ".moltbot", "moldbot.json"),
      path.join(resolvedHome, ".moltbot", "moltbot.json"),
    ];
    expect(candidates).toEqual(expected);
  });

  it("prefers ~/.groupgoki when it exists and legacy dir is missing", async () => {
    await withTempRoot("groupgoki-state-", async (root) => {
      const newDir = path.join(root, ".groupgoki");
      await fs.mkdir(newDir, { recursive: true });
      const resolved = resolveStateDir({} as NodeJS.ProcessEnv, () => root);
      expect(resolved).toBe(newDir);
    });
  });

  it("falls back to existing legacy state dir when ~/.groupgoki is missing", async () => {
    await withTempRoot("groupgoki-state-legacy-", async (root) => {
      const legacyDir = path.join(root, ".clawdbot");
      await fs.mkdir(legacyDir, { recursive: true });
      const resolved = resolveStateDir({} as NodeJS.ProcessEnv, () => root);
      expect(resolved).toBe(legacyDir);
    });
  });

  it("CONFIG_PATH prefers existing config when present", async () => {
    await withTempRoot("groupgoki-config-", async (root) => {
      const legacyDir = path.join(root, ".groupgoki");
      await fs.mkdir(legacyDir, { recursive: true });
      const legacyPath = path.join(legacyDir, "groupgoki.json");
      await fs.writeFile(legacyPath, "{}", "utf-8");

      const resolved = resolveConfigPathCandidate({} as NodeJS.ProcessEnv, () => root);
      expect(resolved).toBe(legacyPath);
    });
  });

  it("respects state dir overrides when config is missing", async () => {
    await withTempRoot("groupgoki-config-override-", async (root) => {
      const legacyDir = path.join(root, ".groupgoki");
      await fs.mkdir(legacyDir, { recursive: true });
      const legacyConfig = path.join(legacyDir, "groupgoki.json");
      await fs.writeFile(legacyConfig, "{}", "utf-8");

      const overrideDir = path.join(root, "override");
      const env = { GROUPGOKI_STATE_DIR: overrideDir } as NodeJS.ProcessEnv;
      const resolved = resolveConfigPath(env, overrideDir, () => root);
      expect(resolved).toBe(path.join(overrideDir, "groupgoki.json"));
    });
  });
});
