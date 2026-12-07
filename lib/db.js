const { neon } = require('@neondatabase/serverless');

const sql = neon(process.env.DATABASE_URL || process.env.POSTGRES_URL);

let _ready;
function ready() {
  if (!_ready) {
    _ready = sql`
      create table if not exists docs (
        coll text not null,
        id text not null,
        data jsonb not null default '{}'::jsonb,
        updated_at timestamptz not null default now(),
        primary key (coll, id)
      )`.catch((e) => {
        _ready = null;
        throw e;
      });
  }
  return _ready;
}

module.exports = { sql, ready };
