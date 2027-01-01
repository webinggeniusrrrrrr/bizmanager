alter table public.admin_notifications
  add column if not exists push_sent_at timestamptz;

create index if not exists admin_notifications_push_pending_idx
  on public.admin_notifications (created_at)
  where push_sent_at is null;
