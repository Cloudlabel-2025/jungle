# CMS database connectivity

The CMS authenticates against the registry database (`MASTER_MONGODB_URI`, falling back to `MONGODB_URI`; database `MASTER_DB_NAME`, default `jungle_platform`). A `MongoServerSelectionError` during the session lookup prevents the college directory from loading even when its UI bundle is current.

Application pools use IPv4 and an 8-second connection timeout by default. This avoids the failing synthesized IPv6 route observed in the reported `64:ff9b::` monitor connection. TLS verification, credentials and Atlas access controls remain enabled. For a deployment that requires IPv6, set `MONGODB_IP_FAMILY=6`; `auto` enables automatic family selection.

The registry's development cache retires its old connection when the URI, database or network settings change. CMS has a retry boundary for temporary outages; a failed connection is not treated as an invalid password or used to erase the session cookie.

Check the configured CMS database without changing records:

```powershell
node --use-system-ca --env-file-if-exists=.env.local scripts/check-db.mjs --registry
```

The check uses the same transport options as the app and performs a ping and transactional session read. If it fails, check the configured registry URI, cluster availability and the current connection's IP entry in Atlas Network Access. No database migration or reset is needed.

Local long-lived processes should be restarted after deployment/configuration changes so all legacy and tenant pools pick up their new options. Production uses the updated settings on its next deployment.
