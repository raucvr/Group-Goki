# OpenClaw Architecture

> **OpenClaw** — Personal AI assistant platform (TypeScript/Node.js, MIT, v2026.2.22)
> Multi-channel messaging gateway | Multi-agent routing | Browser automation | Voice | Skills platform

---

## 1. High-Level System Architecture

```mermaid
graph TB
    subgraph "Client Layer"
        CLI["CLI<br/>(openclaw.mjs → src/index.ts)"]
        MacOS["macOS App<br/>(apps/macos/)"]
        iOS["iOS App<br/>(apps/ios/)"]
        Android["Android App<br/>(apps/android/)"]
        WebUI["Web UI<br/>(ui/src/)"]
    end

    subgraph "Gateway Layer (WebSocket Control Plane)"
        GW["Gateway Server<br/>(src/gateway/server/)<br/>:18789"]
        Proto["Protocol Frames<br/>(src/gateway/protocol/)<br/>req | res | event"]
        Auth["Auth & Rate Limit<br/>(src/gateway/auth-rate-limit.ts)"]
        RPC["100+ RPC Methods<br/>(src/gateway/server-methods/)"]
    end

    subgraph "Agent Runtime"
        AgentRunner["Pi Embedded Runner<br/>(src/agents/pi-embedded-runner/)"]
        AgentHelpers["Agent Helpers<br/>(src/agents/pi-embedded-helpers/)"]
        Routing["Message Routing<br/>(src/routing/)"]
        AutoReply["Auto-Reply<br/>(src/auto-reply/)"]
        Workspace["Workspace Files<br/>AGENTS.md | SOUL.md<br/>TOOLS.md | IDENTITY.md"]
    end

    subgraph "Channel Integrations (13+)"
        TG["Telegram<br/>(grammy)"]
        WA["WhatsApp<br/>(Baileys)"]
        DC["Discord<br/>(discord.js)"]
        SL["Slack<br/>(Bolt)"]
        SG["Signal"]
        iM["iMessage<br/>(BlueBubbles)"]
        MT["MS Teams"]
        MX["Matrix"]
        Others["Line | IRC | Zalo<br/>Google Chat | Feishu<br/>Mattermost | Tlon"]
    end

    subgraph "Tool & Skills Layer"
        Browser["Browser Automation<br/>(src/browser/)<br/>Playwright"]
        Canvas["Live Canvas / A2UI<br/>(src/canvas-host/)<br/>Lit Framework"]
        Media["Media Processing<br/>(src/media/)<br/>sharp | TTS"]
        Cron["Cron Scheduler<br/>(src/cron/)<br/>Croner"]
        Skills["60+ Bundled Skills<br/>(skills/)"]
        LinkU["Link Understanding<br/>(src/link-understanding/)"]
    end

    subgraph "Memory & Storage"
        MemMgr["Memory Manager<br/>(src/memory/manager.ts)"]
        Embed["Embeddings<br/>(Gemini | OpenAI | Voyage)"]
        VecDB["sqlite-vec<br/>Vector Search"]
        QMD["QMD Manager<br/>(src/memory/qmd-manager.ts)"]
    end

    subgraph "Plugin System"
        Discovery["Plugin Discovery<br/>(src/plugins/discovery.ts)"]
        Loader["Plugin Loader<br/>(src/plugins/loader.ts)<br/>jiti dynamic import"]
        Registry["Plugin Registry<br/>(src/plugins/registry.ts)"]
        Hooks["Hook System<br/>(src/plugins/hooks.ts)"]
        ExtDir["60+ Extensions<br/>(extensions/)"]
    end

    subgraph "Configuration"
        ZodSchema["Zod Schema<br/>(src/config/zod-schema.ts)"]
        ConfigIO["Config I/O<br/>(src/config/io.ts)"]
        Defaults["Defaults<br/>(src/config/defaults.ts)"]
        EnvSub["Env Substitution<br/>(src/config/env-substitution.ts)"]
    end

    subgraph "Model Providers"
        Anthropic["Anthropic API"]
        OpenAI["OpenAI API"]
        Gemini["Google Gemini"]
        Copilot["GitHub Copilot"]
        Local["Local LLM<br/>(node-llama-cpp)"]
    end

    CLI --> GW
    MacOS --> GW
    iOS --> GW
    Android --> GW
    WebUI --> GW

    GW --> Auth
    GW --> Proto
    GW --> RPC

    RPC --> AgentRunner
    RPC --> Routing

    AgentRunner --> AgentHelpers
    AgentRunner --> Workspace
    Routing --> AutoReply

    Routing --> TG & WA & DC & SL & SG & iM & MT & MX & Others

    AgentRunner --> Browser & Canvas & Media & Cron & Skills & LinkU

    AgentRunner --> MemMgr
    MemMgr --> Embed
    Embed --> VecDB
    MemMgr --> QMD

    Discovery --> Loader --> Registry
    Registry --> Hooks
    ExtDir --> Discovery

    ConfigIO --> ZodSchema
    ConfigIO --> Defaults
    ConfigIO --> EnvSub

    AgentRunner --> Anthropic & OpenAI & Gemini & Copilot & Local
```

