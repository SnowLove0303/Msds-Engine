# Proposal: Create MSDS-Engine Maintainer Skill

## Why
The user acts with the Agent as the long-term **MSDS-Engine Maintainer**, feeding in production issue logs (`MSDS_Agent_Issues_And_Mistakes_Log.md`), error logs (`user_error_logs`), and Agent 3-task audit reports (`content`, `topology`, `final`). A dedicated `msds-engine-maintainer` skill is needed to codify the triage decision tree, the 5 universal-grade architectural principles (SSOT, Canonical IR/invariants, L1 examples, L1 feedback flywheel, Golden Corpus), mandatory verification/sync closure, and self-evolution of the skill itself.

## What Changes
- Add `.agents/skills/msds-engine-maintainer/SKILL.md` in the repository and mirror it to `C:\Users\Administrator\.agents\skills\msds-engine-maintainer\SKILL.md`.
