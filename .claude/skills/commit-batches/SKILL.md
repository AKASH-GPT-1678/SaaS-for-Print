---
name: commit-batches
description: Analyses all uncommitted changes, groups related and dependent changes together, and commits them one logical batch at a time in dependency order with conventional messages. Use when the user asks to commit their work.
disable-model-invocation: true
---

# Commit in logical batches

Extra instructions from the user, if any: $ARGUMENTS

## Phase 1: Understand everything before committing anything

1. Run `git status --short -uall` and `git diff`. Read every changed file's diff
   and every new file in full. Do not stage or commit anything in this phase.
2. Scan all changed and new files for secrets, API keys, tokens, `.env`
   contents, or customer personal data. If anything looks real, stop and report
   it with `file:line`. Do not commit.
3. For each file (or each separate part of a file), write one line: what changed
   and why. Mark scratch files (temp.md, local notes, debug output) to leave out.

## Phase 2: Group related changes

4. Put changes in the same group when they belong to one purpose:
   - They depend on each other: an entity, its repository, its service, its
     controller and its tests belong together; so do a new dependency and the
     code that first uses it.
   - They serve the same feature or fix, even across several folders.
   Keep changes in separate groups when:
   - One is pure formatting or renaming and the other changes behaviour.
   - They are unrelated fixes that just happened at the same time.
   - One is documentation that stands on its own.
5. If one file holds changes for two groups, stage only the relevant hunks
   (build a patch and use `git apply --cached`). If that is not practical, put the
   file in the group of its main change and say so in the plan.

## Phase 3: Order and plan

6. Order the groups so each commit only relies on commits before it:
   formatting and dependency setup first, then shared models and types, then
   backend, then the frontend that calls it, then docs. Every commit should make
   sense on its own and should not break the build.
7. Show the plan before committing: for each group in order, its commit
   message, its files, and one sentence on why they belong together; then the
   files being left out and why. Wait for the user to approve or adjust,
   unless their extra instructions above already said to go ahead.

## Phase 4: Commit one by one

8. For each group in order:
   - Stage exactly its files with `git add <paths>`. Never use `git add -A` or
     `git add .`.
   - Check `git diff --cached --stat` matches the plan.
   - Commit with a conventional message (`feat(api): ...`, `fix(frontend): ...`,
     `style: ...`, `docs: ...`, `chore: ...`) and a short body saying why.
   - If a pre-commit hook fails, fix the cause or stop and report it. Never use
     `--no-verify`.

## Rules

- Never push, amend, rebase, reset, or stash.
- Never commit scratch files, `.env` files, or customer documents.

## Report

Finish with `git log --oneline` of the new commits, one line per commit saying
what it contains, and the files left uncommitted with the reason for each.
