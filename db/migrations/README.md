# Database migrations

Apply SQL migrations in ascending numeric order to the OSIRIS PostgreSQL database before deploying code that depends on them.

For the durable task recovery change, apply:

```sh
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/migrations/002_durable_task_execution.sql
```

The migration is additive and idempotent. It adds persisted task permission scopes and per-step action input JSON. It does not read, write, or alter `.osiris_data`.

Do not run application code that expects these columns until the migration has completed successfully.
