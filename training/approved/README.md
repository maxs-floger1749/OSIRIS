# OSIRIS approved training data

Only place examples here after a human has checked the answer against reliable sources.

The CPU LoRA workflow deliberately rejects records unless:
- `status` is `approved`, `verified`, or `human_verified`;
- `verified_by` (or `verifiedBy`) is a non-empty reviewer identifier;
- both question and answer are present and meet minimum length checks.

JSONL schema (one object per line):

```json
{"status":"approved","verified_by":"reviewer","question":"...","answer":"...","source_url":"https://..."}
```

Do not copy private OSIRIS device data, secrets, personal conversations, or the local `.osiris_data` directory into this folder. AI-generated candidates from the five-minute collection workflow are not approved data and are not trained automatically.

The CPU LoRA training workflow is manual and uses a standard GitHub-hosted runner. It publishes a small adapter artifact for review; it does not overwrite the base model or create a release automatically. At least 20 reviewed examples are required.
