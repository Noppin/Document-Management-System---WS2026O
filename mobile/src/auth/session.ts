export type Tokens = {
  accessToken: string;
  refreshToken?: string;
  idToken?: string;
  expiresIn?: number;
  issuedAt: number;
};

/** Single-flight refresh; a response arriving after logout must never restore a session. */
export class Session {
  private tokens: Tokens | null = null;
  private generation = 0;
  private refreshing?: Promise<string>;

  constructor(
    private readonly refresh: (token: string) => Promise<Tokens>,
    private readonly changed: (tokens: Tokens | null) => Promise<void>,
    private readonly now = () => Date.now() / 1000,
  ) {}

  async set(tokens: Tokens | null): Promise<void> {
    this.generation++;
    this.tokens = tokens;
    this.refreshing = undefined;
    await this.changed(tokens);
  }

  async accessToken(): Promise<string> {
    const tokens = this.tokens;
    if (!tokens) throw new Error('Please sign in.');
    if (tokens.expiresIn && tokens.issuedAt + tokens.expiresIn > this.now() + 30) {
      return tokens.accessToken;
    }
    if (this.refreshing) return this.refreshing;
    const generation = this.generation;
    this.refreshing = (async () => {
      try {
        if (!tokens.refreshToken) throw new Error('Your session has expired. Please sign in again.');
        const renewed = await this.refresh(tokens.refreshToken);
        if (generation !== this.generation) throw new Error('Session changed. Please sign in again.');
        this.tokens = { ...renewed, refreshToken: renewed.refreshToken ?? tokens.refreshToken };
        await this.changed(this.tokens);
        return renewed.accessToken;
      } catch (error) {
        if (generation === this.generation) await this.set(null);
        throw error;
      } finally {
        if (generation === this.generation) this.refreshing = undefined;
      }
    })();
    return this.refreshing;
  }
}
