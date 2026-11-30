import { describe, expect, it, vi } from 'vitest';
import { Session, Tokens } from './session';

const expired: Tokens = { accessToken: 'old', refreshToken: 'refresh', issuedAt: 100, expiresIn: 60 };
const valid: Tokens = { accessToken: 'new', refreshToken: 'rotated', issuedAt: 200, expiresIn: 300 };

describe('mobile token lifecycle', () => {
  it('uses a valid access token without refreshing', async () => {
    const refresh = vi.fn();
    const session = new Session(refresh, vi.fn(), () => 210);
    await session.set(valid);
    expect(await session.accessToken()).toBe('new');
    expect(refresh).not.toHaveBeenCalled();
  });
  it('refreshes expired tokens once for concurrent API requests and persists rotation', async () => {
    const refresh = vi.fn().mockResolvedValue(valid);
    const changed = vi.fn();
    const session = new Session(refresh, changed, () => 210);
    await session.set(expired);
    expect(await Promise.all([session.accessToken(), session.accessToken()])).toEqual(['new', 'new']);
    expect(refresh).toHaveBeenCalledExactlyOnceWith('refresh');
    expect(changed).toHaveBeenLastCalledWith(valid);
  });
  it('refreshes before expiry using a 30-second safety margin', async () => {
    const refresh = vi.fn().mockResolvedValue(valid);
    const session = new Session(refresh, vi.fn(), () => 140);
    await session.set(expired);
    await session.accessToken();
    expect(refresh).toHaveBeenCalledOnce();
  });
  it('keeps the previous refresh token when a provider does not rotate it', async () => {
    const changed = vi.fn();
    const session = new Session(vi.fn().mockResolvedValue({ ...valid, refreshToken: undefined }), changed, () => 210);
    await session.set(expired);
    await session.accessToken();
    expect(changed).toHaveBeenLastCalledWith({ ...valid, refreshToken: 'refresh' });
  });
  it('clears the session when refresh fails', async () => {
    const changed = vi.fn();
    const session = new Session(vi.fn().mockRejectedValue(new Error('Invalid grant')), changed, () => 210);
    await session.set(expired);
    await expect(session.accessToken()).rejects.toThrow('Invalid grant');
    expect(changed).toHaveBeenLastCalledWith(null);
    await expect(session.accessToken()).rejects.toThrow('Please sign in');
  });
  it('never restores an in-flight token refresh after logout', async () => {
    let finish!: (value: Tokens) => void;
    const changed = vi.fn();
    const session = new Session(() => new Promise((resolve) => { finish = resolve; }), changed, () => 210);
    await session.set(expired);
    const pending = session.accessToken();
    await session.set(null);
    finish(valid);
    await expect(pending).rejects.toThrow('Session changed');
    expect(changed).toHaveBeenLastCalledWith(null);
    await expect(session.accessToken()).rejects.toThrow('Please sign in');
  });
  it('does not let an old failed refresh clear a newer login', async () => {
    let fail!: (error: Error) => void;
    const session = new Session(() => new Promise((_, reject) => { fail = reject; }), vi.fn(), () => 210);
    await session.set(expired);
    const pending = session.accessToken();
    await session.set(valid);
    fail(new Error('Old refresh failed'));
    await expect(pending).rejects.toThrow('Old refresh failed');
    expect(await session.accessToken()).toBe('new');
  });
  it('requires sign-in when no session exists', async () => {
    const session = new Session(vi.fn(), vi.fn());
    await expect(session.accessToken()).rejects.toThrow('Please sign in');
  });
  it('requires sign-in when an expired session has no refresh token', async () => {
    const refresh = vi.fn();
    const changed = vi.fn();
    const session = new Session(refresh, changed, () => 210);
    await session.set({ ...expired, refreshToken: undefined });
    await expect(session.accessToken()).rejects.toThrow('session has expired');
    expect(refresh).not.toHaveBeenCalled();
    expect(changed).toHaveBeenLastCalledWith(null);
  });
});
