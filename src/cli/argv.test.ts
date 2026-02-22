import { describe, expect, it } from "vitest";
import {
  buildParseArgv,
  getFlagValue,
  getCommandPath,
  getPrimaryCommand,
  getPositiveIntFlagValue,
  getVerboseFlag,
  hasHelpOrVersion,
  hasFlag,
  shouldMigrateState,
  shouldMigrateStateFromPath,
} from "./argv.js";

describe("argv helpers", () => {
  it.each([
    {
      name: "help flag",
      argv: ["node", "groupgoki", "--help"],
      expected: true,
    },
    {
      name: "version flag",
      argv: ["node", "groupgoki", "-V"],
      expected: true,
    },
    {
      name: "normal command",
      argv: ["node", "groupgoki", "status"],
      expected: false,
    },
    {
      name: "root -v alias",
      argv: ["node", "groupgoki", "-v"],
      expected: true,
    },
    {
      name: "root -v alias with profile",
      argv: ["node", "groupgoki", "--profile", "work", "-v"],
      expected: true,
    },
    {
      name: "subcommand -v should not be treated as version",
      argv: ["node", "groupgoki", "acp", "-v"],
      expected: false,
    },
    {
      name: "root -v alias with equals profile",
      argv: ["node", "groupgoki", "--profile=work", "-v"],
      expected: true,
    },
    {
      name: "subcommand path after global root flags should not be treated as version",
      argv: ["node", "groupgoki", "--dev", "skills", "list", "-v"],
      expected: false,
    },
  ])("detects help/version flags: $name", ({ argv, expected }) => {
    expect(hasHelpOrVersion(argv)).toBe(expected);
  });

  it.each([
    {
      name: "single command with trailing flag",
      argv: ["node", "groupgoki", "status", "--json"],
      expected: ["status"],
    },
    {
      name: "two-part command",
      argv: ["node", "groupgoki", "agents", "list"],
      expected: ["agents", "list"],
    },
    {
      name: "terminator cuts parsing",
      argv: ["node", "groupgoki", "status", "--", "ignored"],
      expected: ["status"],
    },
  ])("extracts command path: $name", ({ argv, expected }) => {
    expect(getCommandPath(argv, 2)).toEqual(expected);
  });

  it.each([
    {
      name: "returns first command token",
      argv: ["node", "groupgoki", "agents", "list"],
      expected: "agents",
    },
    {
      name: "returns null when no command exists",
      argv: ["node", "groupgoki"],
      expected: null,
    },
  ])("returns primary command: $name", ({ argv, expected }) => {
    expect(getPrimaryCommand(argv)).toBe(expected);
  });

  it.each([
    {
      name: "detects flag before terminator",
      argv: ["node", "groupgoki", "status", "--json"],
      flag: "--json",
      expected: true,
    },
    {
      name: "ignores flag after terminator",
      argv: ["node", "groupgoki", "--", "--json"],
      flag: "--json",
      expected: false,
    },
  ])("parses boolean flags: $name", ({ argv, flag, expected }) => {
    expect(hasFlag(argv, flag)).toBe(expected);
  });

  it.each([
    {
      name: "value in next token",
      argv: ["node", "groupgoki", "status", "--timeout", "5000"],
      expected: "5000",
    },
    {
      name: "value in equals form",
      argv: ["node", "groupgoki", "status", "--timeout=2500"],
      expected: "2500",
    },
    {
      name: "missing value",
      argv: ["node", "groupgoki", "status", "--timeout"],
      expected: null,
    },
    {
      name: "next token is another flag",
      argv: ["node", "groupgoki", "status", "--timeout", "--json"],
      expected: null,
    },
    {
      name: "flag appears after terminator",
      argv: ["node", "groupgoki", "--", "--timeout=99"],
      expected: undefined,
    },
  ])("extracts flag values: $name", ({ argv, expected }) => {
    expect(getFlagValue(argv, "--timeout")).toBe(expected);
  });

  it("parses verbose flags", () => {
    expect(getVerboseFlag(["node", "groupgoki", "status", "--verbose"])).toBe(true);
    expect(getVerboseFlag(["node", "groupgoki", "status", "--debug"])).toBe(false);
    expect(getVerboseFlag(["node", "groupgoki", "status", "--debug"], { includeDebug: true })).toBe(
      true,
    );
  });

  it.each([
    {
      name: "missing flag",
      argv: ["node", "groupgoki", "status"],
      expected: undefined,
    },
    {
      name: "missing value",
      argv: ["node", "groupgoki", "status", "--timeout"],
      expected: null,
    },
    {
      name: "valid positive integer",
      argv: ["node", "groupgoki", "status", "--timeout", "5000"],
      expected: 5000,
    },
    {
      name: "invalid integer",
      argv: ["node", "groupgoki", "status", "--timeout", "nope"],
      expected: undefined,
    },
  ])("parses positive integer flag values: $name", ({ argv, expected }) => {
    expect(getPositiveIntFlagValue(argv, "--timeout")).toBe(expected);
  });

  it("builds parse argv from raw args", () => {
    const cases = [
      {
        rawArgs: ["node", "groupgoki", "status"],
        expected: ["node", "groupgoki", "status"],
      },
      {
        rawArgs: ["node-22", "groupgoki", "status"],
        expected: ["node-22", "groupgoki", "status"],
      },
      {
        rawArgs: ["node-22.2.0.exe", "groupgoki", "status"],
        expected: ["node-22.2.0.exe", "groupgoki", "status"],
      },
      {
        rawArgs: ["node-22.2", "groupgoki", "status"],
        expected: ["node-22.2", "groupgoki", "status"],
      },
      {
        rawArgs: ["node-22.2.exe", "groupgoki", "status"],
        expected: ["node-22.2.exe", "groupgoki", "status"],
      },
      {
        rawArgs: ["/usr/bin/node-22.2.0", "groupgoki", "status"],
        expected: ["/usr/bin/node-22.2.0", "groupgoki", "status"],
      },
      {
        rawArgs: ["nodejs", "groupgoki", "status"],
        expected: ["nodejs", "groupgoki", "status"],
      },
      {
        rawArgs: ["node-dev", "groupgoki", "status"],
        expected: ["node", "groupgoki", "node-dev", "groupgoki", "status"],
      },
      {
        rawArgs: ["groupgoki", "status"],
        expected: ["node", "groupgoki", "status"],
      },
      {
        rawArgs: ["bun", "src/entry.ts", "status"],
        expected: ["bun", "src/entry.ts", "status"],
      },
    ] as const;

    for (const testCase of cases) {
      const parsed = buildParseArgv({
        programName: "groupgoki",
        rawArgs: [...testCase.rawArgs],
      });
      expect(parsed).toEqual([...testCase.expected]);
    }
  });

  it("builds parse argv from fallback args", () => {
    const fallbackArgv = buildParseArgv({
      programName: "groupgoki",
      fallbackArgv: ["status"],
    });
    expect(fallbackArgv).toEqual(["node", "groupgoki", "status"]);
  });

  it("decides when to migrate state", () => {
    const nonMutatingArgv = [
      ["node", "groupgoki", "status"],
      ["node", "groupgoki", "health"],
      ["node", "groupgoki", "sessions"],
      ["node", "groupgoki", "config", "get", "update"],
      ["node", "groupgoki", "config", "unset", "update"],
      ["node", "groupgoki", "models", "list"],
      ["node", "groupgoki", "models", "status"],
      ["node", "groupgoki", "memory", "status"],
      ["node", "groupgoki", "agent", "--message", "hi"],
    ] as const;
    const mutatingArgv = [
      ["node", "groupgoki", "agents", "list"],
      ["node", "groupgoki", "message", "send"],
    ] as const;

    for (const argv of nonMutatingArgv) {
      expect(shouldMigrateState([...argv])).toBe(false);
    }
    for (const argv of mutatingArgv) {
      expect(shouldMigrateState([...argv])).toBe(true);
    }
  });

  it.each([
    { path: ["status"], expected: false },
    { path: ["config", "get"], expected: false },
    { path: ["models", "status"], expected: false },
    { path: ["agents", "list"], expected: true },
  ])("reuses command path for migrate state decisions: $path", ({ path, expected }) => {
    expect(shouldMigrateStateFromPath(path)).toBe(expected);
  });
});
