# Specification decisions and follow-up

## Investigate before asking

For unclear behavior, collect the relevant public documentation, exported types,
existing tests, real callers and previously accepted decisions, including available
issue or PR evidence. Distinguish intended requirements from observed behavior;
neither the current implementation nor a majority of tests settles a conflict.
Identify which independent repairs can proceed without that decision.

Prepare a concrete proposal with:

- The observable question, reproduction and affected callers.
- Evidence for each plausible interpretation and what remains unknown.
- A recommended behavior, alternatives and compatibility consequences.
- Proposed runtime and type acceptance criteria, integration checks and migration
  needs where relevant.
- The repairs that depend on the decision and the work that can continue.

When evidence establishes the existing contract, record that conclusion and
continue authorized repairs. If deciding would change the public contract, resolve
conflicting requirements without a reliable basis, or choose between reasonable
unsupported interpretations, request the user's decision before dependent edits.
An agent's recommendation or an unanswered issue is not an accepted specification.
Honor a decision already approved in the session instead of asking again.

Parallel research is useful only when it lets independent work proceed. Give a
research agent the question and raw evidence without prescribing the answer;
request alternatives, recommendation, confidence and the sources supporting them.
The coordinator assesses the evidence and records the decision. Keep research
opinions out of fresh reviewer prompts as required by fix-review-loop.

## Choose coherent tracking units

Use one issue per independently deliverable behavior or repair, grouping related
mutants as evidence. Use a specification-decision issue when behavior needs a
decision. Create a separate repair issue when implementation is independently
trackable, and link its dependency in the body. A single issue with a decision
section is sufficient for a small task; avoid automatic issue proliferation.

Use a confirmed-bug description only when the contract and reproduction support
it. Label suspicions and measurement limitations as investigations. Record whether
a fix is proposed, locally implemented, independently verified or merged; local
tests do not establish that an issue is resolved in the published project. Do not
automatically close issues or change labels, assignees, milestones or structural
relationships beyond the authorized operation.

## Prepare and publish within authorization

Read [github-issues](../../github-issues/SKILL.md) and its relevant templates when
preparing or operating on issues. Keep issue titles and bodies in English unless
the user requests another language. Adapt the template with contract evidence,
reproduction, source and test state, relevant mutant keys, affected scope,
acceptance criteria and concrete validation commands. Include sufficient evidence
in the body; transient local reports and private filesystem paths are not durable
public references. Redact secrets and unrelated private details.

Permission to repair code does not imply permission to publish issues. Without
issue-write authorization, save reviewable drafts in the run directory and report
their paths. If creation and updating were authorized, carry them out without
requesting approval again. Check that the specific repository and operation are
covered; permission to create an issue does not by itself authorize editing an
unrelated existing issue. Preparing drafts does not require publishing permission.

Before each write, search relevant open and closed issues and read likely matches.
Use an existing issue when it covers the same behavior and updating it is
authorized. If only creation is authorized and a duplicate exists, report it
instead of creating a duplicate. For a closed issue, inspect its resolution and
distinguish a regression before proposing new tracking. Preserve unrelated fields
and human edits in authorized updates.

Prefer available GitHub tools; use the skill's CLI fallback when needed and
permitted. For CLI writes, pass multiline content through a body file or structured
API input. Record the target, exact intended operation and draft before writing;
checkpoint the returned URL or comment ID immediately after success.

If a write fails or times out with an uncertain outcome, read the target and search
for the exact intended issue or update before retrying. Retry only after evidence
shows it was not applied; otherwise reconcile the returned object into the record.
If the outcome cannot be verified or the same write fails again, stop writes,
retain drafts, report issue tracking incomplete and continue independent local
work. Unavailable network or tooling does not grant permission to bypass controls.

Issue creation, a linked dependency or a user accepting a deferral does not waive
fix-review-loop's completion gates. Keep blocked repairs and unresolved review
findings visible in the final result even when tracking has succeeded.
