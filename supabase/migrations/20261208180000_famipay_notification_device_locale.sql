begin;

alter table public.notification_devices
  add column if not exists locale text not null default 'en';

alter table public.notification_devices
  drop constraint if exists notification_devices_locale_check;
alter table public.notification_devices
  add constraint notification_devices_locale_check
  check (locale in ('en','fr','ar'));

commit;