---

## 2. Request / Message Flow

```mermaid
sequenceDiagram
    participant User
    participant Channel as Channel<br/>(Telegram/Discord/...)
    participant GW as Gateway<br/>(:18789 WS)
    participant Router as Message Router
    participant Agent as Agent Runtime
    participant Provider as LLM Provider
    participant Tool as Tool/Skill
    participant Memory as Memory System

    User->>Channel: Send message
    Channel->>GW: WebSocket Frame (type: "req")
    GW->>GW: Auth & Rate Limit
    GW->>Router: Route by channel/account
    Router->>Agent: Dispatch to assigned agent

    Agent->>Memory: Retrieve context (vector search)
    Memory-->>Agent: Relevant memories

    Agent->>Agent: Build prompt<br/>(Workspace files + context)
    Agent->>Provider: LLM API call
    Provider-->>Agent: Response (may include tool calls)

    opt Tool Use
        Agent->>Tool: Execute tool (browser/canvas/skill)
        Tool-->>Agent: Tool result
        Agent->>Provider: Continue with tool result
        Provider-->>Agent: Final response
    end

    Agent->>Memory: Store interaction
    Agent-->>Router: Response
    Router-->>GW: WebSocket Frame (type: "res")
    GW-->>Channel: Deliver response
    Channel-->>User: Display message
```

---

## 3. Plugin & Extension Architecture

```mermaid
graph LR
    subgraph "Extension Directory (extensions/)"
        Manifest["openclaw.plugin.json"]
        PluginCode["Plugin Source<br/>(TypeScript)"]
        PluginConfig["Plugin Config Schema"]
    end

    subgraph "Plugin Lifecycle"
        D["Discovery<br/>(discovery.ts)"]
        L["Loader<br/>(loader.ts)"]
        R["Registry<br/>(registry.ts)"]
        H["Hooks<br/>(hooks.ts)"]
        CS["Config State<br/>(config-state.ts)"]
        I["Install/Uninstall<br/>(install.ts)"]
    end

    subgraph "Hook Types"
        Pre["PreToolUse"]
        Post["PostToolUse"]
        Stop["OnStop"]
        Msg["OnMessage"]
        Boot["OnBoot"]
    end

    subgraph "Extension Categories"
        AuthExt["Auth Providers<br/>anthropic | openai<br/>gemini | copilot | qwen"]
        ChanExt["Channels<br/>discord | telegram<br/>slack | signal | matrix"]
        MemExt["Memory<br/>memory-core<br/>memory-lancedb"]
        ToolExt["Tools<br/>llm-task | voice-call<br/>diagnostics"]
    end

    Manifest --> D
    D --> L
    L --> R
    R --> H
    R --> CS
    I --> R

    H --> Pre & Post & Stop & Msg & Boot

    PluginCode --> L
    PluginConfig --> CS

    R --> AuthExt & ChanExt & MemExt & ToolExt
```

---

