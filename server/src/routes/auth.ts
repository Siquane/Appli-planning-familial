import { Router } from "express";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { z } from "zod";
import { prisma } from "../db";
import { removeObjects } from "../lib/storage";
import { generateRefreshToken, hashRefreshToken, signAccessToken, verifyAccessToken } from "../lib/jwt";
import { requireAuth } from "../middleware/auth";
import { sendLoginCode, sendPasswordResetCode } from "../services/mailer";
import { accountLimiter, loginLimiter } from "../middleware/rateLimits";
import { InviteError, findLiveInvite } from "../lib/family";
import { heirCandidates, leaveFamilyBehind } from "../lib/familyHandover";
import { consumeChildCode } from "../lib/childAccess";

export const authRouter = Router();

function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (parts[0]?.[0] ?? "").toUpperCase() + (parts[1]?.[0] ?? "").toUpperCase();
}

const signupSchema = z.object({
  email: z.string().trim().email("Adresse e-mail invalide"),
  password: z.string().min(8, "Le mot de passe doit contenir au moins 8 caractères"),
  name: z.string().trim().min(1),
  /** Joining an existing family with the code a parent gave. */
  familyCode: z.string().trim().max(40).optional(),
  /** Required to create any account: one must be at least 15 (the digital age of majority in France). */
  age15: z.boolean().optional(),
});

authRouter.post("/signup", accountLimiter, async (req, res) => {
  const parsed = signupSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Requête invalide" });
  const { email, password, name, familyCode, age15 } = parsed.data;

  const existing = await findUserByEmail(email);
  if (existing) return res.status(409).json({ error: "Cette adresse a déjà un compte. Connecte-toi, ou touche « Mot de passe oublié »." });

  if (age15 !== true) return res.status(400).json({ error: "Pour créer un compte, il faut avoir 15 ans ou plus." });

  let join: { ownerId: string; role: string } | null = null;
  if (familyCode) {
    try {
      const invite = await findLiveInvite(familyCode);
      join = { ownerId: invite.ownerId, role: invite.role };
    } catch (e) {
      if (e instanceof InviteError) return res.status(400).json({ error: e.message, code: "invalid_family_code" });
      throw e;
    }
  }

  const user = await createAccount({ email, passwordHash: await bcrypt.hash(password, 12), name, join });
  const tokens = await issueTokens(user.id, user.email);
  res.status(201).json({ user: publicUser(user), ...tokens });
});

function createAccount(a: { email: string; passwordHash: string; name: string; join?: { ownerId: string; role: string } | null }) {
  return prisma.user.create({
    data: {
      email: a.email,
      passwordHash: a.passwordHash,
      name: a.name,
      initials: initialsFor(a.name),
      constraints: { create: {} },
      ...(a.join ? { familyOwnerId: a.join.ownerId, familyRole: a.join.role } : {}),
    },
  });
}

const loginSchema = z.object({ email: z.string().trim().email(), password: z.string() });

authRouter.post("/login", loginLimiter, async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Une information n'est pas valable. Vérifie ce que tu as saisi et réessaie." });
  const { email, password } = parsed.data;

  const user = await findUserByEmail(email);
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return res.status(401).json({ error: "E-mail ou mot de passe incorrect. Vérifie-les, ou touche « Mot de passe oublié »." });
  }
  const tokens = await issueTokens(user.id, user.email);
  res.json({ user: publicUser(user), ...tokens });
});

