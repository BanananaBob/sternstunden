-- Prüft supabase/sternstunden.sql gegen eine lokale Datenbank (auth.uid() = Einstellung test.uid).
\set ON_ERROR_STOP on
\pset format unaligned
\pset tuples_only on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-00000000000a'),('00000000-0000-0000-0000-00000000000b'),('00000000-0000-0000-0000-00000000000c');
create temp table v(k text primary key, x text);
grant all on v to authenticated;
create function pg_temp.ok(b boolean, t text) returns void language plpgsql as $$ begin if b is distinct from true then raise exception 'FEHLER: %', t; end if; raise notice 'ok: %', t; end $$;
set local role authenticated;
set local test.uid='00000000-0000-0000-0000-00000000000a';
insert into v select 'f', public.sk_create_family('Test','Anna')->>'family_id';
insert into v select 'c', (public.st_sync(jsonb_build_object('families',jsonb_build_array(jsonb_build_object('id',(select x from v where k='f')))))->'families'->0->>'join_code');
insert into v select 'r', public.st_sync(jsonb_build_object('families',jsonb_build_array(jsonb_build_object('id',(select x from v where k='f'),'records',
 '[{"id":"moment-0001","k":"moment","upd":100,"text":"Hallo","img":1},{"id":"kurz","k":"moment","upd":1},{"id":"falschart1","k":"task","upd":1},{"id":"moment-0002","k":"moment","upd":"x"}]'::jsonb))));
select pg_temp.ok(jsonb_array_length((select x::jsonb from v where k='r')->'families'->0->'records')=1,'nur gültige Einträge angenommen');
select pg_temp.ok(((select x::jsonb from v where k='r')->'families'->0->'records'->0->>'by')='00000000-0000-0000-0000-00000000000a','Eigentümer gesetzt');
select pg_temp.ok(public.st_image_put((select x::uuid from v where k='f'),'moment-0001','data:image/jpeg;base64,AAAA'),'Foto speichern');
-- Fremder
set local test.uid='00000000-0000-0000-0000-00000000000c';
select pg_temp.ok(public.st_sync(jsonb_build_object('families',jsonb_build_array(jsonb_build_object('id',(select x from v where k='f')))))->'families'->0->>'error'='SK_NO_MEMBER','Fremde sehen nichts');
do $$ begin perform public.st_image_get((select x::uuid from v where k='f'),'moment-0001'); raise exception 'FEHLER: Fremder bekam Foto'; exception when others then if sqlerrm<>'SK_NO_MEMBER' then raise; end if; raise notice 'ok: Fremde bekommen kein Foto'; end $$;
do $$ begin perform 1 from public.st_records; raise exception 'FEHLER: direkter Zugriff'; exception when insufficient_privilege then raise notice 'ok: kein direkter Tabellenzugriff'; end $$;
-- Mitglied b
set local test.uid='00000000-0000-0000-0000-00000000000b';
select pg_temp.ok((public.sk_join_family((select x from v where k='c'),'Ben')->>'family_id')=(select x from v where k='f'),'Beitritt mit Kreis-Code');
insert into v select 'r2', public.st_sync(jsonb_build_object('families',jsonb_build_array(jsonb_build_object('id',(select x from v where k='f'),'records',
 '[{"id":"moment-0001","k":"moment","upd":999,"text":"gekapert","del":1},{"id":"licht-0001","k":"licht","upd":5,"to":"moment-0001"}]'::jsonb))));
select pg_temp.ok((select string_agg(r->>'text',',') from jsonb_array_elements((select x::jsonb from v where k='r2')->'families'->0->'records') r)='Hallo','Fremden Moment nicht veränderbar');
select pg_temp.ok(jsonb_array_length((select x::jsonb from v where k='r2')->'families'->0->'records')=2,'Mitleuchten gespeichert');
select pg_temp.ok(public.st_image_get((select x::uuid from v where k='f'),'moment-0001')='data:image/jpeg;base64,AAAA','Mitglied sieht Foto');
select pg_temp.ok(not public.st_image_put((select x::uuid from v where k='f'),'moment-0001','data:image/jpeg;base64,BBBB'),'Fremdes Foto nicht ersetzbar');
-- neue Kennung von a: a verlässt, b darf danach aufräumen
set local test.uid='00000000-0000-0000-0000-00000000000a';
select public.sk_leave_family((select x::uuid from v where k='f'));
set local test.uid='00000000-0000-0000-0000-00000000000b';
insert into v select 'r3', public.st_sync(jsonb_build_object('families',jsonb_build_array(jsonb_build_object('id',(select x from v where k='f'),'records','[{"id":"moment-0001","k":"moment","upd":1000,"del":1}]'::jsonb))));
select pg_temp.ok(exists(select 1 from jsonb_array_elements((select x::jsonb from v where k='r3')->'families'->0->'records') r where r->>'id'='moment-0001' and r ? 'del'),'Verwaister Moment löschbar');
select pg_temp.ok(public.st_image_get((select x::uuid from v where k='f'),'moment-0001') is null,'Foto mit gelöscht');
set local role anon;
do $$ begin perform public.st_sync('{}'); raise exception 'FEHLER: anon'; exception when insufficient_privilege then raise notice 'ok: ohne Anmeldung kein Abgleich'; end $$;
rollback;
