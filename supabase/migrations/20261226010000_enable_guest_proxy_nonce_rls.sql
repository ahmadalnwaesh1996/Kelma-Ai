-- Defense in depth for the private one-time proxy nonce store.
alter table private.guest_proxy_nonces enable row level security;

revoke all on private.guest_proxy_nonces from public, anon, authenticated;
grant select, insert, delete on private.guest_proxy_nonces to service_role;
