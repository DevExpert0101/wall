-- Payments move to BNB Smart Chain: exactly 1.00 USDT or USDC to the treasury.
-- An intent records the price as one US dollar in a stablecoin (currency 'USD');
-- which token paid is read from the chain at verification. Earlier Base rows
-- (network base/base-sepolia, currency USDC) stay valid.

alter table public.payment_intents drop constraint if exists payment_intents_network;
alter table public.payment_intents add constraint payment_intents_network
  check (network in ('bsc', 'bsc-testnet', 'base', 'base-sepolia'));

alter table public.payment_intents drop constraint if exists payment_intents_currency_usdc;
alter table public.payment_intents add constraint payment_intents_currency_usd
  check (currency in ('USD', 'USDC'));

alter table public.payments drop constraint if exists payments_network;
alter table public.payments add constraint payments_network
  check (network in ('bsc', 'bsc-testnet', 'base', 'base-sepolia'));

alter table public.payments drop constraint if exists payments_currency_usdc;
alter table public.payments add constraint payments_currency_usd
  check (currency in ('USD', 'USDC'));
