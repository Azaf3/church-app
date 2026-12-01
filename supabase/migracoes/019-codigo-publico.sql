-- código fixo de cada dizimista/ofertante pra relação divulgada sem nomes (ex.: C-4827)
-- sorteado (não segue ordem alfabética), único na igreja e nunca muda
alter table igreja.contribuintes add column if not exists cod_publico text;

create or replace function igreja.sortear_cod_publico(p_igreja uuid) returns text
language plpgsql as $$
declare c text;
begin
  loop
    c := 'C-' || (1000 + floor(random() * 9000))::int;
    exit when not exists (select 1 from igreja.contribuintes where igreja_id = p_igreja and cod_publico = c);
  end loop;
  return c;
end $$;

create or replace function igreja.dar_cod_publico() returns trigger
language plpgsql as $$
begin
  if new.cod_publico is null then new.cod_publico := igreja.sortear_cod_publico(new.igreja_id); end if;
  return new;
end $$;

drop trigger if exists cod_publico on igreja.contribuintes;
create trigger cod_publico before insert on igreja.contribuintes
  for each row execute function igreja.dar_cod_publico();

-- quem já está na relação ganha o código agora (um por um, pra não repetir)
do $$
declare r record;
begin
  for r in select id, igreja_id from igreja.contribuintes where cod_publico is null loop
    update igreja.contribuintes set cod_publico = igreja.sortear_cod_publico(r.igreja_id) where id = r.id;
  end loop;
end $$;

create unique index if not exists contribuintes_cod_publico on igreja.contribuintes (igreja_id, cod_publico);
