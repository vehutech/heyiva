# 0005: Demo sign-in with a signed cookie

**Decision.** No passwords and no auth library. `/sign-in` lists the four seed users; choosing one sets an HMAC-signed
HTTP-only cookie (`specs/features/01-sign-in-and-scope.md`). Every server route trusts only that cookie.

**Why.** The boundary that matters here is tenant and permission scope, which the server enforces from the
session. Real authentication adds setup without showing anything new.

**Consequences.** The sign-in page says the data is made up. `SESSION_SECRET` is required (32+ characters).
