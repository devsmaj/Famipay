begin;

alter table public.famipay_cards
  drop constraint if exists famipay_cards_masked_number_check;

alter table public.famipay_cards
  add constraint famipay_cards_masked_number_check
  check (masked_number is null or masked_number ~ '^[*•]{4}.*[0-9]{4}$');

commit;
