# Pi Codemaps — Architecture Documentation Index

Auto-generated codemaps from the graphify graph (5,964 nodes / 12,318 edges) supplemented with direct file verification.

**Generated**: 2026-05-09
**Source**: `graphify-out/graph.json` + targeted file reads
**Regenerate**: `/moai codemaps`

## Documents

### Standard codemaps (5)

| File | Lines | Description |
|------|-------|-------------|
| [overview.md](overview.md) | 118 | High-level architecture summary, 5-package map, god nodes, key patterns |
| [modules.md](modules.md) | 316 | Per-package detailed catalog with exports, internal modules, layer classification |
| [dependencies.md](dependencies.md) | 187 | Inter-package dependency graph (mermaid), external deps, circular check |
| [entry-points.md](entry-points.md) | 175 | CLI / SDK / RPC / JSON / web-ui entry surfaces with file:line |
| [data-flow.md](data-flow.md) | 179 | User input → response sequence diagram (7 stops, mermaid) |

### Pi-specific deep-dives (3)

| File | Lines | Description |
|------|-------|-------------|
| [extension-points.md](extension-points.md) | 534 | ExtensionAPI surface, hooks, examples catalog, fork-decision implications |
| [provider-routing.md](provider-routing.md) | 409 | Two-layer LLM provider routing, registry, OAuth, transformMessages, Copilot specifics |
| [skill-system.md](skill-system.md) | 279 | Skill loader, validation rules from fixtures, progressive disclosure |

**Total: 2,197 lines** of architecture documentation.

## Reading Order

For a new contributor or a fork-time architect:

1. **`overview.md`** — 5-minute big picture
2. **`modules.md`** — Package-by-package detail
3. **`dependencies.md`** — How packages relate
4. **`entry-points.md`** — How to invoke Pi
5. **`data-flow.md`** — The end-to-end story
6. **`extension-points.md`** — How users customize without forking (key fork-decision input)
7. **`provider-routing.md`** — LLM abstraction layer
8. **`skill-system.md`** — Skills loading and validation

## Key Findings (corrections vs upstream docs)

The codemap agents read actual code and discovered drift between Pi's user-facing docs and the implementation:

- **Skill system** — `multiline-description` is **preserved as-is** (not normalized to single line as fixture comments claim). Source: `skills.test.ts:148-150` asserts newlines retained.
- **Skill name resolution** — `frontmatter.name` always wins over directory name (`skills.ts:301`). The "name-mismatch" fixture loads under the frontmatter name.
- **Layering violation** — `tui → coding-agent` (4 edges): `tui/src/keybindings.ts` imports `coding-agent/src/core/keybindings.ts`. TUI as a low-level UI library should not depend on the application layer. **Recommend extracting keybinding constants to a shared package**.
- **`coding-agent → web-ui` (339 edges)** — All test-file references; no production-code dependency. Misleading without context.
- **Copilot Provider** — Documents the May-08 upgrade accurately:
  - `CLIENT_ID = "Ov23li8tweQw6odWQebz"`
  - `expires: 0` (no second token exchange)
  - Enterprise `copilot-api.{domain}` base URL
  - GPT/Anthropic compat overrides

## Source Provenance

Every document cites source files. Total citations:
- Source file references: 99 (across all 8 docs)
- Specific line numbers: 18 (overview.md leads — others use file-level citations)

## Cross-References

This index is the entry point. Each document links to related ones in its "Cross-References" footer.
