-- Run this SQL in your Supabase Dashboard -> SQL Editor
-- 1) Create table to manage Photobooth rooms and photo storage paths
create table if not exists public.photobooth_rooms (
  id text primary key,
  layout text not null,
  seam_style text not null,
  frame_theme text not null,
  filter_a text not null,
  filter_b text,
  creator_name text not null,
  friend_name text,
  city_a text not null,
  city_b text,
  song_lyric text not null,
  song_id text not null,
  caption text not null,
  photos_a_paths jsonb not null default '[]'::jsonb,
  photos_b_paths jsonb,
  status text not null default 'waiting' check (status in ('waiting', 'completed')),
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  expires_at timestamptz not null
);

create index if not exists idx_photobooth_rooms_expires_at
  on public.photobooth_rooms (expires_at);

-- 2) Lock down direct public access via RLS:
-- Only backend API routes (using SUPABASE_SERVICE_ROLE_KEY) can read/write rooms
-- after validating the 6-character Room Code and expiration timestamp.
alter table public.photobooth_rooms enable row level security;

-- 3) Create private Storage bucket for room photos (public = false)
insert into storage.buckets (id, name, public)
values ('photobooth-photos', 'photobooth-photos', false)
on conflict (id) do update set public = false;
