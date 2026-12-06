CREATE TABLE IF NOT EXISTS public.users (
    id text PRIMARY KEY, username text NOT NULL, fullname text NOT NULL,
    email text UNIQUE NOT NULL, password text NOT NULL
);
CREATE TABLE IF NOT EXISTS public.password_reset_tokens (
    ticket text PRIMARY KEY, owner text REFERENCES public.users(id) ON DELETE CASCADE,
    code text, attempts integer DEFAULT 0, expires timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS public.files (
    owner text REFERENCES public.users(id) ON DELETE CASCADE,
    name text NOT NULL, size_bytes bigint NOT NULL, PRIMARY KEY(owner,name)
);
