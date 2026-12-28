insert into storage.buckets (id, name, public)
values ('qul-private', 'qul-private', false);

create policy "Read personal QUL library"
on storage.objects for select to authenticated
using (
  bucket_id = 'qul-private'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);
