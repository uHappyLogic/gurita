// How the Discord bridge runs a keeping, importing nothing from `vscode`: one at a time, so no two
// make the same thing in Discord twice. A call made while one runs waits for it, and the calls
// waiting are one keeping, of the latest input, made as a setup's where any of them was. Work no
// keeping may run beside, a rebuild's removal (`discordRebuild.ts`), takes its own turn (`alone`):
// a keeping running meanwhile would make again what the removal had just removed.

/** The part of a keeping's input the keeper reads. */
export interface KeepingInput {
  /** Whether the keeping is the one **Set up Discord** or a rebuild makes. */
  atSetup?: boolean;
}

/** Runs the keeping it is made with one at a time. */
export class SerialKeeper<Input extends KeepingInput, Kept> {
  private running: Promise<unknown> | undefined;
  private next: { input: Input; kept: Promise<Kept> } | undefined;

  constructor(private readonly run: (input: Input) => Promise<Kept>) {}

  /** Keeps `input` once any keeping running has ended, answering with what that keeping gives. */
  keep(input: Input): Promise<Kept> {
    if (this.next !== undefined) {
      this.next.input = { ...input, atSetup: input.atSetup === true || this.next.input.atSetup === true };
      return this.next.kept;
    }
    if (this.running === undefined) {
      return this.start(input);
    }
    const begin = (): Promise<Kept> => {
      if (this.running !== undefined) {
        // Work of its own took the turn meanwhile.
        return this.running.then(begin);
      }
      this.next = undefined;
      return this.start(next.input);
    };
    const next: { input: Input; kept: Promise<Kept> } = { input, kept: this.running.then(begin) };
    this.next = next;
    return next.kept;
  }

  /**
   * Runs `work` once any keeping running has ended, no keeping starting until it ended too: those
   * asked for meanwhile wait for it, the one already waiting as `alone` is called among them. `work`
   * makes no keeping of this keeper itself and waits for none, since that one would wait for it.
   */
  alone<T>(work: () => Promise<T>): Promise<T> {
    return this.hold(this.running === undefined ? work() : this.running.then(work));
  }

  private start(input: Input): Promise<Kept> {
    return this.hold(this.run(input));
  }

  /** Holds the turn for `run` until it ended. */
  private hold<T>(run: Promise<T>): Promise<T> {
    const ended = run.then(
      () => undefined,
      () => undefined,
    );
    this.running = ended;
    void ended.then(() => {
      if (this.running === ended) {
        this.running = undefined;
      }
    });
    return run;
  }
}
