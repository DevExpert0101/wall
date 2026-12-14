-- One fresh deposit address per checkout. The visitor pays exactly 1.00
-- USDT/USDC to it; the server then sweeps it to the (secret) treasury and
-- erases the key. Private keys are stored only while needed, encrypted with a
-- server secret (AES-256-GCM), and set to null once swept or once an expired
-- address is confirmed empty. Server-only: never readable by anon/authenticated.

create table if not exists public.payment_deposits (
  payment_intent_id uuid primary key references public.payment_intents (id) on delete cascade,
  address text not null unique,
  network text not null,
  encrypted_key text,
  status text not null default 'awaiting',
  token text,
  amount_atomic numeric(78, 0),
  deposit_tx text,
  gas_tx text,
  sweep_tx text,
  last_error text,
  attempts integer not null default 0,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  paid_at timestamptz,
  sweep_started_at timestamptz,
  swept_at timestamptz,
  key_erased_at timestamptz,
  constraint payment_deposits_address check (address ~ '^0x[0-9a-f]{40}$'),
  constraint payment_deposits_network check (network in ('bsc', 'bsc-testnet')),
  constraint payment_deposits_status check (
    status in ('awaiting', 'paid', 'late', 'sweeping', 'swept', 'expired', 'failed')
  ),
  constraint payment_deposits_token check (token is null or token in ('USDT', 'USDC')),
  constraint payment_deposits_key_erased check (
    (encrypted_key is null) = (key_erased_at is not null)
  ),
  constraint payment_deposits_swept check (status <> 'swept' or (sweep_tx is not null and swept_at is not null))
);

create index if not exists payment_deposits_open_idx
  on public.payment_deposits (status, expires_at)
  where encrypted_key is not null;

alter table public.payment_deposits enable row level security;
alter table public.payment_deposits force row level security;
revoke all on public.payment_deposits from public, anon, authenticated;
grant all on public.payment_deposits to service_role;

comment on table public.payment_deposits is
  'Per-checkout deposit addresses. Keys encrypted, erased after sweep or empty expiry. Server-only.';
comment on column public.payment_deposits.encrypted_key is
  'AES-256-GCM ciphertext of the deposit private key (server secret DEPOSIT_KEY_SECRET); null once erased.';

-- Claim a deposit for sweeping, so two workers never sweep it at once.
-- A sweep stuck for more than 10 minutes may be claimed again.
create or replace function public.claim_deposit_sweep(p_intent_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  update public.payment_deposits
     set status = 'sweeping', sweep_started_at = now(), attempts = attempts + 1
   where payment_intent_id = p_intent_id
     and encrypted_key is not null
     and (
       status in ('paid', 'late', 'failed')
       or (status = 'sweeping' and sweep_started_at < now() - interval '10 minutes')
     );
  get diagnostics v_count = row_count;
  return v_count > 0;
end;
$$;

revoke all on function public.claim_deposit_sweep(uuid) from public, anon, authenticated;
grant execute on function public.claim_deposit_sweep(uuid) to service_role;
