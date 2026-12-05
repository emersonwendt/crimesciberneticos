-- crimesciberneticos.com.br · base de jurisprudência sobre crimes cibernéticos
-- Aplicar no SQL Editor do Supabase (uma vez). Idempotente onde possível.
-- Aplicado em 05/12/2026 no projeto crimesciberneticos (ref ylmxtozwjeloizhjzhyh, org LattesIA, sa-east-1).
-- Carga inicial das 51 decisões feita com a extensão http lendo https://crimesciberneticos.com.br/data/ementas.json
-- (002_carga_inicial.sql é a alternativa equivalente em INSERTs).
-- Desenho combinado entre Emerson Wendt e Willian Wistuba em 05/12/2026:
--   * uma linha por decisão, com número CNJ único;
--   * gravação só por editores (login próprio); leitura pública por uma view sem campos internos;
--   * o público vê tudo que não foi rejeitado, com selo do status;
--   * inteiro teor guardado em bucket PRIVADO (contém nomes de partes).

-- 1. Editores (quem pode gravar). Preencher com o user_id de cada um depois de criar o login.
create table if not exists public.jur_editores (
  user_id uuid primary key references auth.users(id) on delete cascade,
  nome text not null,
  criado_em timestamptz not null default now()
);
alter table public.jur_editores enable row level security;

-- security definer: consulta a lista sem passar pelo RLS (evita recursão)
create or replace function public.jur_eh_editor() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.jur_editores where user_id = auth.uid());
$$;

drop policy if exists "editor lê a lista" on public.jur_editores;
create policy "editor lê a lista" on public.jur_editores for select to authenticated
  using (public.jur_eh_editor());

-- 2. Decisões
create table if not exists public.jur_decisoes (
  id               text primary key,                 -- slug, ex.: stj-resp-1971049
  -- identificação
  tribunal         text not null,                    -- STF, STJ, TJSP, TRF4...
  esfera           text not null check (esfera in ('superior','estadual','federal','outra')),
  uf               text,                             -- UF do tribunal (null para STF/STJ)
  orgao            text,                             -- órgão julgador
  classe           text,
  numero           text,                             -- como publicado; null só em segredo de justiça (aí a url é obrigatória)
  numero_cnj       text,                             -- só dígitos (20), chave de deduplicação
  relator          text,
  data_julgamento  date,
  data_publicacao  date,
  veiculo_publicacao text,                           -- DJe, DJEN, Informativo n. X...
  url              text,                             -- link oficial
  -- conteúdo
  ementa           text,                             -- texto oficial literal
  resumo_ia        text,                             -- resumo gerado por IA (sempre rotulado no site)
  teses            text[] not null default '{}',     -- teses (síntese editorial)
  eixo             text not null,                    -- nome do eixo do vocabulário
  temas            text[] not null default '{}',
  dispositivos     text[] not null default '{}',
  -- arquivo (bucket privado jur-decisoes)
  arquivo_path     text,
  arquivo_sha256   text,
  -- controle
  origem           text not null check (origem in ('manual','automatica','migracao')),
  status           text not null default 'ia_nao_revisado'
                   check (status in ('ia_nao_revisado','conferido_na_fonte','revisado','rejeitado')),
  fonte_conferencia text,
  modelo_ia        text,
  revisado_por     text,
  revisado_em      timestamptz,
  motivo_rejeicao  text,
  notas            text,
  criado_por       uuid default auth.uid(),
  criado_em        timestamptz not null default now(),
  atualizado_em    timestamptz not null default now(),
  constraint jur_numero_ou_url check (numero is not null or url is not null)
);
create unique index if not exists jur_decisoes_cnj_uk on public.jur_decisoes (numero_cnj) where numero_cnj is not null;
create index if not exists jur_decisoes_trib_idx on public.jur_decisoes (tribunal);
create index if not exists jur_decisoes_status_idx on public.jur_decisoes (status);
create index if not exists jur_decisoes_data_idx on public.jur_decisoes (data_julgamento desc);

create or replace function public.jur_toca_atualizado() returns trigger language plpgsql set search_path = public as $$
begin new.atualizado_em := now(); return new; end $$;
drop trigger if exists jur_decisoes_atualizado on public.jur_decisoes;
create trigger jur_decisoes_atualizado before update on public.jur_decisoes
  for each row execute function public.jur_toca_atualizado();

alter table public.jur_decisoes enable row level security;
-- Sem política para anon: o público lê pela view abaixo.
drop policy if exists "editores leem" on public.jur_decisoes;
drop policy if exists "editores gravam" on public.jur_decisoes;
drop policy if exists "editores alteram" on public.jur_decisoes;
create policy "editores leem"    on public.jur_decisoes for select to authenticated using (public.jur_eh_editor());
create policy "editores gravam"  on public.jur_decisoes for insert to authenticated with check (public.jur_eh_editor());
create policy "editores alteram" on public.jur_decisoes for update to authenticated using (public.jur_eh_editor()) with check (public.jur_eh_editor());
-- Exclusão: não há política; para tirar do ar, use status = 'rejeitado' (fica o histórico).

-- 3. View pública (sem arquivo, hash, notas internas nem ids de usuário)
create or replace view public.jur_publico as
  select id, tribunal, esfera, uf, orgao, classe, numero, numero_cnj, relator,
         data_julgamento, data_publicacao, veiculo_publicacao, url,
         ementa, resumo_ia, teses, eixo, temas, dispositivos,
         origem, status, fonte_conferencia, revisado_em, atualizado_em
    from public.jur_decisoes
   where status <> 'rejeitado';
grant select on public.jur_publico to anon, authenticated;

-- Permissões da API (o projeto foi criado sem "Grant API access to new tables automatically")
grant usage on schema public to anon, authenticated, service_role;
revoke all on public.jur_decisoes, public.jur_editores from anon;
grant select, insert, update on public.jur_decisoes to authenticated;
grant select on public.jur_editores to authenticated;
grant all on public.jur_decisoes, public.jur_editores to service_role;
grant select on public.jur_publico to service_role;
grant execute on function public.jur_eh_editor() to authenticated;

-- 4. Bucket privado para o inteiro teor
insert into storage.buckets (id, name, public)
  values ('jur-decisoes', 'jur-decisoes', false)
  on conflict (id) do update set public = false;
drop policy if exists "editores leem arquivos" on storage.objects;
drop policy if exists "editores enviam arquivos" on storage.objects;
create policy "editores leem arquivos" on storage.objects for select to authenticated
  using (bucket_id = 'jur-decisoes' and public.jur_eh_editor());
create policy "editores enviam arquivos" on storage.objects for insert to authenticated
  with check (bucket_id = 'jur-decisoes' and public.jur_eh_editor());

-- 5. Depois de criar os logins (Authentication → Users), cadastre os editores:
-- insert into public.jur_editores (user_id, nome) values
--   ('<uuid do Emerson>', 'Emerson Wendt'),
--   ('<uuid do Willian>', 'Willian Wistuba');
