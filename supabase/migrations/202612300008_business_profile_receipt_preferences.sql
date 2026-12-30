alter table public.businesses
  add column if not exists receipt_footer text not null default 'Thank you for your business!',
  add column if not exists receipt_show_phone boolean not null default true,
  add column if not exists receipt_show_address boolean not null default true,
  add column if not exists receipt_show_email boolean not null default true;

alter table public.businesses
  add constraint businesses_receipt_footer_length
  check (char_length(receipt_footer) <= 240);

comment on column public.businesses.receipt_footer is 'Optional closing message printed on business receipts.';
