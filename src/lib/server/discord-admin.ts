import { env as workerEnv } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { db } from "../../../db";
import { delegatedAdmins } from "../../../db/schema";
import { currentAccount } from "@/lib/server/auth";
import { isDiscordId, normalizeDiscordProfile } from "@/lib/discord-identity";

const env = (key: string) => {
  const workerValue = (
    workerEnv as unknown as Record<string, string | undefined>
  )[key];
  if (workerValue !== undefined) return workerValue;
  return typeof process !== "undefined" ? process.env[key] : undefined;
};

export const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });

function decodeBase64Url(value: string) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
  return Uint8Array.from(atob(padded), (character) => character.charCodeAt(0));
}

type AccessJwk = JsonWebKey & { kid?: string; alg?: string; use?: string };
let accessKeys: { expiresAt: number; keys: AccessJwk[] } | null = null;

async function verifyCloudflareAccessOwner(request: Request) {
  const teamDomain = env("CF_ACCESS_TEAM_DOMAIN")
    ?.replace(/^https?:\/\//, "")
    .replace(/\/$/, "");
  const audience = env("CF_ACCESS_AUD");
  if (!teamDomain || !audience) return undefined;

  const token =
    request.headers.get("cf-access-jwt-assertion") ??
    request.headers
      .get("cookie")
      ?.match(/(?:^|;\s*)CF_Authorization=([^;]+)/)?.[1];
  if (!token) return null;

  try {
    const [headerPart, payloadPart, signaturePart, extra] = token.split(".");
    if (!headerPart || !payloadPart || !signaturePart || extra) return null;
    const header = JSON.parse(
      new TextDecoder().decode(decodeBase64Url(headerPart)),
    ) as {
      alg?: string;
      kid?: string;
    };
    if (header.alg !== "RS256" || !header.kid) return null;

    if (!accessKeys || accessKeys.expiresAt <= Date.now()) {
      const response = await fetch(
        `https://${teamDomain}/cdn-cgi/access/certs`,
        {
          headers: { accept: "application/json" },
        },
      );
      if (!response.ok) return null;
      const body = (await response.json()) as { keys?: AccessJwk[] };
      if (!Array.isArray(body.keys)) return null;
      accessKeys = { keys: body.keys, expiresAt: Date.now() + 10 * 60 * 1000 };
    }

    const jwk = accessKeys.keys.find(
      (candidate) => candidate.kid === header.kid && candidate.kty === "RSA",
    );
    if (!jwk) return null;
    const key = await crypto.subtle.importKey(
      "jwk",
      jwk,
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"],
    );
    const valid = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      key,
      decodeBase64Url(signaturePart),
      new TextEncoder().encode(`${headerPart}.${payloadPart}`),
    );
    if (!valid) return null;

    const claims = JSON.parse(
      new TextDecoder().decode(decodeBase64Url(payloadPart)),
    ) as {
      exp?: number;
      nbf?: number;
      email?: string;
      iss?: string;
      aud?: string | string[];
    };
    const now = Date.now() / 1000;
    const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (
      !claims.exp ||
      claims.exp <= now ||
      (claims.nbf !== undefined && claims.nbf > now) ||
      claims.iss !== `https://${teamDomain}` ||
      !audiences.includes(audience) ||
      !claims.email
    )
      return null;

    return claims.email.toLowerCase();
  } catch {
    return null;
  }
}

