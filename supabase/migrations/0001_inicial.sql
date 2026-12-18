-- VisaFit: banco próprio (projeto Supabase "visafit"). Só o servidor acessa, com a
-- chave service_role; RLS ligado e sem policies bloqueia o acesso público (anon).

-- Sessões: toda conversa iniciada. Quem não envia o contato fica como parcial.
create table if not exists public.sessions (
  id text primary key,                         -- id gerado no navegador
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  nome text,
  etapa text,                                  -- última pergunta respondida
  answers jsonb not null default '{}'::jsonb,
  profile jsonb not null default '{}'::jsonb,  -- campos no formato do VisaMatch (S.profile)
  utm jsonb not null default '{}'::jsonb,
  status text not null default 'parcial' check (status in ('parcial', 'completo')),
  lead_id uuid
);

-- Leads: quem enviou e-mail e WhatsApp para ver o diagnóstico.
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  session_id text references public.sessions(id) on delete set null,
  nome text not null,
  email text not null,
  whatsapp text not null,
  visto text,                                  -- caminho principal
  score integer,
  classificacao text,                          -- Alta / Moderada / Em Desenvolvimento / Incompatível
  partner text,                                -- liv / phoenix (regra do VisaMatch)
  vistos jsonb not null default '[]'::jsonb,   -- notas de todos os vistos
  profile jsonb not null default '{}'::jsonb,
  answers jsonb not null default '{}'::jsonb,
  diagnosis jsonb not null default '{}'::jsonb,
  utm jsonb not null default '{}'::jsonb,
  report_token text not null unique default encode(extensions.gen_random_bytes(18), 'hex'), -- link privado do relatório
  pdf_path text,                               -- caminho no bucket "relatorios"
  hubspot_contact_id text,
  hubspot_status text not null default 'pendente' check (hubspot_status in ('pendente', 'enviado', 'erro', 'ignorado')),
  hubspot_error text,
  hubspot_synced_at timestamptz
);
create index if not exists leads_email_idx on public.leads (lower(email));
create index if not exists leads_created_idx on public.leads (created_at desc);
create index if not exists sessions_updated_idx on public.sessions (updated_at desc);
create index if not exists sessions_status_idx on public.sessions (status);

-- Funil: view, start, step, lead, report_open, pdf_download, whatsapp_share.
create table if not exists public.events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  session_id text,
  event text not null,
  data jsonb not null default '{}'::jsonb
);
create index if not exists events_created_idx on public.events (created_at desc);
create index if not exists events_event_idx on public.events (event);

create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;
drop trigger if exists sessions_touch on public.sessions;
create trigger sessions_touch before update on public.sessions for each row execute function public.touch_updated_at();
drop trigger if exists leads_touch on public.leads;
create trigger leads_touch before update on public.leads for each row execute function public.touch_updated_at();

alter table public.sessions enable row level security;
alter table public.leads enable row level security;
alter table public.events enable row level security;

-- PDFs dos relatórios: bucket privado, lido só pelo servidor.
insert into storage.buckets (id, name, public) values ('relatorios', 'relatorios', false)
on conflict (id) do nothing;
