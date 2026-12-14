-- Option A: each sweep keeps a small fee in USDT/USDC (default 0.01) and sends
-- it to the gas wallet, which swaps it to BNB on PancakeSwap when it runs low.
alter table public.payment_deposits add column if not exists fee_atomic numeric(78, 0);
alter table public.payment_deposits add column if not exists fee_tx text;
comment on column public.payment_deposits.fee_atomic is
  'Part of the payment kept for sweep gas (to the gas wallet), in token units (18 decimals).';