## 4. Configuration System

```mermaid
graph TD
    subgraph "Config Sources"
        YAML["YAML Config Files"]
        ENV[".env / Environment Vars"]
        CLI_Flags["CLI Flags"]
        Includes["Config Includes"]
    end

    subgraph "Config Pipeline (src/config/)"
        IO["io.ts<br/>Load & Write"]
        EnvSub["env-substitution.ts<br/>$VAR replacement"]
        IncRes["includes.ts<br/>File inclusion"]
        Merge["merge-patch.ts<br/>Deep merge"]
        Val["validation.ts<br/>Runtime checks"]
        Schema["zod-schema.ts<br/>707 lines of Zod"]
        Def["defaults.ts<br/>Default values"]
        Migrate["legacy.migrations.ts<br/>Migration system"]
    end

    subgraph "Typed Config Sections"
        TAgents["types.agents.ts"]
        TChannels["types.channels.ts"]
        TGateway["types.gateway.ts"]
        TModels["types.models.ts"]
        TTools["types.tools.ts"]
        THooks["types.hooks.ts"]
        TCron["types.cron.ts"]
        TSandbox["types.sandbox.ts"]
        TMemory["types.memory.ts"]
    end

    YAML --> IO
    ENV --> EnvSub
    CLI_Flags --> IO
    Includes --> IncRes

    IO --> EnvSub --> IncRes --> Merge --> Val
    Val --> Schema
    Schema --> Def
    Migrate --> IO

    Schema --> TAgents & TChannels & TGateway & TModels & TTools & THooks & TCron & TSandbox & TMemory
```

---

## 5. Build & Deployment Pipeline

```mermaid
graph LR
    subgraph "Source"
        TS["TypeScript Source<br/>(src/ - 3,495 files)"]
        UI_SRC["React UI<br/>(ui/src/)"]
        A2UI["A2UI Vendor<br/>(vendor/a2ui/)"]
        EXT["Extensions<br/>(extensions/)"]
    end

    subgraph "Build Tools"
        TSDOWN["tsdown<br/>(TypeScript bundler)"]
        VITE["Vite<br/>(UI build)"]
        TSC["tsc<br/>(Type checking)"]
        OXLINT["oxlint<br/>(Linting)"]
        OXFMT["oxfmt<br/>(Formatting)"]
    end

    subgraph "Build Steps"
        B1["1. canvas:a2ui:bundle"]
        B2["2. tsdown (compile)"]
        B3["3. build:plugin-sdk:dts"]
        B4["4. write-plugin-sdk-entry-dts"]
        B5["5. canvas-a2ui-copy"]
        B6["6. copy-hook-metadata"]
        B7["7. copy-export-html-templates"]
        B8["8. write-build-info"]
        B9["9. write-cli-compat"]
    end

    subgraph "Output"
        DIST["dist/<br/>Compiled JS"]
        PROTO["dist/protocol.schema.json"]
        SDK["Plugin SDK Types"]
    end

    subgraph "Test Suites (Vitest)"
        Unit["Unit Tests"]
        E2E["E2E Tests"]
        Live["Live API Tests"]
        ExtTest["Extension Tests"]
        GWTest["Gateway Tests"]
    end

    subgraph "Deployment"
        Docker["Docker<br/>(Node 22-bookworm)"]
        Fly["Fly.io"]
        Render["Render.com"]
        NPM["npm / pnpm"]
    end

    TS --> TSDOWN
    UI_SRC --> VITE
    A2UI --> B1

    B1 --> B2 --> B3 --> B4 --> B5 --> B6 --> B7 --> B8 --> B9

    B9 --> DIST & PROTO & SDK

    TS --> OXLINT & OXFMT & TSC

    DIST --> Unit & E2E & Live & ExtTest & GWTest
    DIST --> Docker & Fly & Render & NPM
```

---

## 6. Directory Structure

