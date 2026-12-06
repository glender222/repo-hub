/**
 * Login con GitHub (Auth.js v5, sesión JWT).
 *
 * - Todos entran con `read:user user:email`: la app no ve sus repos.
 * - El scope `repo` se pide solo al owner, al crear un proyecto, con un segundo
 *   signIn (`SCOPE_OWNER`). Ese token viaja cifrado dentro del JWT (que a su vez
 *   es un JWE) hasta que se crea el proyecto, y entonces se guarda cifrado en
 *   `proyectos.token_owner_cifrado`. No se guarda el token de nadie más.
 */
import NextAuth, { type DefaultSession } from "next-auth";
import { getToken } from "next-auth/jwt";
import GitHub from "next-auth/providers/github";
import { headers } from "next/headers";
import { cifrar } from "@/adapters/crypto";
import { getEnv } from "@/env";
import { registrarIngreso } from "@/services/miembros";

export const SCOPE_BASE = "read:user user:email";
export const SCOPE_OWNER = "read:user user:email repo";

declare module "next-auth" {
  interface Session {
    user: {
      miembroId: number;
      handle: string;
      /** El owner ya autorizó el scope repo en esta sesión. */
      puedeConectarRepo: boolean;
    } & DefaultSession["user"];
  }
}

type TokenRepoHub = {
  miembroId?: number;
  handle?: string;
  /** Token OAuth con scope repo, cifrado con ENCRYPTION_KEY. Solo existe tras el signIn del owner. */
  repoToken?: string;
};

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true, // detrás de Caddy
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 14 },
  pages: { signIn: "/", error: "/" },
  providers: [GitHub({ authorization: { params: { scope: SCOPE_BASE } } })],
  callbacks: {
    async jwt({ token, account, profile }) {
      const t = token as typeof token & TokenRepoHub;
      if (account && profile) {
        const p = profile as { id: number | string; login: string; name?: string | null; avatar_url?: string };
        const miembro = await registrarIngreso({
          githubId: Number(p.id),
          handle: p.login,
          nombre: p.name ?? null,
          avatarUrl: p.avatar_url ?? null,
        });
        t.miembroId = miembro.id;
        t.handle = miembro.handle;
        const scopes = (account.scope ?? "").split(/[ ,]+/);
        if (scopes.includes("repo") && account.access_token) {
          t.repoToken = cifrar(account.access_token, getEnv().ENCRYPTION_KEY);
        }
      }
      return t;
    },
    async session({ session, token }) {
      const t = token as typeof token & TokenRepoHub;
      session.user.miembroId = t.miembroId!;
      session.user.handle = t.handle!;
      session.user.puedeConectarRepo = Boolean(t.repoToken);
      return session;
    },
  },
});

/**
 * Token del owner con scope repo (cifrado), leído del JWT de la sesión en el
 * servidor. No se expone en la sesión del cliente.
 */
export async function tokenRepoCifrado(): Promise<string | null> {
  const h = await headers();
  const https = h.get("x-forwarded-proto") === "https" || (process.env.AUTH_URL ?? "").startsWith("https://");
  const t = await getToken({ req: { headers: h }, secret: getEnv().AUTH_SECRET, secureCookie: https });
  return (t as (TokenRepoHub & object) | null)?.repoToken ?? null;
}
