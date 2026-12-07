-- perguntas do cartão "Prezado visitante" na ficha do visitante
alter table igreja.pessoas
  add column if not exists estado_civil text,
  add column if not exists instagram text,
  add column if not exists faixa_etaria text check (faixa_etaria in ('crianca','adolescente','jovem','adulto','idoso')),
  add column if not exists frequenta_igreja boolean,
  add column if not exists outra_igreja text,
  add column if not exists interesses text[] not null default '{}',
  add column if not exists visita_dia date,
  add column if not exists visita_horario text;

-- quem marca "quero receber uma visita" vira tarefa "entrar em contato" no Meu dia do pastor
-- (roda depois de proteger_ficha, que segura essas colunas pra quem não é da equipe)
create or replace function igreja.visitante_quer_visita() returns trigger
language plpgsql security definer set search_path = igreja, public as $$
declare v_pastor uuid;
begin
  if not ('visita' = any(coalesce(new.interesses, '{}'))) then return new; end if;
  if tg_op = 'UPDATE' and 'visita' = any(coalesce(old.interesses, '{}'))
     and new.visita_dia is not distinct from old.visita_dia and new.visita_horario is not distinct from old.visita_horario then
    return new;
  end if;
  new.proximo_passo := 'Entrar em contato: quer receber visita'
    || coalesce(' em ' || to_char(new.visita_dia, 'DD/MM'), '')
    || coalesce(' às ' || nullif(trim(new.visita_horario), ''), '');
  new.prazo := current_date;
  if new.responsavel_id is null then
    select e.user_id into v_pastor from igreja.equipe e
     where e.igreja_id = new.igreja_id and e.user_id is not null
     order by (e.papel = 'pastor' or coalesce(e.titulo, '') ilike '%pastor%') desc, (e.papel = 'admin') desc, e.criado_em
     limit 1;
    new.responsavel_id := v_pastor;
  end if;
  return new;
end $$;

drop trigger if exists visitante_quer_visita on igreja.pessoas;
create trigger visitante_quer_visita before insert or update on igreja.pessoas
  for each row execute function igreja.visitante_quer_visita();
