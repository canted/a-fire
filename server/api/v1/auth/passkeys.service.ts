import {
  BadRequestException,
  HttpException,
  Inject,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { randomBytes, randomUUID } from "node:crypto";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type RegistrationResponseJSON,
  type AuthenticatorTransportFuture,
} from "@simplewebauthn/server";
import { PrismaService } from "../../../prisma/prisma.service";

export function passkeyConfiguration() {
  const origins = (
    process.env.WEBAUTHN_ORIGINS ||
    process.env.APP_BASE_URL ||
    (process.env.NODE_ENV === "production"
      ? ""
      : "http://localhost:5173,http://localhost:8082")
  )
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  if (!origins.length)
    throw new Error(
      "WEBAUTHN_ORIGINS or APP_BASE_URL is required for passkeys.",
    );
  const rpID = process.env.WEBAUTHN_RP_ID || new URL(origins[0]).hostname;
  for (const origin of origins) {
    const url = new URL(origin);
    if (
      url.origin !== origin ||
      (url.protocol !== "https:" &&
        !(url.protocol === "http:" && url.hostname === "localhost")) ||
      !(url.hostname === rpID || url.hostname.endsWith(`.${rpID}`))
    )
      throw new Error("Invalid WebAuthn origin or relying party ID.");
  }
  return { origins, rpID };
}

@Injectable()
export class PasskeysService {
  @Inject(PrismaService) private readonly prisma!: PrismaService;