// Connexion d'un enfant avec le code donné par un parent (lib/childAccess.ts).
authRouter.post("/child-code", loginLimiter, async (req, res) => {
  const parsed = z.object({ code: z.string().trim().min(1).max(40) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Saisis le code donné par ton parent." });
  const accountId = await consumeChildCode(parsed.data.code);
  const user = accountId ? await prisma.user.findUnique({ where: { id: accountId } }) : null;
  if (!user || user.familyRole !== "child" || !user.familyOwnerId) {
    return res.status(401).json({ error: "Ce code n'est pas valable ou a expiré. Demande un nouveau code à ton parent.", code: "invalid_child_code" });
  }
  const tokens = await issueTokens(user.id, user.email);
  res.json({ user: publicUser(user), ...tokens });
});

// --- Password reset by 6-digit e-mail code ---------------------------------

const RESET_CODE_TTL_MINUTES = 15;
const RESET_MAX_ATTEMPTS = 5;
const RESET_RESEND_COOLDOWN_MS = 60_000;

const hashResetCode = (code: string) => crypto.createHash("sha256").update(code).digest("hex");

// Emails were stored as typed at signup, so match case-insensitively. The
// database compares with ILIKE, where « _ » stands for any character: the
// address is compared again here, or jean_a@… could open jeanxa@…'s account.
async function findUserByEmail(input: string) {
  const email = input.trim();
  const found = await prisma.user.findMany({ where: { email: { equals: email, mode: "insensitive" } }, orderBy: { createdAt: "asc" } });
  const same = found.filter((u) => u.email.toLowerCase() === email.toLowerCase());
  return same.find((u) => u.email === email) ?? same[0] ?? null;
}

const appSchema = z.enum(["passerelle", "cervelle"]).default("passerelle");
const forgotSchema = z.object({ email: z.string().trim().email("Adresse e-mail invalide"), app: appSchema });

authRouter.post("/forgot-password", accountLimiter, async (req, res) => {
  const parsed = forgotSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Requête invalide" });

  // Always answer the same way so the endpoint can't reveal which emails have an account.
  const user = await findUserByEmail(parsed.data.email);
  if (!user) return res.json({ ok: true });

  const recent = await prisma.passwordResetCode.findFirst({
    where: { userId: user.id, createdAt: { gt: new Date(Date.now() - RESET_RESEND_COOLDOWN_MS) } },
  });
  if (recent) return res.json({ ok: true });

  const code = crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");
  await prisma.passwordResetCode.deleteMany({ where: { userId: user.id } });
  await prisma.passwordResetCode.create({
    data: { userId: user.id, codeHash: hashResetCode(code), expiresAt: new Date(Date.now() + RESET_CODE_TTL_MINUTES * 60_000) },
  });

  try {
    await sendPasswordResetCode({ email: user.email, name: user.name }, code, RESET_CODE_TTL_MINUTES, parsed.data.app);
  } catch (err) {
    console.error("[auth] password reset mail failed", err);
    await prisma.passwordResetCode.deleteMany({ where: { userId: user.id } });
    // 500, not 502: the app retries 502/503/504 as a sleeping-server symptom.
    return res.status(500).json({ error: "L'e-mail n'a pas pu être envoyé. Réessaie dans un instant." });
  }
  res.json({ ok: true });
});

const resetSchema = z.object({
  email: z.string().trim().email("Adresse e-mail invalide"),
  code: z.string().trim().regex(/^\d{6}$/, "Le code contient 6 chiffres"),
  password: z.string().min(8, "Le mot de passe doit contenir au moins 8 caractères"),
});

authRouter.post("/reset-password", loginLimiter, async (req, res) => {
  const parsed = resetSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Requête invalide" });
  const { email, code, password } = parsed.data;

  const invalid = () => res.status(400).json({ error: "Ce code ne marche pas ou a expiré. Demande un nouveau code." });

  const user = await findUserByEmail(email);
  if (!user) return invalid();

  const stored = await prisma.passwordResetCode.findFirst({ where: { userId: user.id }, orderBy: { createdAt: "desc" } });
  if (!stored || stored.expiresAt < new Date()) return invalid();
  // L'essai est compté avant la vérification : des essais envoyés en même temps
  // ne passent pas au-delà de la limite.
  const counted = await prisma.passwordResetCode.updateMany({ where: { id: stored.id, attempts: { lt: RESET_MAX_ATTEMPTS } }, data: { attempts: { increment: 1 } } });
  if (counted.count === 0) return invalid();

  const matches = crypto.timingSafeEqual(Buffer.from(hashResetCode(code)), Buffer.from(stored.codeHash));
  if (!matches) return invalid();

  const passwordHash = await bcrypt.hash(password, 12);
  await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { passwordHash } }),
    prisma.passwordResetCode.deleteMany({ where: { userId: user.id } }),
    // Sign out every other device that knew the old password.
    prisma.refreshToken.deleteMany({ where: { userId: user.id } }),
  ]);

  const tokens = await issueTokens(user.id, user.email);
  res.json({ user: publicUser(user), ...tokens });
});

