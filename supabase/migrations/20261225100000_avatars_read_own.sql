-- Photo uploads failed for everyone (owner, Dec 25: "That Photo Didn't Upload"; the bucket had no
-- objects). Storage adds the file and reads the row back (INSERT ... RETURNING), and reading back
-- needs a select rule; the bucket only had add, change and remove rules. Each person can now read
-- their own folder. The bucket stays public for showing photos on passes. D-145.
drop policy if exists "Avatars: see your own" on storage.objects;
create policy "Avatars: see your own" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