  async list(userId: number) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        passkeys: {
          orderBy: { created_at: "asc" },
          select: {
            id: true,
            name: true,
            created_at: true,
            last_used_at: true,
          },
        },
      },
    });
    return {
      passkeys: user.passkeys,
      // Retained for older clients: automatic passkey enrollment is retired.
      prompt: false,
    };
  }
  async remove(userId: number, id: string) {
    const result = await this.prisma.passkey.deleteMany({
      where: { id, user_id: userId },
    });
    if (!result.count) throw new BadRequestException("Passkey not found.");
  }
  private async challenge(
    challenge: string,
    purpose: string,
    userId: number | null,
  ) {
    // Expired challenges are never accepted; keep this short-lived table bounded.
    await this.prisma.passkeyChallenge.deleteMany({
      where: { expires_at: { lte: new Date() } },
    });
    const id = randomUUID();
    await this.prisma.passkeyChallenge.create({
      data: {
        id,
        challenge,
        purpose,
        user_id: userId,
        expires_at: new Date(Date.now() + 5 * 60_000),
      },
    });
    return id;
  }
  private async consume(id: string, purpose: string, userId: number | null) {
    if (typeof id !== "string" || id.length > 100)
      throw new UnauthorizedException(
        "Passkey request expired. Please try again.",
      );
    const record = await this.prisma.passkeyChallenge.findUnique({
      where: { id },
    });
    if (
      !record ||
      record.purpose !== purpose ||
      record.user_id !== userId ||
      record.expires_at <= new Date()
    )
      throw new UnauthorizedException(
        "Passkey request expired. Please try again.",
      );
    const consumed = await this.prisma.passkeyChallenge.deleteMany({
      where: { id, purpose, user_id: userId, expires_at: { gt: new Date() } },
    });
    if (consumed.count !== 1)
      throw new UnauthorizedException(
        "Passkey request already used. Please try again.",
      );
    return record.challenge;
  }
  async registrationOptions(userId: number) {
    const { rpID } = passkeyConfiguration();
    // A random stable handle avoids exposing internal account IDs to authenticators.
    await this.prisma.user.updateMany({
      where: { id: userId, passkey_user_handle: null },
      data: { passkey_user_handle: randomBytes(32).toString("base64url") },
    });
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: { passkeys: true },
    });
    if (user.passkeys.length >= 20)
      throw new BadRequestException(
        "You can keep up to 20 passkeys. Remove one before adding another.",
      );
    const options = await generateRegistrationOptions({
      rpName: "A Fire",
      rpID,
      userName: user.email,
      userDisplayName: user.username,
      userID: Buffer.from(user.passkey_user_handle!, "base64url"),
      attestationType: "none",
      authenticatorSelection: {
        residentKey: "required",
        userVerification: "required",
      },
      excludeCredentials: user.passkeys.map((key) => ({
        id: key.id,
        transports: key.transports as AuthenticatorTransportFuture[],
      })),
    });
    return {
      options,
      challengeId: await this.challenge(
        options.challenge,
        "registration",
        userId,
      ),
    };
  }
  async register(
    userId: number,
    id: string,
    response: RegistrationResponseJSON,
    name: string,
  ) {
    const challenge = await this.consume(id, "registration", userId);
    const { origins, rpID } = passkeyConfiguration();
    if (typeof name !== "string" || !name.trim() || name.trim().length > 100)
      throw new BadRequestException(
        "Give your passkey a name of up to 100 characters.",
      );
    let result;
    try {
      result = await verifyRegistrationResponse({
        response,
        expectedChallenge: challenge,
        expectedOrigin: origins,
        expectedRPID: rpID,
        requireUserVerification: true,
      });
    } catch {
      throw new BadRequestException(
        "Could not verify this passkey. Please try again.",
      );
    }
    if (!result.verified || !result.registrationInfo)
      throw new BadRequestException("Could not verify this passkey.");
    const { credential, credentialBackedUp } = result.registrationInfo;
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`;
      if ((await tx.passkey.count({ where: { user_id: userId } })) >= 20)
        throw new BadRequestException(
          "You can keep up to 20 passkeys. Remove one before adding another.",
        );
      if (await tx.passkey.findUnique({ where: { id: credential.id } }))
        throw new BadRequestException(
          "This passkey is already added. Choose another passkey.",
        );
      await tx.passkey.create({
        data: {
          id: credential.id,
          user_id: userId,
          name: name.trim(),
          public_key: Buffer.from(credential.publicKey),
          counter: BigInt(credential.counter),
          transports: credential.transports || [],
          backed_up: credentialBackedUp,
        },
      });
    });
  }
  async authenticationOptions() {
    const { rpID } = passkeyConfiguration();
    const options = await generateAuthenticationOptions({
      rpID,
      userVerification: "required",
    });
    return {
      options,
      challengeId: await this.challenge(
        options.challenge,
        "authentication",
        null,
      ),
    };
  }
  async authenticate(id: string, response: AuthenticationResponseJSON) {
    const challenge = await this.consume(id, "authentication", null);
    if (!response || typeof response.id !== "string")
      throw new UnauthorizedException("Could not sign in with this passkey.");
    const key = await this.prisma.passkey.findUnique({
      where: { id: response.id },
      include: { user: { select: { passkey_user_handle: true } } },
    });
    if (!key)
      throw new UnauthorizedException(
        "No account found for this passkey. Sign in with email instead.",
      );
    if (
      !response.response?.userHandle ||
      response.response.userHandle !== key.user.passkey_user_handle
    )
      throw new UnauthorizedException(
        "Could not verify this passkey. Try again or sign in with email.",
      );
    const { origins, rpID } = passkeyConfiguration();
    let result;
    try {
      result = await verifyAuthenticationResponse({
        response,
        expectedChallenge: challenge,
        expectedOrigin: origins,
        expectedRPID: rpID,
        requireUserVerification: true,
        credential: {
          id: key.id,
          publicKey: new Uint8Array(key.public_key),
          counter: Number(key.counter),
          transports: key.transports as AuthenticatorTransportFuture[],
        },
      });
    } catch {
      throw new UnauthorizedException(
        "Could not verify this passkey. Try again or sign in with email.",
      );
    }
    if (!result.verified)
      throw new UnauthorizedException("Could not verify this passkey.");
    // Compare-and-swap blocks concurrent counter rollback and deletion during verification.
    const updated = await this.prisma.passkey.updateMany({
      where: { id: key.id, user_id: key.user_id, counter: key.counter },
      data: {
        counter: BigInt(result.authenticationInfo.newCounter),
        backed_up: result.authenticationInfo.credentialBackedUp,
        last_used_at: new Date(),
      },
    });
    if (!updated.count)
      throw new UnauthorizedException("Passkey changed. Please try again.");
    return key.user_id;
  }
}

// Bound unauthenticated ceremony traffic without storing client-supplied identities.
@Injectable()
export class PasskeyRateLimit {
  private readonly clients = new Map<
    string,
    { count: number; until: number }
  >();
  check(ip: string) {
    const now = Date.now();
    for (const [key, value] of this.clients)
      if (value.until <= now) this.clients.delete(key);
    let entry = this.clients.get(ip);
    if (!entry) {
      if (this.clients.size >= 10_000)
        throw new HttpException("Please try again in a minute.", 429);
      entry = { count: 0, until: now + 60_000 };
      this.clients.set(ip, entry);
    }
    if (++entry.count > 30)
      throw new HttpException(
        "Too many attempts. Please try again in a minute.",
        429,
      );
  }
}