// --- Sign in (or sign up) with a 6-digit e-mail code, no password ----------
// Used by the Cervelle app. The code proves the address: for a new address,
// the verify step creates the account (name + age15 required).

const LOGIN_CODE_TTL_MINUTES = 15;
const LOGIN_MAX_ATTEMPTS = 5;

const emailCodeSchema = z.object({ email: z.string().trim().email("Adresse e-mail invalide"), app: appSchema.default("cervelle") });

authRouter.post("/email-code", accountLimiter, async (req, res) => {
  const parsed = emailCodeSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Requête invalide" });
  const email = parsed.data.email.toLowerCase();

  // Same answer whether the address has an account or not.
  const recent = await prisma.emailLoginCode.findFirst({ where: { email, createdAt: { gt: new Date(Date.now() - RESET_RESEND_COOLDOWN_MS) } } });
  if (recent) return res.json({ ok: true });

  const user = await findUserByEmail(email);
  const code = crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");
  await prisma.emailLoginCode.deleteMany({ where: { email } });
  await prisma.emailLoginCode.create({ data: { email, codeHash: hashResetCode(code), expiresAt: new Date(Date.now() + LOGIN_CODE_TTL_MINUTES * 60_000) } });
  try {
    await sendLoginCode({ email: user?.email ?? parsed.data.email, name: user?.name }, code, LOGIN_CODE_TTL_MINUTES, parsed.data.app);
  } catch (err) {
    console.error("[auth] login code mail failed", err);
    await prisma.emailLoginCode.deleteMany({ where: { email } });
    return res.status(500).json({ error: "L'e-mail n'a pas pu être envoyé. Réessaie dans un instant." });
  }
  res.json({ ok: true });
});

const emailCodeVerifySchema = z.object({
  email: z.string().trim().email("Adresse e-mail invalide"),
  code: z.string().trim().regex(/^\d{6}$/, "Le code contient 6 chiffres"),
  /** Only for a new address. */
  name: z.string().trim().max(60).optional(),
  age15: z.boolean().optional(),
});

authRouter.post("/email-code/verify", loginLimiter, async (req, res) => {
  const parsed = emailCodeVerifySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Requête invalide" });
  const email = parsed.data.email.toLowerCase();
  const invalid = () => res.status(400).json({ error: "Ce code ne marche pas ou a expiré. Demande un nouveau code." });

  const stored = await prisma.emailLoginCode.findFirst({ where: { email }, orderBy: { createdAt: "desc" } });
  if (!stored || stored.expiresAt < new Date()) return invalid();
  // Essai compté avant la vérification (voir reset-password).
  const counted = await prisma.emailLoginCode.updateMany({ where: { id: stored.id, attempts: { lt: LOGIN_MAX_ATTEMPTS } }, data: { attempts: { increment: 1 } } });
  if (counted.count === 0) return invalid();
  const matches = crypto.timingSafeEqual(Buffer.from(hashResetCode(parsed.data.code)), Buffer.from(stored.codeHash));
  if (!matches) return invalid();

  let user = await findUserByEmail(email);
  let created = false;
  if (!user) {
    // New address: the code stays valid while the app asks for the name.
    const name = parsed.data.name?.trim();
    if (!name) return res.status(400).json({ error: "Indique ton prénom pour créer ton compte.", code: "needs_profile" });
    if (parsed.data.age15 !== true) return res.status(400).json({ error: "Pour créer un compte, il faut avoir 15 ans ou plus.", code: "needs_profile" });
    // No password: a random one nobody knows. « Mot de passe oublié » can set one later.
    user = await createAccount({ email: parsed.data.email.trim(), passwordHash: await bcrypt.hash(crypto.randomBytes(32).toString("hex"), 12), name });
    created = true;
  }
  await prisma.emailLoginCode.deleteMany({ where: { email } });
  const tokens = await issueTokens(user.id, user.email);
  res.status(created ? 201 : 200).json({ user: publicUser(user), created, ...tokens });
});

