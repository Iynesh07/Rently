-- Rental charges and the refundable deposit are captured in one gateway payment but recorded as
-- separate payment rows, so the provider transaction id is unique per (provider, transaction, type).
drop index if exists public.payments_provider_txn_idx;
create unique index payments_provider_txn_idx on public.payments (provider, provider_transaction_id, payment_type)
  where provider_transaction_id is not null and payment_type in ('rental', 'deposit');
create index payments_order_idx on public.payments (provider_order_id);
