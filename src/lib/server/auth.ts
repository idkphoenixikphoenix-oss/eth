import { env } from "cloudflare:workers";

type Result = {
  success?: boolean;
  meta?: { changes?: number };
  results?: unknown[];
};
type RateRow = { attempts: number };
type Statement = {
  bind(...values: unknown[]): Statement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<Result>;
};
type Database = {
  prepare(query: string): Statement;
  batch(statements: Statement[]): Promise<Result[]>;
};

const db = (env as unknown as { DB: Database }).DB;
const SESSION_SECONDS = 60 * 60 * 24 * 30;
const RESERVED_USERNAMES = new Set([
  "owner",
  "admin",
  "api",
  "login",
  "invite",
  "discover",
  "members",
  "account",
  "settings",
  "terms",
  "privacy",
  "assets",
  "support",
  "404",
  "img",
]);

function base64(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function randomToken(bytes = 32) {
  const data = crypto.getRandomValues(new Uint8Array(bytes));
  return base64(data)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

async function digest(value: string) {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return [...new Uint8Array(bytes)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function hashPassword(
  password: string,
  salt = crypto.getRandomValues(new Uint8Array(16)),
  iterations = 100000,
) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    key,
    256,
  );
  return `pbkdf2_sha256$${iterations}$${base64(salt)}$${base64(new Uint8Array(bits))}`;
}

async function verifyPassword(password: string, stored: string) {
  let stage = "parse";

  try {
    const parts = stored.split("$");
    if (parts.length !== 4) {
      console.info("[ETH_AUTH_VERIFY_DIAG]", {
        stage: "invalid_component_count",
      });
      return false;
    }

    const [algorithm, count, saltEncoded, hashEncoded] = parts;
    const iterations = Number(count);

    if (
      algorithm !== "pbkdf2_sha256" ||
      ![100000, 310000].includes(iterations) ||
      !saltEncoded ||
      !hashEncoded
    ) {
      console.info("[ETH_AUTH_VERIFY_DIAG]", {
        stage: "invalid_parameters",
        algorithmValid: algorithm === "pbkdf2_sha256",
        iterationsSupported: [100000, 310000].includes(iterations),
        saltPresent: Boolean(saltEncoded),
        digestPresent: Boolean(hashEncoded),
      });
      return false;
    }

    stage = "decode_salt";
    const salt = Uint8Array.from(atob(saltEncoded), (c) => c.charCodeAt(0));

    if (salt.length !== 16) {
      console.info("[ETH_AUTH_VERIFY_DIAG]", {
        stage: "invalid_salt_length",
        saltBytes: salt.length,
      });
      return false;
    }

    stage = "derive_pbkdf2";
    const actual = await hashPassword(password, salt, iterations);

    stage = "decode_digest";
    const expectedBytes = Uint8Array.from(atob(hashEncoded), (c) =>
      c.charCodeAt(0),
    );
    const actualBytes = Uint8Array.from(atob(actual.split("$")[3]), (c) =>
      c.charCodeAt(0),
    );

    if (actualBytes.length !== 32 || expectedBytes.length !== 32) {
      console.info("[ETH_AUTH_VERIFY_DIAG]", {
        stage: "invalid_digest_length",
        actualBytes: actualBytes.length,
        expectedBytes: expectedBytes.length,
      });
      return false;
    }

    stage = "compare_digest";
    let difference = 0;

    for (let i = 0; i < actualBytes.length; i++) {
      difference |= actualBytes[i] ^ expectedBytes[i];
    }

    const matched = difference === 0;

    if (!matched) {
      console.info("[ETH_AUTH_VERIFY_DIAG]", {
        stage: "digest_mismatch",
        iterations,
        saltBytes: salt.length,
        digestBytes: expectedBytes.length,
      });
    }

    return matched;
  } catch (error) {
    console.error("[ETH_AUTH_VERIFY_DIAG]", {
      stage,
      errorName: error instanceof Error ? error.name : "UnknownError",
    });

    return false;
  }
}

function cookieToken(request: Request) {
  const cookie = request.headers.get("cookie") ?? "";
  const match = cookie.match(/(?:^|;\s*)eth_session=([^;]+)/);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return null;
  }
}

async function takeRateLimit(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  const cutoff = now - windowMs;
  await db
    .prepare("DELETE FROM eth_auth_rate_limits WHERE window_started_at < ?")
    .bind(now - 7 * 24 * 60 * 60 * 1000)
    .run();
  const row = await db
    .prepare(
      `
    INSERT INTO eth_auth_rate_limits (key, window_started_at, attempts) VALUES (?, ?, 1)
    ON CONFLICT(key) DO UPDATE SET
      attempts = CASE WHEN eth_auth_rate_limits.window_started_at <= ? THEN 1 ELSE eth_auth_rate_limits.attempts + 1 END,
      window_started_at = CASE WHEN eth_auth_rate_limits.window_started_at <= ? THEN excluded.window_started_at ELSE eth_auth_rate_limits.window_started_at END
    RETURNING attempts
  `,
    )
    .bind(key, now, cutoff, cutoff)
    .first<RateRow>();
  return (row?.attempts ?? limit + 1) <= limit;
}

async function rateKey(value: string) {
  return digest(`eth-rate-v1:${value}`);
}

export async function allowRateLimitedAction(
  scope: string,
  identifier: string,
  limit: number,
  windowMs: number,
) {
  return takeRateLimit(
    await rateKey(`${scope}:${identifier}`),
    limit,
    windowMs,
  );
}

async function rateLimitIp(
  request: Request,
  scope: string,
  limit: number,
  windowMs: number,
) {
  const ip = request.headers.get("cf-connecting-ip") ?? "unknown";
  return takeRateLimit(await rateKey(`${scope}:ip:${ip}`), limit, windowMs);
}

export function json(data: unknown, status = 200, headers: HeadersInit = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...headers,
    },
  });
}

