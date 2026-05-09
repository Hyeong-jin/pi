# Pi Skill System — Loading, Validation, Invocation

Pi implements the [Agent Skills standard](https://agentskills.io/specification). Skills are markdown files with YAML frontmatter that describe specialized capabilities — workflow templates, domain knowledge, domain-specific tooling instructions, etc.

Source: `packages/coding-agent/src/core/skills.ts`

---

## Skill File Format

A skill is `<name>/SKILL.md` with required frontmatter:

```markdown
---
name: my-skill
description: Brief description of what this skill does. Max 1024 chars.
---

# Skill content
Full markdown documentation that becomes context when invoked.
```

Supported frontmatter fields (skills.ts L68–73, docs/skills.md L141–150):

| Field | Required | Constraint |
|---|---|---|
| `name` | Yes | Max 64 chars, `[a-z0-9-]+`, no leading/trailing/consecutive hyphens, must match parent directory name |
| `description` | Yes | Max 1024 chars — skill is NOT loaded if missing |
| `disable-model-invocation` | No | `boolean` — hides skill from system prompt |
| `license` | No | Ignored during loading |
| `compatibility` | No | Ignored during loading |
| `metadata` | No | Ignored during loading |
| `allowed-tools` | No | Ignored during loading |
| Any other field | — | Silently ignored (no warning) |

---

## Discovery

### Configured Locations

`loadSkills()` (skills.ts L405–504) scans the following locations in order:

1. **User-level** (`source: "user"`): `~/.pi/agent/skills/` (resolved from `agentDir` parameter, skills.ts L448)
2. **Project-level** (`source: "project"`): `<cwd>/.pi/skills/` (resolved via `CONFIG_DIR_NAME`, skills.ts L449)
3. **Explicit paths** (`source: "path"`): entries from `skillPaths` array (skills.ts L472–498)

Each location is scanned by `loadSkillsFromDirInternal()`. Skills are registered in insertion order; collisions are resolved by **first-wins** (skills.ts L428–444).

### Directory Traversal Algorithm

`loadSkillsFromDirInternal()` (skills.ts L178–280):

```
function scan(dir):
  addIgnoreRules(dir)              # Load .gitignore / .ignore / .fdignore rules

  if dir/ contains SKILL.md:
    loadSkillFromFile(dir/SKILL.md)
    return                         # STOP — do not recurse into this directory

  for each entry in dir/:
    skip if entry starts with "."
    skip if entry == "node_modules"
    if entry is directory:
      scan(entry)                  # Recurse
    elif entry is .md file AND includeRootFiles:
      loadSkillFromFile(entry)     # Root-level .md files only at top level
```

Key behavior: once a `SKILL.md` is found in a directory, that directory is treated as a skill root and traversal stops. Nested `SKILL.md` files inside a skill root are never discovered (skills.ts L168–171, confirmed by `root-skill-preferred` fixture).

The `includeRootFiles` flag is `true` only at the initial call depth (skills.ts L173–176). This means direct `.md` files at the skills root are loaded as individual skills, but `.md` files inside subdirectories are not.

### Symlink Handling

Both files and directories may be symlinks (skills.ts L207–213, L242–253). Symlinks are followed via `statSync()`. Broken symlinks are skipped silently. Duplicate files reached via symlinks are de-duplicated using `canonicalizePath()` (skills.ts L420–425).

### Ignore Files

`addIgnoreRules()` (skills.ts L48–66) reads `.gitignore`, `.ignore`, and `.fdignore` from each traversed directory. Rules are prefixed with the relative path from the root so that nested ignore files apply correctly.

---

## Loading a Single Skill File

`loadSkillFromFile()` (skills.ts L282–330):

1. Read file contents via `readFileSync`
2. Parse YAML frontmatter with `parseFrontmatter()` (external utility)
3. Extract `parentDirName` from `dirname(filePath)` → `basename(skillDir)`
4. Validate description — emit `warning` diagnostic for missing/empty
5. Resolve `name`: `frontmatter.name || parentDirName` (skills.ts L301)
6. Validate name — emit `warning` diagnostics for each violation
7. **If description is missing or empty: return `skill: null`** (skills.ts L310–312)
8. Otherwise: return `Skill` object with all fields populated

Validation is warn-and-continue for name errors; description absence is the only hard-rejection criterion.

---

## Validation Rules

Derived from `validateName()` (skills.ts L93–117) and `validateDescription()` (skills.ts L122–132), verified against all fixtures:

| Fixture | Outcome | Rule | Code Ref |
|---|---|---|---|
| `valid-skill` | Accepted, 0 diagnostics | Baseline correct format | L31–42 test |
| `name-mismatch` | Accepted with warning | `name` != parent directory name → `does not match parent directory` | L96–98 |
| `invalid-name-chars` | Accepted with warning | Name fails `/^[a-z0-9-]+$/` → `invalid characters` | L104–106 |
| `long-name` | Accepted with warning | `name.length > 64` → `exceeds 64 characters` | L100–102 |
| `missing-description` | Rejected, 0 skills | `description` absent or empty → not loaded | L125–127, L310–312 |
| `multiline-description` | Accepted | YAML block scalar (`|`) preserved as-is including newlines | L148–150 test |
| `name-mismatch` (name wins) | Uses frontmatter name | Frontmatter `name` takes precedence; directory name is only fallback | L301 |
| `nested/child-skill` | Accepted | Multi-level directory traversal discovers `SKILL.md` at any depth | L261–265 |
| `no-frontmatter` | Rejected | No `---` block → `parseFrontmatter` returns empty object → missing description | L127–129 test |
| `root-skill-preferred` | Root SKILL.md wins, nested ignored | Directory with `SKILL.md` stops recursion | L108–118 test, L199–226 |
| `unknown-field` | Accepted, 0 warnings | Non-standard frontmatter fields silently ignored | L87–95 test |
| `disable-model-invocation` | Accepted, excluded from prompt | `disableModelInvocation: true` parsed from frontmatter | L198–221 test, L321 |
| `consecutive-hyphens` | Accepted with warning | `name.includes("--")` → `consecutive hyphens` | L112–114 |
| `invalid-yaml` | Rejected | YAML parse error → caught at L325–329, warning emitted | L131–138 test |

**Critical distinction**: all name violations produce warnings but the skill is still loaded. Only missing/empty description causes the skill to be silently dropped.

**Name resolution priority** (skills.ts L301):
```
effectiveName = frontmatter.name ?? parentDirectoryName
```
The frontmatter `name` is always used when present, even if it mismatches the directory. The directory name is strictly a fallback. Both are then validated against the same rules.

**Multiline description note** (skills.ts L148–150 test): YAML block scalar (`|`) descriptions preserve embedded newlines. The test asserts `description.toContain("\n")`, so Pi does **not** normalize multiline descriptions to single lines (the fixture comment is misleading).

---

## Collision Handling

When the same skill name is encountered from two different locations (skills.ts L428–444):

1. First occurrence is added to `skillMap`
2. Second occurrence emits a `collision` diagnostic with `winnerPath` / `loserPath`
3. Loser is silently dropped

Load order determines winner: user-level → project-level → explicit paths. This enables overriding built-in or shared skills with project-local ones by placing them earlier in the precedence chain.

---

## System Prompt Injection (Progressive Disclosure)

`formatSkillsForPrompt()` (skills.ts L340–366):

1. Filter out skills where `disableModelInvocation === true` (skills.ts L341)
2. If no visible skills remain, return `""` (skills.ts L343–345)
3. Emit XML block:

```xml
The following skills provide specialized instructions for specific tasks.
Use the read tool to load a skill's file when the task matches its description.
When a skill file references a relative path, resolve it against the skill directory ...

<available_skills>
  <skill>
    <name>my-skill</name>
    <description>What this skill does.</description>
    <location>/absolute/path/to/SKILL.md</location>
  </skill>
</available_skills>
```

Special characters in name, description, and location are XML-escaped (`&`, `<`, `>`, `"`, `'`) via `escapeXml()` (skills.ts L368–375).

**Progressive disclosure** is implemented here: only `name` + `description` (~1–3 lines per skill) are always present in the system prompt. The full SKILL.md body is loaded on-demand when the model (or user) invokes the skill.

The system prompt instructs the model to use the `read` tool with the absolute `<location>` path. Relative paths inside SKILL.md body are resolved against the skill's base directory (parent of SKILL.md).

---

## Skill Invocation

When a skill is invoked (via model decision or `/skill:name` command):

1. Model issues `read` tool call on the absolute `<location>` path from the prompt
2. Full SKILL.md contents become available in context
3. Relative paths in the skill body (e.g., `./scripts/run.sh`) resolve against the skill directory
4. `/skill:name args` command appends `User: <args>` to the skill content

Skills with `disable-model-invocation: true` are absent from `<available_skills>` and therefore cannot be triggered by model reasoning. They are only accessible via explicit `/skill:name` user command.

---

## `disable-model-invocation` Flag

Fixture: `test/fixtures/skills/disable-model-invocation/SKILL.md`

```yaml
---
name: disable-model-invocation
description: A skill that cannot be invoked by the model.
disable-model-invocation: true
---
```

Behavior (skills.ts L321, L341):
- Skill IS loaded into the registry (`Skill.disableModelInvocation = true`)
- Skill is NOT included in `<available_skills>` XML in the system prompt
- Skill IS registered as `/skill:disable-model-invocation` slash command
- User can still force-load by typing `/skill:disable-model-invocation`

Use case: skills with destructive side effects (deployments, data deletion) where autonomous model invocation is undesirable.

---

## Source Tracking

`createSkillSourceInfo()` (skills.ts L141–163) assigns provenance metadata:

| `source` value | Scope | Origin |
|---|---|---|
| `"user"` | `scope: "user"` | `~/.pi/agent/skills/` |
| `"project"` | `scope: "project"` | `<cwd>/.pi/skills/` |
| `"path"` | no scope | Explicit `--skill` path or settings entry |
| other | uses source as-is | Test or plugin-defined |

Source info is stored on each `Skill` object and surfaced in collision diagnostics, enabling users to trace exactly which file won a collision.

---

## Comparison to Claude Code Skills

Pi follows the [agentskills.io](https://agentskills.io) spec — same standard as Claude Code.

| Feature | Pi | Claude Code |
|---|---|---|
| Frontmatter required | Yes | Yes |
| Progressive disclosure (name+desc only in prompt) | Yes | Yes |
| `disable-model-invocation` flag | Yes | Yes |
| `paths` glob auto-trigger | No — not implemented | Yes |
| Hooks within skill | No — skills are pure markdown | Yes |
| Skill slash commands (`/skill:name`) | Yes | Yes |
| Multiline description normalization | No — newlines preserved | Yes (folded to single line) |
| Root `.md` files as skills | Yes (user/project dirs only) | No |
| Collision resolution | First-wins with diagnostic | First-wins |
| YAML parse error behavior | Warn + reject skill | Warn + reject skill |
| Cross-harness skill sharing | Yes (via settings `skills` array) | No |

Notable: Pi can consume Claude Code skills directly by adding `~/.claude/skills` to the `skills` settings array (docs/skills.md L45–54).

---

## Fork-Decision Implications

For a Pi fork, key areas to evaluate:

**`paths` glob auto-trigger** — Claude Code automatically loads skills when the active file matches a `paths` frontmatter pattern. Pi omits this feature entirely. Adding it would require:
  - Extending `SkillFrontmatter` interface with `paths?: string | string[]`
  - Filtering skills in context injection based on active CWD/file patterns
  - Decision: valuable for domain-specific skills (e.g., auto-load `react-patterns` when editing `.tsx`)

**Multiline description handling** — Pi preserves newlines in YAML block scalars. Claude Code normalizes to single line. Pi's behavior matches the YAML spec but may produce verbose XML in the system prompt. If token economy is a concern, normalize on load.

**Name-directory enforcement** — Pi warns but still loads mismatched skills (skills.ts L96–116). A strict fork could reject name-directory mismatches to enforce spec compliance.

**Root `.md` files as skills** — Pi supports direct `.md` files at the user/project skills root (not just `SKILL.md` inside a subdirectory). This is a Pi extension beyond the agentskills.io spec. Useful for single-file utility skills but risks name collisions and lacks the directory structure for assets.

**Skill versioning** — Neither Pi nor Claude Code implements versioning. A fork targeting skill distribution/marketplace scenarios would need `version` in frontmatter and resolution semantics.

**Skill marketplace** — `skillPaths` in settings already supports loading from arbitrary directories. A package registry integration would extend this with remote fetch and integrity checks.

---

## Cross-References

- Extension system overview: `packages/coding-agent/src/core/` — skills are one of several extension types alongside commands and resources
- Frontmatter parser: `packages/coding-agent/src/utils/frontmatter.ts`
- Source info types: `packages/coding-agent/src/core/source-info.ts`
- Diagnostics types: `packages/coding-agent/src/core/diagnostics.ts`
- User documentation: `packages/coding-agent/docs/skills.md`
- Test suite: `packages/coding-agent/test/skills.test.ts`
- Test fixtures: `packages/coding-agent/test/fixtures/skills/`
- Example skill: `packages/coding-agent/examples/extensions/dynamic-resources/SKILL.md`