```mermaid
graph TD
    Root["openclaw/"]

    Root --> src["src/<br/>3,495 TS files"]
    Root --> ext["extensions/<br/>60+ plugins"]
    Root --> skills_dir["skills/<br/>60+ bundled skills"]
    Root --> apps["apps/<br/>Native apps"]
    Root --> ui["ui/<br/>React Web UI"]
    Root --> docs["docs/<br/>Documentation site"]
    Root --> scripts["scripts/<br/>Build automation"]
    Root --> vendor["vendor/<br/>A2UI framework"]
    Root --> packages["packages/<br/>clawdbot | moltbot"]
    Root --> test_dir["test/<br/>Test utilities"]

    src --> src_agents["agents/<br/>Runtime & helpers"]
    src --> src_gw["gateway/<br/>WS server & protocol"]
    src --> src_chan["channels/<br/>Platform integrations"]
    src --> src_config["config/<br/>Zod schemas & I/O"]
    src --> src_plugins["plugins/<br/>Discovery & lifecycle"]
    src --> src_browser["browser/<br/>Playwright automation"]
    src --> src_canvas["canvas-host/<br/>A2UI rendering"]
    src --> src_media["media/<br/>Image/audio/video"]
    src --> src_memory["memory/<br/>Vector embeddings"]
    src --> src_cli["cli/<br/>40+ commands"]
    src --> src_cron["cron/<br/>Scheduled tasks"]
    src --> src_hooks["hooks/<br/>Bundled hooks"]
    src --> src_providers["providers/<br/>LLM APIs"]
    src --> src_routing["routing/<br/>Message dispatch"]
    src --> src_discord["discord/<br/>Discord-specific"]
    src --> src_infra["infra/<br/>Utilities"]

    apps --> macos["macos/<br/>Swift menu bar"]
    apps --> ios_app["ios/<br/>Swift/Xcode"]
    apps --> android_app["android/<br/>Kotlin"]
    apps --> shared["shared/<br/>iOS/macOS common"]

    ext --> ext_auth["Auth: anthropic, openai,<br/>gemini, copilot, qwen"]
    ext --> ext_chan["Channels: discord, telegram,<br/>slack, signal, matrix, ..."]
    ext --> ext_mem["Memory: core, lancedb"]
    ext --> ext_tools["Tools: llm-task, voice-call,<br/>diagnostics, device-pair"]
```

---

## 7. Memory & Embedding System

```mermaid
graph TD
    subgraph "Memory Manager (src/memory/)"
        Mgr["manager.ts<br/>Core orchestration"]
        SyncOps["manager-sync-ops.ts<br/>Sync operations"]
        EmbedOps["manager-embedding-ops.ts<br/>Embedding operations"]
        Search["search-manager.ts<br/>Hybrid search"]
        QMD["qmd-manager.ts<br/>Query management"]
    end

    subgraph "Embedding Providers"
        GemEmbed["Gemini Embeddings"]
        OAIEmbed["OpenAI Embeddings"]
        VoyEmbed["Voyage Embeddings"]
    end

    subgraph "Storage"
        SQLiteVec["sqlite-vec<br/>Vector index"]
        BatchProc["Batch Processor"]
    end

    subgraph "Search Capabilities"
        VecSearch["Vector Similarity"]
        KeySearch["Keyword Search"]
        Hybrid["Hybrid Ranking"]
        Decay["Temporal Decay"]
    end

    Mgr --> SyncOps & EmbedOps & Search & QMD
    EmbedOps --> GemEmbed & OAIEmbed & VoyEmbed
    EmbedOps --> BatchProc --> SQLiteVec
    Search --> VecSearch & KeySearch
    VecSearch --> Hybrid
    KeySearch --> Hybrid
    Hybrid --> Decay
    SQLiteVec --> VecSearch
```

---

## Key Stats

| Metric | Value |
|--------|-------|
| TypeScript files (src/) | 3,495 |
| Extensions/channels | 60+ |
| Bundled skills | 60+ |
| CLI commands | 40+ |
| Gateway RPC methods | 100+ |
| Test coverage target | 70% lines, 55% branches |
| Node.js requirement | >= 22.12.0 |
| Package manager | pnpm >= 10.23.0 |
