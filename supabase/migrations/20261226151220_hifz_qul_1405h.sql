alter table public.prototype_hifz_pages
  drop constraint known_edition,
  add constraint known_edition check (edition in ('qul-1421h', 'qul-1405h', 'foundation-1441h'));

alter function hifz_private.page_bounds(text, integer) rename to original_page_bounds;

create function hifz_private.page_bounds(source text, sheet integer)
returns int4range language sql stable set search_path = '' as $$
  select case when source = 'qul-1405h' then coalesce(
    -- Only these page bounds differ from 1421H in the two bundled QUL exports.
    (select int4range(first_ref, last_ref, '[]') from (values
      (120,5071,5076), (121,5077,5082), (122,5083,5089), (123,5090,5095),
      (144,6125,6131), (145,6132,6137), (531,54050,55016), (532,55017,55040),
      (533,55041,55067), (534,55068,56016), (564,67027,68015), (565,68016,68042),
      (567,69009,69034), (568,69035,70010), (569,70011,70039), (570,70040,71010),
      (575,73020,74017), (576,74018,74047), (583,78031,79015), (584,79016,79046),
      (585,80001,80042), (586,81001,81029), (587,82001,83006), (588,83007,83034),
      (589,83035,84025), (590,85001,85022), (591,86001,87015), (592,87016,88026),
      (593,89001,89023), (594,89024,90020), (595,91001,92014), (596,92015,94008),
      (597,95001,96019), (598,97001,98007), (599,98008,100009), (600,100010,102008)
    ) as bounds(page, first_ref, last_ref) where page = sheet),
    hifz_private.original_page_bounds('qul-1421h', sheet)
  ) else hifz_private.original_page_bounds(source, sheet) end
$$;

revoke all on function hifz_private.page_bounds(text, integer) from public, anon, authenticated, service_role;
