-- Sternstunden – Momente in den Kreisen von Familio teilen
--
-- Einmal im Supabase-Dashboard unter "SQL Editor" einfügen und "Run" drücken.
-- Das Skript kann gefahrlos noch einmal ausgeführt werden (z. B. nach einem Update).
--
-- Sternstunden nutzt dieselben Kreise wie „Einkaufsliste“ und „Familio“
-- (sk_families / sk_members): Ein Kreis hat EINEN Code, der in allen drei Apps gilt.
-- Eigene Tabellen, damit Familio nichts davon laden muss:
--
--   st_records   geteilte Momente ("moment") und Mitleuchten ("licht")
--   st_images    ein verkleinertes Foto je Moment
--
-- An den Tabellen und Funktionen von Einkaufsliste und Familio ändert dieses
-- Skript NICHTS.
--
-- Sicherheit: KEIN direkter Zugriff auf die Tabellen (RLS ohne Policies, Rechte
-- entzogen). Alles läuft über die Funktionen unten, die jedes Mal prüfen, ob das
-- anfragende Gerät Mitglied des Kreises ist. Ändern und löschen darf einen Moment
-- nur das Gerät, das ihn geteilt hat – oder jemand im Kreis, wenn dieses Gerät
-- nicht mehr dazugehört (z. B. nach einem Handywechsel).

do $$
begin
  if to_regclass('public.sk_families') is null
     or to_regprocedure('public.sk_is_member(uuid)') is null then
    raise exception 'Bitte zuerst supabase/sparkorb_familie.sql der Einkaufsliste ausführen.';
  end if;
end
$$;

-- ------------------------------------------------------------------ Tabellen

create table if not exists public.st_records (
  id          text primary key,
  family_id   uuid not null references public.sk_families (id) on delete cascade,
  owner       uuid not null,
  kind        text not null,
  data        jsonb not null,
  updated_at  bigint not null,          -- Zeitstempel der App (ms): neueste Änderung gewinnt
  changed_at  timestamptz not null default clock_timestamp()  -- Serverzeit für den Abgleich
);
create index if not exists st_records_family_changed on public.st_records (family_id, changed_at);

create table if not exists public.st_images (
  id          text primary key references public.st_records (id) on delete cascade,
  family_id   uuid not null references public.sk_families (id) on delete cascade,
  data        text not null,
  changed_at  timestamptz not null default clock_timestamp()
);
create index if not exists st_images_family on public.st_images (family_id);

alter table public.st_records enable row level security;
alter table public.st_images  enable row level security;
revoke all on public.st_records, public.st_images from anon, authenticated;