export async function verifyOwner(request: Request) {
  const ownerEmails = (
    env("ETH_OWNER_EMAILS")?.trim() ||
    env("OWNER_EMAILS")?.trim() ||
    ""
  )
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  if (ownerEmails.length === 0) return null;

  // When Cloudflare Access is configured, require its signed JWT and never
  // fall back to the legacy Netlify token if Access verification fails.
  const accessResult = await verifyCloudflareAccessOwner(request);
  if (accessResult !== undefined)
    return accessResult &&
      (await hasOwnerPanelAccess(accessResult, ownerEmails))
      ? accessResult
      : null;

  // Explicitly opt-in local development authentication. This cannot authorize
  // requests on production or other non-local hostnames.
  if (env("ETH_LOCAL_OWNER_SESSION_AUTH") === "true") {
    try {
      const hostname = new URL(request.url).hostname;
      if (
        hostname === "localhost" ||
        hostname === "127.0.0.1" ||
        hostname === "[::1]"
      ) {
        const account = await currentAccount(request);
        const email = account?.email?.toLowerCase();
        return email && (await hasOwnerPanelAccess(email, ownerEmails))
          ? email
          : null;
      }
    } catch {
      return null;
    }
  }

  // Authenticate production owner-panel requests with the existing ETH session.
  // Access is still restricted to primary owners and explicitly delegated admins.
  const account = await currentAccount(request);
  const sessionEmail = account?.email?.trim().toLowerCase();
  if (sessionEmail && (await hasOwnerPanelAccess(sessionEmail, ownerEmails))) {
    return sessionEmail;
  }

  const secret = env("NETLIFY_IDENTITY_JWT_SECRET");
  const token =
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ??
    request.headers.get("cookie")?.match(/(?:^|;\s*)nf_jwt=([^;]+)/)?.[1];
  if (!secret || !token) return null;

  try {
    const [header, payload, signature, extra] = token.split(".");
    if (!header || !payload || !signature || extra) return null;
    const metadata = JSON.parse(
      new TextDecoder().decode(decodeBase64Url(header)),
    ) as {
      alg?: string;
      typ?: string;
    };
    if (metadata.alg !== "HS256") return null;

    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"],
    );
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      decodeBase64Url(signature),
      new TextEncoder().encode(`${header}.${payload}`),
    );
    if (!valid) return null;

    const claims = JSON.parse(
      new TextDecoder().decode(decodeBase64Url(payload)),
    ) as {
      exp?: number;
      email?: string;
    };
    if (!claims.exp || claims.exp <= Date.now() / 1000 || !claims.email)
      return null;
    const email = claims.email.toLowerCase();
    return (await hasOwnerPanelAccess(email, ownerEmails)) ? email : null;
  } catch {
    return null;
  }
}

export function isPrimaryOwnerEmail(email: string) {
  const ownerEmails =
    env("ETH_OWNER_EMAILS")?.trim() || env("OWNER_EMAILS")?.trim() || "";
  return ownerEmails
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean)
    .includes(email.trim().toLowerCase());
}

export async function getOwnerPermissions(email: string) {
  // The primary owner is the platform root administrator. The wildcard is
  // interpreted server-side by hasOwnerPermission; delegated admins still use
  // their explicitly granted permission list.
  if (isPrimaryOwnerEmail(email)) return ["*"];
  try {
    const [admin] = await db
      .select({ permissions: delegatedAdmins.permissions })
      .from(delegatedAdmins)
      .where(eq(delegatedAdmins.email, email.toLowerCase()))
      .limit(1);
    return Array.isArray(admin?.permissions) ? admin.permissions : [];
  } catch {
    return [];
  }
}

export async function hasOwnerPermission(email: string, permission: string) {
  const permissions = await getOwnerPermissions(email);
  return permissions.includes("*") || permissions.includes(permission);
}

async function hasOwnerPanelAccess(email: string, ownerEmails: string[]) {
  if (ownerEmails.includes(email.toLowerCase())) return true;
  try {
    const [admin] = await db
      .select({ email: delegatedAdmins.email })
      .from(delegatedAdmins)
      .where(eq(delegatedAdmins.email, email.toLowerCase()))
      .limit(1);
    return Boolean(admin);
  } catch {
    return false;
  }
}

export function originAllowed(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

export function discordRequest(path: string) {
  const token = env("DISCORD_BOT_TOKEN");
  if (!token) throw new Error("Discord bot integration is not configured");
  return fetch(`https://discord.com/api/v10${path}`, {
    headers: {
      authorization: `Bot ${token}`,
      "user-agent": "ETH-Discord-Integration/1.0",
    },
  });
}

export async function getDiscordUser(id: string) {
  if (!isDiscordId(id)) throw new Error("Enter a valid Discord user ID");
  const response = await discordRequest(`/users/${id}`);
  if (!response.ok) {
    throw new Error(
      response.status === 404
        ? "Discord user was not found"
        : `Discord API returned ${response.status}`,
    );
  }
  return normalizeDiscordProfile(
    (await response.json()) as {
      id: string;
      username: string;
      global_name?: string | null;
      discriminator?: string;
      avatar?: string | null;
      public_flags?: number;
      flags?: number;
    },
  );
}
