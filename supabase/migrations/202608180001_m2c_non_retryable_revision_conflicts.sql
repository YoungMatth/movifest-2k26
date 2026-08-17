-- M2C: revision mismatches are expected application conflicts, not database
-- serialization failures. SQLSTATE 40001 invites infrastructure-level retries
-- and can turn a fast stale-write rejection into an upstream timeout.
-- PostgREST reserves PT409 for an explicit HTTP 409 response.
do $$
declare
  function_signature regprocedure := 'public.execute_match_command(uuid,text,integer,uuid,uuid,integer,text,text)'::regprocedure;
  function_definition text;
begin
  select pg_get_functiondef(function_signature) into function_definition;

  if position('errcode = ''PT409''' in function_definition) > 0 then
    return;
  end if;

  if position('errcode = ''40001''' in function_definition) = 0 then
    raise exception 'Expected execute_match_command revision-conflict contract was not found.';
  end if;

  function_definition := replace(
    function_definition,
    'errcode = ''40001''',
    'errcode = ''PT409'''
  );
  execute function_definition;
end
$$;