-- Darf das anfragende Gerät diesen Eintrag ändern?
create or replace function public.st_can_edit(p_owner uuid, p_family uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_owner = auth.uid()
      or not exists (select 1 from public.sk_members m
                      where m.family_id = p_family and m.user_id = p_owner);
$$;

-- ------------------------------------------------------------------ Abgleich
--
-- p_req = {"families": [{"id": "<uuid>", "since": "<Serverzeit oder null>",
--                        "records": [{"id", "k", "upd", "del"?, …}]}]}
-- Antwort: {"now": Serverzeit, "families": [{"id", "name", "join_code",
--           "members": [{"id","name"}], "records": [{…, "by": Gerät}]}
--           oder {"id", "error": "SK_NO_MEMBER"}]}

create or replace function public.st_sync(p_req jsonb)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now    timestamptz := clock_timestamp();
  v_out    jsonb := '[]'::jsonb;
  v_fams   jsonb := coalesce(p_req->'families', '[]'::jsonb);
  f        jsonb;
  v_fam    uuid;
  v_since  timestamptz;
  v_recs   jsonb;
  v_total  int := 0;
begin
  if auth.uid() is null then
    raise exception 'SK_NO_AUTH';
  end if;
  if jsonb_typeof(v_fams) <> 'array' then
    raise exception 'SK_BAD_DATA';
  end if;
  if jsonb_array_length(v_fams) > 30 then
    raise exception 'SK_TOO_MANY';
  end if;

  for f in select value from jsonb_array_elements(v_fams) loop
    if jsonb_typeof(f) <> 'object' then
      continue;
    end if;
    begin
      v_fam := (f->>'id')::uuid;
    exception when others then
      continue;
    end;
    if v_fam is null then
      continue;
    end if;
    if not public.sk_is_member(v_fam) then
      v_out := v_out || jsonb_build_array(jsonb_build_object('id', v_fam, 'error', 'SK_NO_MEMBER'));
      continue;
    end if;

    v_recs := coalesce(f->'records', '[]'::jsonb);
    if jsonb_typeof(v_recs) <> 'array' then
      raise exception 'SK_BAD_DATA';
    end if;
    v_total := v_total + jsonb_array_length(v_recs);
    if v_total > 1000 then
      raise exception 'SK_TOO_MANY';
    end if;

    if jsonb_array_length(v_recs) > 0 then
      insert into public.st_records as t (id, family_id, owner, kind, data, updated_at)
      select distinct on (e->>'id') e->>'id', v_fam, auth.uid(), e->>'k', e - 'by', (e->>'upd')::bigint
        from (select value as e from jsonb_array_elements(v_recs)
               where jsonb_typeof(value) = 'object') as x
       where e->>'k' in ('moment', 'licht')
         and e->>'id' ~ '^[A-Za-z0-9_-]{8,80}$'
         and e->>'upd' ~ '^[0-9]{1,15}$'
         and length(e::text) <= 6000
       order by e->>'id', (e->>'upd')::bigint desc
      on conflict (id) do update
         set data = excluded.data,
             owner = excluded.owner,
             updated_at = excluded.updated_at,
             changed_at = clock_timestamp()
       where t.family_id = excluded.family_id and t.kind = excluded.kind
         and t.updated_at < excluded.updated_at
         and public.st_can_edit(t.owner, t.family_id);

      -- Fotos gelöschter Momente oder entfernter Bilder aufräumen.
      delete from public.st_images i
       using public.st_records r
       where r.id = i.id and i.family_id = v_fam
         and (r.data ? 'del' or not r.data ? 'img');
    end if;

    begin
      v_since := coalesce((f->>'since')::timestamptz, '-infinity'::timestamptz);
    exception when others then
      v_since := '-infinity'::timestamptz;
    end;

    v_out := v_out || jsonb_build_array(jsonb_build_object(
      'id', v_fam,
      'name', (select fam.name from public.sk_families fam where fam.id = v_fam),
      'join_code', (select fam.join_code from public.sk_families fam where fam.id = v_fam),
      'members', coalesce((select jsonb_agg(jsonb_build_object('id', m.user_id, 'name', m.display_name)
                                            order by m.joined_at)
                             from public.sk_members m where m.family_id = v_fam), '[]'::jsonb),
      'records', coalesce((select jsonb_agg(r.data || jsonb_build_object('by', r.owner)
                                            order by r.changed_at)
                             from public.st_records r
                            where r.family_id = v_fam and r.changed_at > v_since), '[]'::jsonb)
    ));

    -- Gelöschtes nach 180 Tagen endgültig entfernen (Geräte, die länger weg
    -- waren, holen beim nächsten Abgleich ohnehin alles neu).
    delete from public.st_records r
     where r.family_id = v_fam and r.data ? 'del'
       and r.changed_at < now() - interval '180 days';
  end loop;

  return json_build_object('now', v_now, 'families', v_out);
end
$$;

-- ------------------------------------------------------------------ Fotos

create or replace function public.st_image_put(p_family uuid, p_id text, p_data text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.sk_is_member(p_family) then
    raise exception 'SK_NO_MEMBER';
  end if;
  if p_data is null or left(p_data, 23) <> 'data:image/jpeg;base64,' then
    raise exception 'SK_BAD_DATA';
  end if;
  if length(p_data) > 300000
     or (select count(*) from public.st_images i where i.family_id = p_family) >= 1500 then
    raise exception 'SK_TOO_MANY';
  end if;
  if not exists (select 1 from public.st_records r
                  where r.id = p_id and r.family_id = p_family and r.kind = 'moment'
                    and not r.data ? 'del' and public.st_can_edit(r.owner, r.family_id)) then
    return false;
  end if;
  insert into public.st_images as i (id, family_id, data) values (p_id, p_family, p_data)
  on conflict (id) do update set data = excluded.data, changed_at = clock_timestamp();
  return true;
end
$$;

create or replace function public.st_image_get(p_family uuid, p_id text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.sk_is_member(p_family) then
    raise exception 'SK_NO_MEMBER';
  end if;
  return (select i.data from public.st_images i where i.id = p_id and i.family_id = p_family);
end
$$;

-- Prüft, ob dieses Skript eingespielt ist.
create or replace function public.st_version()
returns int
language sql
stable
set search_path = ''
as $$ select 1 $$;

-- ------------------------------------------------------------------ Rechte

revoke all on function public.st_can_edit(uuid, uuid)          from public, anon, authenticated;
revoke all on function public.st_sync(jsonb)                   from public, anon;
revoke all on function public.st_image_put(uuid, text, text)   from public, anon;
revoke all on function public.st_image_get(uuid, text)         from public, anon;
grant execute on function public.st_sync(jsonb)                 to authenticated;
grant execute on function public.st_image_put(uuid, text, text) to authenticated;
grant execute on function public.st_image_get(uuid, text)       to authenticated;
grant execute on function public.st_version()                   to anon, authenticated;

notify pgrst, 'reload schema';
