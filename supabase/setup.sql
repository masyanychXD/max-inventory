-- Выполнить целиком в Supabase → SQL Editor → New query.
create table if not exists public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 100),
  quantity integer not null default 0 check (quantity >= 0),
  category text not null default 'Без категории',
  room text not null default '',
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Добавляем колонку и в уже существующую таблицу.
alter table public.inventory_items add column if not exists room text not null default '';

alter table public.inventory_items enable row level security;

-- Открытый доступ без регистрации: любой, у кого есть адрес проекта и anon key,
-- может читать и менять записи. Не храните здесь чувствительные данные.
drop policy if exists "Public can read inventory" on public.inventory_items;
create policy "Public can read inventory"
on public.inventory_items for select to anon, authenticated using (true);

drop policy if exists "Public can add inventory" on public.inventory_items;
create policy "Public can add inventory"
on public.inventory_items for insert to anon, authenticated
with check (true);

drop policy if exists "Public can update inventory" on public.inventory_items;
create policy "Public can update inventory"
on public.inventory_items for update to anon, authenticated
using (true) with check (true);

drop policy if exists "Public can delete inventory" on public.inventory_items;
create policy "Public can delete inventory"
on public.inventory_items for delete to anon, authenticated using (true);

-- Атомарное изменение количества: параллельные нажатия не перетирают друг друга.
create or replace function public.change_inventory_quantity(item_id uuid, amount integer)
returns void
language plpgsql
security invoker
as $$
begin
  update public.inventory_items
  set quantity = greatest(0, quantity + amount),
      updated_at = now()
  where id = item_id;
end;
$$;

grant execute on function public.change_inventory_quantity(uuid, integer) to anon, authenticated;

-- Включаем таблицу в Supabase Realtime.
do $$
begin
  alter publication supabase_realtime add table public.inventory_items;
exception when duplicate_object then null;
when undefined_object then null;
end $$;
