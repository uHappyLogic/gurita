// How the Discord bridge runs a keeping, importing nothing from `vscode`: one at a time, so no two
// make the same thing in Discord twice. A call made while one runs waits for it, and the calls
// waiting are one keeping, of the latest input, made as a setup's where any of them was.

/** The part of a keeping's input the keeper reads. */
export interface KeepingInput {
  /** Whether the keeping is the one **Set up Discord** makes. */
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
    const next: { input: Input; kept: Promise<Kept> } = {
      input,
      kept: this.running.then(() => {
        this.next = undefined;
        return this.start(next.input);
      }),
    };
    this.next = next;
    return next.kept;
  }

  private start(input: Input): Promise<Kept> {
    const run = this.run(input);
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
