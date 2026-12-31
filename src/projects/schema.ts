export const workspaceSchema = `
ALTER TABLE uml_project ADD COLUMN IF NOT EXISTS listed boolean NOT NULL DEFAULT false;
ALTER TABLE uml_project ADD COLUMN IF NOT EXISTS storage_bytes bigint;
CREATE INDEX IF NOT EXISTS uml_project_gallery_idx ON uml_project(updated_at DESC,id) WHERE listed AND deleted_at IS NULL;
CREATE TABLE IF NOT EXISTS uml_storage_override (
 user_id text PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
 limit_bytes bigint NOT NULL CHECK(limit_bytes BETWEEN 0 AND 9007199254740991)
);
`;
export const projectSchema = `
CREATE TABLE IF NOT EXISTS uml_project (
 id uuid PRIMARY KEY,
 owner_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
 client_id text NOT NULL,
 name text NOT NULL CHECK(length(name) BETWEEN 1 AND 80),
 description text NOT NULL DEFAULT '' CHECK(length(description)<=200),
 snapshot jsonb NOT NULL,
 revision integer NOT NULL DEFAULT 1,
 updated_at timestamptz NOT NULL DEFAULT now(),
 deleted_at timestamptz,
 public_hash text UNIQUE,
 UNIQUE(owner_id,client_id)
);
${workspaceSchema}
CREATE INDEX IF NOT EXISTS uml_project_owner_idx ON uml_project(owner_id,updated_at DESC);
CREATE TABLE IF NOT EXISTS uml_project_member(
 project_id uuid NOT NULL REFERENCES uml_project(id) ON DELETE CASCADE,
 user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
 role text NOT NULL CHECK(role IN ('viewer','editor')),
 PRIMARY KEY(project_id,user_id)
);
CREATE INDEX IF NOT EXISTS uml_project_member_user_idx ON uml_project_member(user_id);
CREATE TABLE IF NOT EXISTS uml_project_version(
 project_id uuid NOT NULL REFERENCES uml_project(id) ON DELETE CASCADE,
 revision integer NOT NULL,
 snapshot jsonb NOT NULL,
 name text NOT NULL,
 description text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(project_id,revision)
);
`;
