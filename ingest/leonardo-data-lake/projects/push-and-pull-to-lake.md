---
kind: page
repo:
  - leonardo-data-lake
owner: Llohann Dallagnol Speranca
---
> Ingest copy of `leonardo-data-lake/wiki/projects/push-and-pull-to-lake.md` (original federated wiki is never modified).

# Push and pull to the lake (S3-compatible)

Compiled from `standard_processes/standalone_scripts/push_and_pull_to_lake/README.md` (**original kept**). Owning repo: `leonardo-data-lake`.

Small standalone tools to upload a local folder to, or download everything under, the prefix configured in `SAVE_PATH`. They use [s3fs](https://s3fs.readthedocs.io/) against an S3-compatible endpoint. ## Layout The Python files are [PEP 723](https://peps.python.org/pep-0723/) scripts: `uv run <script.py>` resolves dependencies automatically. ## Running the Python scripts directly (no bash) You do not need `run_push_to_lake.sh` or `run_pull_from_lake.sh`. The `.py` files load `.env` from **the directory that contains the script** (`__file__`), so your current working directory can be anywhere. **With [uv](https://docs.astral.sh/uv/)** (dependencies come from the script header):

Path: `standard_processes/standalone_scripts/push_and_pull_to_lake`

## Next agent action

Read the original README, then this hub. Do not edit `standard_processes/standalone_scripts/push_and_pull_to_lake/README.md`. File outcomes as `wiki/log/{id}.json` here. Integrative cycle work stays on cortex [[dataset-release]] / trees.

## Source

- `standard_processes/standalone_scripts/push_and_pull_to_lake/README.md`