export function sessionCookie(token: string, maxAge = SESSION_SECONDS) {
  return `eth_session=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

export function clearSessionCookie() {
  return sessionCookie("", 0);
}

export function originIsValid(request: Request) {
  const origin = request.headers.get("origin");
  const referer = request.headers.get("referer");
  const candidate = origin ?? referer;
  if (!candidate) return false;
  try {
    return new URL(candidate).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

export async function currentAccount(request: Request) {
  const token = cookieToken(request);
  if (!token) return null;
  const row = await db
    .prepare(
      `
    SELECT a.id, a.email, a.username, a.display_name, a.role, a.account_status,
           a.force_password_change, s.id AS session_id
    FROM sessions s JOIN accounts a ON a.id = s.account_id
    WHERE s.id = ? AND s.revoked_at IS NULL
      AND julianday(s.expires_at) > julianday('now') AND a.account_status = 'active'
  `,
    )
    .bind(await digest(token))
    .first<{
      id: string;
      email: string;
      username: string;
      display_name: string;
      role: string;
      account_status: string;
      force_password_change: number;
      session_id: string;
    }>();
  return row;
}

export async function login(request: Request) {
  if (!originIsValid(request)) return json({ error: "Origin rejected." }, 403);
  const platform = await db
    .prepare(
      "SELECT value FROM eth_platform_settings WHERE setting_key = 'settings'",
    )
    .first<{ value: string }>();
  if (platform?.value) {
    try {
      if (
        (JSON.parse(platform.value) as { maintenanceMode?: boolean })
          .maintenanceMode === true
      )
        return json(
          { error: "ETH is temporarily unavailable for sign-in." },
          503,
        );
    } catch {
      return json({ error: "Platform settings could not be read." }, 503);
    }
  }
  if (!(await rateLimitIp(request, "login", 40, 15 * 60 * 1000)))
    return json(
      { error: "Too many sign-in attempts. Try again in 15 minutes." },
      429,
      { "retry-after": "900" },
    );
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return json({ error: "Invalid request." }, 400);
  }

  const email = String(body.email ?? "")
    .trim()
    .toLowerCase()
    .slice(0, 254);
  if (
    !(await takeRateLimit(
      await rateKey(`login:email:${email}`),
      10,
      15 * 60 * 1000,
    ))
  )
    return json(
      { error: "Too many sign-in attempts. Try again in 15 minutes." },
      429,
      { "retry-after": "900" },
    );
  const password = body.password;
  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    email.length > 254 ||
    typeof password !== "string" ||
    password.length > 256
  ) {
    return json({ error: "Enter a valid email and password." }, 400);
  }

  const account = await db
    .prepare(
      `
    SELECT id, email, username, display_name, role, account_status, password_hash
    FROM accounts WHERE lower(email) = ?
  `,
    )
    .bind(email)
    .first<{
      id: string;
      email: string;
      username: string;
      display_name: string;
      role: string;
      account_status: string;
      password_hash: string;
    }>();

  const passwordVerified = account
    ? await verifyPassword(password, account.password_hash)
    : false;

  console.info("[ETH_AUTH_DIAG]", {
    accountFound: Boolean(account),
    accountActive: account?.account_status === "active",
    hashLength: account?.password_hash?.length ?? null,
    hashAlgorithm: account?.password_hash?.split("$")[0] ?? null,
    passwordVerified,
  });

  if (!account || account.account_status !== "active" || !passwordVerified) {
    return json({ error: "Email or password is incorrect." }, 401);
  }

  const token = randomToken();
  const expires = new Date(Date.now() + SESSION_SECONDS * 1000).toISOString();
  await db
    .prepare("INSERT INTO sessions(id, account_id, expires_at) VALUES(?,?,?)")
    .bind(await digest(token), account.id, expires)
    .run();

  return json(
    {
      ok: true,
      account: {
        id: account.id,
        email: account.email,
        username: account.username,
        displayName: account.display_name,
        role: account.role,
      },
    },
    200,
    { "set-cookie": sessionCookie(token) },
  );
}

/** One-time owner bootstrap. This endpoint is disabled unless the dedicated local
 * Wrangler config enables it, the request is loopback-only, and both auth tables
 * are empty. It is not an account recovery or production auth bypass. */
export async function localOwnerBootstrap(request: Request) {
  const localEnv = env as unknown as { ETH_LOCAL_OWNER_BOOTSTRAP?: string };
  let hostname = "";
  try {
    hostname = new URL(request.url).hostname;
  } catch {
    /* rejected below */
  }
  if (
    localEnv.ETH_LOCAL_OWNER_BOOTSTRAP !== "true" ||
    !["localhost", "127.0.0.1", "::1"].includes(hostname)
  ) {
    return json({ error: "Local owner setup is disabled." }, 404);
  }
  if (!originIsValid(request)) return json({ error: "Origin rejected." }, 403);

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return json({ error: "Invalid request." }, 400);
  }
  const email = String(body.email ?? "")
    .trim()
    .toLowerCase();
  const password = body.password;
  if (email !== "idkphoenixikphoenix@gmail.com")
    return json({ error: "Use the configured primary owner email." }, 400);
  if (
    typeof password !== "string" ||
    password.length < 12 ||
    password.length > 256
  ) {
    return json(
      { error: "Choose a password between 12 and 256 characters." },
      400,
    );
  }

  const counts = await db
    .prepare(
      `
    SELECT (SELECT COUNT(*) FROM accounts) AS accounts,
           (SELECT COUNT(*) FROM users) AS users
  `,
    )
    .first<{ accounts: number; users: number }>();
  if (!counts || counts.accounts !== 0 || counts.users !== 0) {
    return json(
      { error: "Local owner setup has already been used. Sign in normally." },
      409,
    );
  }

  const id = crypto.randomUUID();
  const profileId = crypto.randomUUID();
  const username = "jack";
  const displayName = "jack";
  const passwordHash = await hashPassword(password);
  const token = randomToken();
  const expires = new Date(Date.now() + SESSION_SECONDS * 1000).toISOString();
  try {
    await db.batch([
      db
        .prepare(
          `INSERT INTO users(id,email,username,password_hash,role,state) VALUES(?,?,?,?, 'owner','active')`,
        )
        .bind(id, email, username, passwordHash),
      db
        .prepare(
          `INSERT INTO accounts(id,email,username,display_name,password_hash,role,account_status,email_verified) VALUES(?,?,?,?,?,'owner','active',1)`,
        )
        .bind(id, email, username, displayName, passwordHash),
      db
        .prepare(
          `INSERT INTO profiles(id,user_id,account_id,username,display_name,visibility,layout) VALUES(?,?,?,?,?,'draft','default')`,
        )
        .bind(profileId, id, id, username, displayName),
      db
        .prepare(
          `INSERT INTO eth_profiles(id,username,display_name,bio,accent,layout,skills,badges,featured,customization,music_enabled,music_volume,visibility,account_state,joined_at,updated_at) VALUES(?,?,?,'','#758DEB','default','[]','[]',0,'{}',0,25,'draft','active',?,?)`,
        )
        .bind(profileId, username, displayName, Date.now(), Date.now()),
      db
        .prepare("INSERT INTO sessions(id,account_id,expires_at) VALUES(?,?,?)")
        .bind(await digest(token), id, expires),
    ]);
  } catch {
    return json(
      {
        error:
          "Local owner setup could not be completed. Check the local database and try again.",
      },
      500,
    );
  }

  return json({ ok: true }, 200, { "set-cookie": sessionCookie(token) });
}

export async function register(request: Request) {
  if (!originIsValid(request)) return json({ error: "Origin rejected." }, 403);
  if (!(await rateLimitIp(request, "register", 6, 60 * 60 * 1000)))
    return json(
      { error: "Too many account creation attempts. Try again later." },
      429,
      { "retry-after": "3600" },
    );
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return json({ error: "Invalid request." }, 400);
  }

  let defaultVisibility: "draft" | "public" | "unlisted" = "draft";
  const platform = await db
    .prepare(
      "SELECT value FROM eth_platform_settings WHERE setting_key = 'settings'",
    )
    .first<{ value: string }>();
  if (platform?.value) {
    try {
      const settings = JSON.parse(platform.value) as {
        allowInvitations?: boolean;
        maintenanceMode?: boolean;
        defaultProfileVisibility?: string;
      };
      if (
        settings.defaultProfileVisibility === "public" ||
        settings.defaultProfileVisibility === "unlisted"
      )
        defaultVisibility = settings.defaultProfileVisibility;
      if (settings.allowInvitations === false)
        return json(
          { error: "Invitation redemption is temporarily disabled." },
          403,
        );
      if (settings.maintenanceMode === true)
        return json(
          { error: "ETH is temporarily unavailable for maintenance." },
          503,
        );
    } catch {
      return json({ error: "Platform settings could not be read." }, 503);
    }
  }
  let defaultLayout = "default";
  try {
    const templates = await db
      .prepare(
        "SELECT value FROM eth_platform_settings WHERE setting_key = 'templates'",
      )
      .first<{ value: string }>();
    if (templates?.value) {
      const settings = JSON.parse(templates.value) as {
        defaultLayout?: string;
        enabledLayouts?: string;
      };
      const configured =
        typeof settings.enabledLayouts === "string"
          ? settings.enabledLayouts
              .split(",")
              .map((value) => value.trim())
              .filter((value) =>
                ["default", "portfolio", "minimal"].includes(value),
              )
          : [];
      const enabled = configured.length
        ? configured
        : ["default", "portfolio", "minimal"];
      defaultLayout = enabled.includes(settings.defaultLayout ?? "")
        ? settings.defaultLayout!
        : (enabled[0] ?? "default");
    }
  } catch {
    return json({ error: "Profile template settings could not be read." }, 503);
  }

  const invitation = String(body.invitation ?? "").trim();
  const username = String(body.username ?? "")
    .trim()
    .toLowerCase();
  const email = String(body.email ?? "")
    .trim()
    .toLowerCase();
  const displayName = String(body.displayName ?? username).trim();
  const password = body.password;

  if (!invitation || invitation.length > 200)
    return json({ error: "Enter a valid invitation code." }, 400);
  if (!/^[a-z0-9_]{2,20}$/.test(username))
    return json(
      { error: "Username must be 2–20 letters, numbers or underscores." },
      400,
    );
  if (RESERVED_USERNAMES.has(username))
    return json({ error: "That username is reserved." }, 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)
    return json({ error: "Enter a valid email address." }, 400);
  if (!displayName || displayName.length > 80)
    return json({ error: "Display name must be 1–80 characters." }, 400);
  if (
    typeof password !== "string" ||
    password.length < 12 ||
    password.length > 256
  )
    return json(
      { error: "Password must be between 12 and 256 characters." },
      400,
    );

  const invitationHash = await digest(invitation);
  const invite = await db
    .prepare(
      `
    SELECT id, recipient_email FROM invitations
    WHERE token_hash = ? AND revoked = 0 AND revoked_at IS NULL
      AND uses < max_uses AND (expires_at IS NULL OR julianday(expires_at) > julianday('now'))
  `,
    )
    .bind(invitationHash)
    .first<{ id: string; recipient_email: string | null }>();

  if (!invite)
    return json(
      {
        error: "That invitation is invalid, expired, revoked or already used.",
      },
      400,
    );
  if (
    invite.recipient_email &&
    invite.recipient_email.toLowerCase() !== email
  ) {
    return json(
      { error: "This invitation was issued to a different email address." },
      400,
    );
  }

  const accountId = crypto.randomUUID();
  const profileId = crypto.randomUUID();
  const sessionToken = randomToken();
  const sessionHash = await digest(sessionToken);
  const passwordHash = await hashPassword(password);
  const expires = new Date(Date.now() + SESSION_SECONDS * 1000).toISOString();
  const now = Date.now();

  try {
    const results = await db.batch([
      db
        .prepare(
          `
        UPDATE invitations SET uses = uses + 1
        WHERE id = ? AND revoked = 0 AND revoked_at IS NULL AND uses < max_uses
          AND (expires_at IS NULL OR julianday(expires_at) > julianday('now'))
          AND (recipient_email IS NULL OR lower(recipient_email) = ?)
      `,
        )
        .bind(invite.id, email),
      db
        .prepare(
          `INSERT INTO users(id,email,username,password_hash,role,state)
        SELECT ?,?,?,?,'member','active' WHERE changes() = 1`,
        )
        .bind(accountId, email, username, passwordHash),
      db
        .prepare(
          `INSERT INTO accounts(id,email,username,display_name,password_hash,role,account_status)
        SELECT ?,?,?,?,?,'member','active' WHERE changes() = 1`,
        )
        .bind(accountId, email, username, displayName, passwordHash),
      db
        .prepare(
          `INSERT INTO profiles(id,user_id,account_id,username,display_name,visibility,layout)
        SELECT ?,?,?,?,?,?,? WHERE changes() = 1`,
        )
        .bind(
          profileId,
          accountId,
          accountId,
          username,
          displayName,
          defaultVisibility,
          defaultLayout,
        ),
      db
        .prepare(
          `INSERT INTO eth_profiles(
        id,username,display_name,bio,accent,layout,skills,badges,featured,customization,
        music_enabled,music_volume,visibility,account_state,joined_at,updated_at
      ) SELECT ?,?,?,'','#758DEB',?,'[]','[]',0,'{}',0,25,?,'active',?,?
        WHERE changes() = 1`,
        )
        .bind(
          profileId,
          username,
          displayName,
          defaultLayout,
          defaultVisibility,
          now,
          now,
        ),
      db
        .prepare(
          `INSERT INTO sessions(id,account_id,expires_at)
        SELECT ?,?,? WHERE changes() = 1`,
        )
        .bind(sessionHash, accountId, expires),
    ]);

    if ((results[0]?.meta?.changes ?? 0) !== 1) {
      return json({ error: "That invitation is no longer available." }, 409);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (/unique|constraint/i.test(message))
      return json(
        { error: "That email or username is already registered." },
        409,
      );
    return json({ error: "Account creation failed. Please try again." }, 500);
  }

  return json(
    {
      ok: true,
      account: {
        id: accountId,
        email,
        username,
        displayName,
        role: "member",
      },
    },
    201,
    { "set-cookie": sessionCookie(sessionToken) },
  );
}

export async function logout(request: Request) {
  if (!originIsValid(request)) return json({ error: "Origin rejected." }, 403);
  const token = cookieToken(request);
  if (token) {
    await db
      .prepare(
        "UPDATE sessions SET revoked_at = CURRENT_TIMESTAMP WHERE id = ? AND revoked_at IS NULL",
      )
      .bind(await digest(token))
      .run();
  }
  return json({ ok: true }, 200, { "set-cookie": clearSessionCookie() });
}

export async function me(request: Request) {
  const account = await currentAccount(request);
  if (!account) return json({ error: "Not signed in." }, 401);
  return json({
    account: {
      id: account.id,
      email: account.email,
      username: account.username,
      displayName: account.display_name,
      role: account.role,
    },
  });
}

export async function changePassword(request: Request) {
  if (!originIsValid(request)) return json({ error: "Origin rejected." }, 403);
  const account = await currentAccount(request);
  if (!account) return json({ error: "Sign in to change your password." }, 401);
  if (!(await allowRateLimitedAction("password-change", account.id, 5, 15 * 60 * 1000))) {
    return json({ error: "Too many password change attempts. Try again later." }, 429);
  }

  let body: Record<string, unknown>;
  try { body = await request.json() as Record<string, unknown>; }
  catch { return json({ error: "Invalid request." }, 400); }

  const currentPassword = body.currentPassword;
  const newPassword = body.newPassword;
  if (typeof currentPassword !== "string" || typeof newPassword !== "string") {
    return json({ error: "Enter your current password and a new password." }, 400);
  }
  if (newPassword.length < 12 || newPassword.length > 256) {
    return json({ error: "Your new password must be at least 12 characters." }, 400);
  }
  if (newPassword === currentPassword) {
    return json({ error: "Choose a password different from your current one." }, 400);
  }

  const stored = await db.prepare("SELECT password_hash FROM accounts WHERE id = ? AND account_status = 'active' LIMIT 1")
    .bind(account.id).first<{ password_hash: string }>();
  if (!stored || !(await verifyPassword(currentPassword, stored.password_hash))) {
    return json({ error: "Your current password is incorrect." }, 401);
  }

  const passwordHash = await hashPassword(newPassword);
  const now = new Date().toISOString();
  try {
    await db.batch([
      db.prepare("UPDATE accounts SET password_hash = ?, force_password_change = 0 WHERE id = ?")
        .bind(passwordHash, account.id),
      db.prepare("UPDATE sessions SET revoked_at = CURRENT_TIMESTAMP WHERE account_id = ? AND id <> ? AND revoked_at IS NULL")
        .bind(account.id, account.session_id),
      db.prepare("INSERT INTO eth_owner_audit_log (id,actor,action,details,created_at) SELECT ?,?,?,?,? WHERE EXISTS (SELECT 1 FROM accounts WHERE id = ?)")
        .bind(crypto.randomUUID(), account.email, "account.password.change", JSON.stringify({ accountId: account.id, otherSessionsRevoked: true }), Date.now(), account.id),
    ]);
    return json({ ok: true, message: "Password updated. Other active sessions were signed out." });
  } catch (error) {
    console.error("Password change failed:", error);
    return json({ error: "Could not update your password. Try again." }, 500);
  }
}
