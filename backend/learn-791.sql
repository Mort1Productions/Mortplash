-- Learn-only score scale: five coins per correct answer, including existing progress.
-- No table writes, no unlock or question changes, existing privileges preserved.
create or replace function mortplash_private.learn_view(_id uuid) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object('profile',jsonb_build_object('id',id,'name',name,'correct',correct_count,'attempts',attempts,'difficulty',difficulty,'avatar',avatar_id,'unlocked',mortplash_private.learn_unlocked(correct_count),'categories',categories,'age',age_level,'subject',subject,'coins',correct_count::bigint*5,'thresholds',mortplash_private.learn_thresholds()),
 'question',jsonb_build_object('id',question_id,'prompt',prompt,'options',options,'reverse',reverse_word,'labels',labels) ||
 case when selected is not null then jsonb_build_object('selected',selected,'correct',feedback_correct,'answer',answer,'unlockedNow',unlocked_now) else '{}'::jsonb end)
 from mortplash_private.learn_profiles where id=_id
$$;

