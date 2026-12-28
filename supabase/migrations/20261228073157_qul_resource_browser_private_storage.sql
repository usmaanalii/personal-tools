insert into storage.buckets (id, name, public)
values ('qul-resource-browser-private', 'qul-resource-browser-private', false);

create policy "Read personal QUL Resource Browser files"
on storage.objects for select to authenticated
using (
  bucket_id = 'qul-resource-browser-private'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);