/** Vérifie un code reçu par e-mail (essai compté d'abord). L'appelant l'efface une fois l'action faite. */
async function checkEmailCode(email: string, code: string): Promise<boolean> {
  const stored = await prisma.emailLoginCode.findFirst({ where: { email }, orderBy: { createdAt: "desc" } });
  if (!stored || stored.expiresAt < new Date()) return false;
  const counted = await prisma.emailLoginCode.updateMany({ where: { id: stored.id, attempts: { lt: LOGIN_MAX_ATTEMPTS } }, data: { attempts: { increment: 1 } } });
  if (counted.count === 0) return false;
  if (!crypto.timingSafeEqual(Buffer.from(hashResetCode(code)), Buffer.from(stored.codeHash))) return false;
  return true;
}

authRouter.post("/refresh", async (req, res) => {
  const refreshToken = req.body?.refreshToken as string | undefined;
  if (!refreshToken) return res.status(400).json({ error: "Ta session a expiré. Reconnecte-toi." });

  const hash = hashRefreshToken(refreshToken);
  const stored = await prisma.refreshToken.findUnique({ where: { tokenHash: hash } });
  if (!stored || stored.expiresAt < new Date()) return res.status(401).json({ error: "Ta session a expiré. Reconnecte-toi." });

  const user = await prisma.user.findUnique({ where: { id: stored.userId } });
  if (!user) return res.status(401).json({ error: "Ta session a expiré. Reconnecte-toi." });

  // Deux renouvellements simultanés (appli + widget) : un seul gagne, l'autre
  // reçoit un refus normal plutôt qu'une erreur serveur.
  const { count } = await prisma.refreshToken.deleteMany({ where: { id: stored.id } });
  if (count === 0) return res.status(401).json({ error: "Ta session a expiré. Reconnecte-toi." });
  const tokens = await issueTokens(user.id, user.email);
  res.json({ user: publicUser(user), ...tokens });
});

authRouter.post("/logout", async (req, res) => {
  const refreshToken = req.body?.refreshToken as string | undefined;
  if (refreshToken) {
    await prisma.refreshToken.deleteMany({ where: { tokenHash: hashRefreshToken(refreshToken) } });
  }
  // Ce téléphone ne doit plus recevoir les alertes du compte qui se déconnecte.
  const pushToken = req.body?.pushToken;
  if (typeof pushToken === "string" && pushToken) {
    await prisma.pushToken.deleteMany({ where: { token: pushToken } });
  }
  res.status(204).end();
});

authRouter.get("/me", requireAuth, async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.accountId } });
  if (!user) return res.status(404).json({ error: "Introuvable : ça a peut-être été supprimé entre-temps. Actualise l'écran." });
  res.json({ user: publicUser(user) });
});

