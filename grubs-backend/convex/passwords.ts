'use node';
/* The password: scrypt with a random salt. Only the hash is stored. */
import { randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { ConvexError, v } from 'convex/values';
import { action, internalAction } from './_generated/server';
import { internal } from './_generated/api';
import { sha256 } from './crypto';

const COST = { n: 2 ** 16, r: 8, p: 2 };

function scrypt(password: string, salt: Buffer, c: { n: number; r: number; p: number }): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scryptCb(password.normalize('NFC'), salt, 32, { N: c.n, r: c.r, p: c.p, maxmem: 256 * c.n * c.r }, (e, key) => (e ? reject(e) : resolve(key))),
  );
}

export const set = internalAction({
  args: { password: v.string() },
  returns: v.null(),
  handler: async (ctx, { password }) => {
    const salt = randomBytes(16);
    const hash = await scrypt(password, salt, COST);
    await ctx.runMutation(internal.session.storePassword, { salt: salt.toString('hex'), hash: hash.toString('hex'), ...COST });
    return null;
  },
});

export const signIn = action({
  args: { password: v.string(), device: v.optional(v.string()) },
  returns: v.object({ token: v.string(), device: v.string() }),
  handler: async (ctx, { password, device }): Promise<{ token: string; device: string }> => {
    const wrong = () => new ConvexError({ code: 'wrong', message: 'That is not the password.' });
    if (!password || password.length > 500 || (device && device.length > 200)) throw wrong();
    let ip: string | null = null;
    try {
      ip = (await ctx.meta.getRequestMetadata()).ip;
    } catch {
      // Not available in every environment; the overall limit still holds.
    }
    const turn = await ctx.runMutation(internal.session.reserveTry, { ip, device });
    if (!turn.ok) {
      const min = Math.max(1, Math.ceil(turn.waitMs / 60_000));
      throw new ConvexError({ code: 'slow', message: `Too many tries. Wait ${min} minute${min === 1 ? '' : 's'} and try again.` });
    }
    const stored = await ctx.runQuery(internal.session.readPassword, {});
    if (!stored) throw new ConvexError({ code: 'unset', message: 'Not set up yet.' });
    const got = await scrypt(password, Buffer.from(stored.salt, 'hex'), stored);
    if (!timingSafeEqual(got, Buffer.from(stored.hash, 'hex'))) throw wrong();
    const token = randomBytes(32).toString('base64url');
    const newDevice = randomBytes(32).toString('base64url');
    const opened = await ctx.runMutation(internal.session.open, {
      passwordId: stored._id,
      tokenHash: await sha256(token),
      deviceHash: await sha256(newDevice),
      keys: turn.keys,
    });
    if (!opened) throw wrong();
    return { token, device: newDevice };
  },
});
