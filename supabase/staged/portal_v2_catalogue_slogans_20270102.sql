-- Pavan catalogue slogan refresh, 2027-01-02.
-- Update only product descriptions / collection taglines and their exact variant descriptions.
begin;
do $change$
declare
  data jsonb := $slogans${"mp-albums-01":[["A3","Every Picture Holds a Beautiful Story.\nEvery Page Keeps It Alive Forever."],["A4","Turn Your Precious Moments into Treasures.\nLet Your Memories Live Beyond Time."],["Signature","A Lifetime of Moments, Beautifully Collected.\nOne Album, Endless Reasons to Smile."]],"mp-frames-01":[["12 × 8","Frame the Moments That Matter Most.\nKeep Your Favourite Memories Close Forever."],["12 × 18","Every Picture Deserves a Special Place.\nLet Your Memories Decorate Your World."]],"mp-calendars-01":[["3 Pages","Twelve Months, Countless Beautiful Memories.\nMake Every Day Worth Remembering."],["6 Pages","Let Every Month Bring a Smile.\nCelebrate Your Memories All Year Long."]],"mp-journal-01":[["Normal","Every Journey Begins with a Moment.\nEvery Memory Becomes a Beautiful Story."],["Max","Collect the Places, People and Moments.\nKeep Your Journey Alive Forever."]],"mp-polaroids-01":[["10 Photos Package","Little Prints, Endless Happiness.\nHold Your Favourite Moments in Your Hands."]],"collection:family-collection":[["family-budget","Family Is Where Every Story Begins.\nMemories Together Last Forever."],["family-premium","A Thousand Moments, One Beautiful Family.\nLove That Deserves to Be Remembered."]],"collection:dads-little-princess":[["dads-budget","A Father's Love, A Daughter's World.\nForever His Little Princess."],["dads-premium","In His Arms, She Finds Her Magic.\nIn Her Smile, He Finds His Happiness."]],"collection:moms-little-prince":[["moms-budget","A Mother's Heart, Her Little Prince.\nA Bond That Time Can Never Change."],["moms-premium","His First Hero Is Always Mom.\nHer Little Prince, Her Greatest Treasure."]],"collection:memory-starter":[["starter-c1","Every Great Story Starts Somewhere.\nLet This Be Your First Beautiful Memory."],["starter-c2","Small Beginnings, Precious Memories.\nA New Chapter Filled with Happiness."]],"collection:friends-forever":[["friends-c1","Different Souls, One Beautiful Story.\nFriendship That Lasts Beyond Time."],["friends-c2","Crazy Moments, Endless Laughter.\nMemories Made with Friends Last Forever."]],"collection:timeless-memories":[["timeless-c1","Some Moments Never Grow Old.\nSome Memories Never Lose Their Magic."],["timeless-c2","Time May Pass, But Love Remains.\nKeep Your Beautiful Memories Timeless."]],"collection:teachers-memories":[["teacher-c1","You Taught Us More Than Lessons.\nYou Gave Us Memories for a Lifetime."],["teacher-c2","Behind Every Success Is a Teacher.\nBehind Every Smile Is a Beautiful Memory."],["teacher-c3","Lessons End, But Memories Stay.\nA Teacher's Impact Lasts Forever."]],"collection:department-chronicles":[["dept-c1","Four Years, A Thousand Memories.\nOne Department, Endless Stories."],["dept-c2","From First-Day Smiles to Final Goodbyes.\nEvery Moment Becomes a Memory."],["dept-c3","Classroom Moments, Campus Adventures.\nA Journey We Will Never Forget."],["dept-c4","Different Dreams, One Department.\nTogether We Created History."]],"collection:signature-collection":[["sig-c1","Crafted with Elegance, Designed with Love.\nEvery Detail Tells a Beautiful Story."],["sig-c2","Not Just Memories, But Timeless Creations.\nMade to Be Treasured for Generations."],["sig-c3","Where Every Moment Meets Perfection.\nYour Memories, Our Signature Touch."],["sig-c4","A Touch of Luxury in Every Detail.\nA Lifetime of Memories in Every Creation."],["sig-c5","Beautiful Moments Deserve Beautiful Designs.\nPreserve Your Story in Signature Style."],["sig-c6","Elegance That Speaks Without Words.\nMemories That Last Beyond Forever."]],"collection:my-gang":[["gang-c1","One Gang, A Million Memories.\nTogether Is Our Favourite Place."],["gang-c2","Crazy Minds, Unforgettable Times.\nFriends Today, Memories Forever."],["gang-c3","No Rules, Just Endless Fun.\nOur Story Is Never Done."],["gang-c4","From Random Clicks to Favourite Memories.\nEvery Moment Is Better Together."],["gang-c5","Different Personalities, One Crazy Team.\nA Bond That Nothing Can Replace."],["gang-c6","We Came as Strangers, Left as Family.\nOur Memories Will Always Bring Us Together."]]}$slogans$::jsonb;
  entry record; oldmeta jsonb; newmeta jsonb; variants jsonb; expected jsonb;
  variant_key text; array_key text; headline_key text; row_kind text;
  variant record; changed_count integer := 0;
begin
  for entry in select key, value from jsonb_each(data) loop
    row_kind := case when entry.key like 'collection:%' then 'combo_collection' else 'product' end;
    array_key := case when row_kind='product' then 'sizeOptions' else 'options' end;
    variant_key := case when row_kind='product' then 'label' else 'id' end;
    headline_key := case when row_kind='product' then 'description' else 'tagline' end;
    select metadata into strict oldmeta from public.photo_catalogue_entities where id=entry.key and kind=row_kind for update;
    expected := entry.value;
    if jsonb_array_length(oldmeta->array_key) <> jsonb_array_length(expected) then raise exception 'Variant count mismatch for %',entry.key; end if;
    if exists(select 1 from jsonb_array_elements(oldmeta->array_key) with ordinality as a(v,n)
              join jsonb_array_elements(expected) with ordinality as e(v,n) using(n)
              where a.v->>variant_key is distinct from e.v->>0) then raise exception 'Variant order mismatch for %',entry.key; end if;
    select jsonb_agg(jsonb_set(a.v,'{description}',e.v->1,true) order by a.n)
      into variants
      from jsonb_array_elements(oldmeta->array_key) with ordinality as a(v,n)
      join jsonb_array_elements(expected) with ordinality as e(v,n) using(n);
    newmeta := jsonb_set(jsonb_set(oldmeta,array[headline_key],expected->0->1,true),array[array_key],variants,true);
    update public.photo_catalogue_entities set metadata=newmeta,updated_at=now()
      where id=entry.key and kind=row_kind;
    changed_count := changed_count + jsonb_array_length(expected);
  end loop;
  if changed_count<>41 then raise exception 'Expected 41 variant descriptions, got %',changed_count; end if;
end $change$;
commit;
