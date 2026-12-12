-- Migration 009, relecture de sécurité V1, S-2 : marqueur de l'instance (CONCEPTION.md DC-96).
-- Crée la table instance, au plus une ligne : « dev » ou « reel ». Ce fichier ne pose AUCUNE valeur :
-- le dev reçoit la sienne par supabase/dev/001_marqueur_dev_DEV_SEULEMENT.sql, le réel à la mise en service
-- (tranche 10) par : insert into public.instance (nature) values ('reel');
-- Le SQL de restauration s'arrête dès sa première ligne si la base ne porte pas le marqueur de la sauvegarde.
-- Aucune donnée existante n'est touchée. Rejouable.

create table if not exists public.instance (
  une_seule boolean primary key default true check (une_seule),
  nature text not null check (nature in ('dev', 'reel'))
);

-- Personne ne le lit ni ne l'écrit par l'API, pas même un membre : seule la clé secrète (service_role) le voit.
alter table public.instance enable row level security;
revoke all on public.instance from public, anon, authenticated;
grant all on public.instance to service_role;