// Change one's display name (shown as « Salut, … » and in the avatar).
authRouter.patch("/me", requireAuth, async (req, res) => {
  const parsed = z.object({ name: z.string().trim().min(1, "Un prénom est nécessaire").max(80, "Nom trop long") }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
  const user = await prisma.user.update({ where: { id: req.accountId }, data: { name: parsed.data.name, initials: initialsFor(parsed.data.name) } });
  res.json({ user: publicUser(user) });
});

// Delete one's account and everything in it (RGPD right to erasure, also
// required by the Play Store). The password confirms it's really the owner.
// Every table cascades from User; stored files (R2) are removed first.
authRouter.delete("/me", requireAuth, loginLimiter, async (req, res) => {
  // Confirmation : le mot de passe, ou un code reçu par e-mail (POST /auth/email-code)
  // pour un compte créé sans mot de passe.
  const parsed = z
    .object({
      password: z.string().min(1).optional(),
      emailCode: z.string().trim().regex(/^\d{6}$/, "Le code contient 6 chiffres").optional(),
      confirmFamily: z.boolean().optional(),
      heirId: z.string().optional(),
    })
    .refine((b) => !!b.password || !!b.emailCode, { message: "Mot de passe requis" })
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
  const user = await prisma.user.findUnique({ where: { id: req.accountId } });
  if (!user) return res.status(404).json({ error: "Introuvable : ça a peut-être été supprimé entre-temps. Actualise l'écran." });
  if (parsed.data.emailCode) {
    if (!(await checkEmailCode(user.email.toLowerCase(), parsed.data.emailCode))) return res.status(401).json({ error: "Ce code ne marche pas ou a expiré. Demande un nouveau code." });
  } else if (!(await bcrypt.compare(parsed.data.password!, user.passwordHash))) {
    return res.status(401).json({ error: "Mot de passe incorrect" });
  }
  // The owner's account IS the family's data: it moves to another adult of the
  // family when there is one, so the others keep their planning.
  const parsedBody = parsed.data;
  const members = user.familyOwnerId ? [] : await prisma.user.findMany({ where: { familyOwnerId: user.id }, select: { id: true, name: true, familyRole: true } });
  let heirId: string | null = null;
  if (members.length > 0) {
    const heirs = await heirCandidates(user.id);
    if (parsedBody.heirId && !heirs.some((h) => h.id === parsedBody.heirId)) {
      return res.status(400).json({ error: "Cette personne ne peut pas reprendre la famille." });
    }
    heirId = parsedBody.heirId ?? heirs[0]?.id ?? null;
    if (parsedBody.confirmFamily !== true) {
      const heirName = heirs.find((h) => h.id === heirId)?.name;
      return res.status(409).json({
        error: heirName
          ? `${members.length} autre${members.length > 1 ? "s" : ""} compte${members.length > 1 ? "s" : ""} partage${members.length > 1 ? "nt" : ""} cette famille. ${heirName} la reprendra avec son planning, son budget et ses documents, et les autres comptes seront prévenus.`
          : `${members.length} autre${members.length > 1 ? "s" : ""} compte${members.length > 1 ? "s" : ""} partage${members.length > 1 ? "nt" : ""} le planning de cette famille. Aucun adulte ne peut le reprendre : le planning partagé sera effacé, mais chacun garde son compte, son budget et ses documents personnels.`,
        code: "family_has_members",
        members: members.length,
        heir: heirName ?? null,
        heirs,
      });
    }
    await leaveFamilyBehind(user.id, user.name, heirId);
  }
  const files = await prisma.document.findMany({ where: { userId: user.id }, select: { fileKey: true } });
  // Cervelle: the children's profiles go with the account (cascade), so their
  // course and test photos must leave storage too.
  const learnerIds = (await prisma.learner.findMany({ where: { userId: user.id }, select: { id: true } })).map((l) => l.id);
  const [revisions, exams, receipts] = await Promise.all([
    prisma.revision.findMany({ where: { learnerId: { in: learnerIds } }, select: { photoKeys: true } }),
    prisma.examReview.findMany({ where: { learnerId: { in: learnerIds } }, select: { photoKeys: true } }),
    prisma.splitExpense.findMany({ where: { group: { userId: user.id }, photoKey: { not: null } }, select: { photoKey: true } }),
  ]);
  await removeObjects([...files.map((f) => f.fileKey), ...[...revisions, ...exams].flatMap((r) => r.photoKeys), ...receipts.map((r) => r.photoKey!)]);
  await prisma.user.delete({ where: { id: user.id } });
  await prisma.emailLoginCode.deleteMany({ where: { email: user.email.toLowerCase() } });
  res.status(204).end();
});

async function issueTokens(userId: string, email: string) {
  const accessToken = signAccessToken({ sub: userId, email });
  const { token: refreshToken, hash, expiresAt } = generateRefreshToken();
  await prisma.refreshToken.create({ data: { userId, tokenHash: hash, expiresAt } });
  return { accessToken, refreshToken };
}

export function publicUser(user: { id: string; email: string; name: string; initials: string; familyOwnerId: string | null; familyRole: string; familyNotice?: string | null; childMemberId?: string | null }) {
  const child = user.familyRole === "child";
  return {
    id: user.id,
    // L'adresse technique d'un compte enfant n'est jamais montrée.
    email: child ? "" : user.email,
    /** Compte enfant : le membre de la famille qu'il est. */
    childMemberId: child ? (user.childMemberId ?? null) : null,
    name: user.name,
    initials: user.initials,
    /** The family's id (the owner's): what the store identifies the subscription with. */
    familyId: user.familyOwnerId ?? user.id,
    /** "owner" | "full" | "planning" | "child". */
    familyRole: user.familyOwnerId ? user.familyRole : "owner",
    /** One-time message after the family changed hands (see lib/familyHandover.ts), null otherwise. */
    familyNotice: parseNotice(user.familyNotice),
  };
}

// exported for the calendar OAuth callback routes, which authenticate the
// in-flight request via the access token embedded in `state`.
export function userIdFromAccessToken(token: string): string {
  return verifyAccessToken(token).sub;
}

function parseNotice(raw: string | null | undefined): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
