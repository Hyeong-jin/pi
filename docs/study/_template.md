# {{Topic title}}

## Question
> What single thing am I trying to understand here?

## Graph Exploration
- Command: `graphify query "..."`
- Key nodes found:
  - `node_id` — `path/to/file.ts:LINE`
  - ...

## Files Read
- `packages/.../file1.ts` — focus on `functionName()` (~lines X-Y)
- `packages/.../file2.ts` — read the whole module (~Z lines)

## Experiment
What I changed / ran:

```bash
# command here
```

What I observed:
- ...

Patch / log output saved to: `docs/study/experiments/<task-id>/...`

## Findings
1. **Mechanism:** How it actually works
2. **Why this design:** What problem this solves vs alternatives
3. **Surprising:** Something I expected to be different

## Open Questions
- [ ] Question 1 to revisit
- [ ] Question 2 — could be a future fork decision

## Graph Save

```bash
graphify save-result \
  --question "..." \
  --answer "..." \
  --type query \
  --nodes nodeA nodeB
```
