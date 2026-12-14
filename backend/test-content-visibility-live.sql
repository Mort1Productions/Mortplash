-- Rollback-only: test default private and edited content review.
begin;
do $test$
declare row_id text; v text;
begin
 insert into mortplash_private.quiz_questions(id,category,en,nb,correct)
 values('__privacy_test__','general','{"question":"Private test","options":["A","B","C","D"]}','{"question":"Privat test","options":["A","B","C","D"]}',0);
 select visibility into v from mortplash_private.quiz_questions where id='__privacy_test__';
 if v<>'private' then raise exception 'New content must be private';end if;
 update mortplash_private.quiz_questions set visibility='public' where id='__privacy_test__';
 update mortplash_private.quiz_questions set en=jsonb_set(en,'{question}','"Edited test"') where id='__privacy_test__';
 select visibility into v from mortplash_private.quiz_questions where id='__privacy_test__';
 if v<>'private' then raise exception 'Edited content must be private';end if;
 if position('visibility=''public''' in pg_get_functiondef('mortplash_private.quiz_start(text)'::regprocedure))=0 then raise exception 'Public selector missing';end if;
end
$test$;
select 'Privacy review tests passed' as result;
rollback;
