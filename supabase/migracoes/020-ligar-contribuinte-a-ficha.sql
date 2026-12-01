-- quando uma ficha de membro é criada (ou tem o nome corrigido), liga sozinha ao dizimista/ofertante
-- de mesmo nome que ainda não tem ficha. O código da relação (cod_publico) continua o mesmo.
create or replace function igreja.nome_chave(t text) returns text
language sql immutable as $$
  select regexp_replace(translate(lower(trim(coalesce(t, ''))),
    'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn'), '\s+', ' ', 'g')
$$;

create or replace function igreja.ligar_contribuinte() returns trigger
language plpgsql security definer set search_path = igreja, public as $$
declare alvo uuid;
begin
  if new.nome is null or (tg_op = 'UPDATE' and igreja.nome_chave(new.nome) = igreja.nome_chave(old.nome)) then return new; end if;
  -- só liga se houver exatamente um contribuinte sem ficha com esse nome (evita trocar homônimos)
  select min(c.id::text)::uuid into alvo from igreja.contribuintes c
   where c.igreja_id = new.igreja_id and c.pessoa_id is null
     and igreja.nome_chave(regexp_replace(coalesce(c.nome, c.codigo), '\s*\((dízimos|ofertas)\)$', '')) = igreja.nome_chave(new.nome)
  having count(*) = 1;
  if alvo is not null and not exists (select 1 from igreja.contribuintes where pessoa_id = new.id) then
    update igreja.contribuintes set pessoa_id = new.id where id = alvo;
  end if;
  return new;
end $$;

drop trigger if exists ligar_contribuinte on igreja.pessoas;
create trigger ligar_contribuinte after insert or update of nome on igreja.pessoas
  for each row execute function igreja.ligar_contribuinte();

-- quem já tem ficha e está na relação com o mesmo nome, mas sem ligação: liga agora
update igreja.contribuintes c set pessoa_id = p.id
  from igreja.pessoas p
 where c.pessoa_id is null and p.igreja_id = c.igreja_id
   and igreja.nome_chave(regexp_replace(coalesce(c.nome, c.codigo), '\s*\((dízimos|ofertas)\)$', '')) = igreja.nome_chave(p.nome)
   and not exists (select 1 from igreja.contribuintes x where x.pessoa_id = p.id)
   and (select count(*) from igreja.pessoas p2 where p2.igreja_id = p.igreja_id and igreja.nome_chave(p2.nome) = igreja.nome_chave(p.nome)) = 1
   and (select count(*) from igreja.contribuintes c2 where c2.igreja_id = c.igreja_id and c2.pessoa_id is null
         and igreja.nome_chave(regexp_replace(coalesce(c2.nome, c2.codigo), '\s*\((dízimos|ofertas)\)$', '')) = igreja.nome_chave(p.nome)) = 1
returning c.cod_publico, p.nome;
