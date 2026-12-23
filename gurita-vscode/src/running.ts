// The note of the runs the extension holds: the terminal of each mission's running runner, keyed
// by the mission's path, with beside it the workflow step the recipe the run was started as
// declares by its `Stage:` line, when it declares one, and the terminals of the runs that
// belong to no mission, as one that opens a new idea. A mission's run is held from its start
// until its end: the end signal the runner writes, at which the mission is released and its
// terminal noted apart as waiting, or its terminal's close, whichever comes first. A waiting
// terminal stays noted until it closes, and is held for no mission. The mission windows draw the
// held missions' pages as running, the button of a conversation disabled and the workflow diagram's
// filled block pulsing, the diagram filling the noted step, and a click on any other action of a held
// mission is placed behind its run in the queue. The runs started on an existing idea are held the same way,
// in a second instance of this note, the idea's path standing wherever a mission's does here and no
// step noted (`runs.ts`). This module imports nothing from `vscode`, so the
// terminal and the step are any values.

export class RunningRuns<Terminal, Stage = string> {
  /** The terminal of each mission's running runner and the step its recipe declares, keyed by the mission's path. */
  private readonly byMission = new Map<string, { terminal: Terminal; stage?: Stage }>();

  /** The terminals of the running runners that belong to no mission. */
  private readonly starting = new Set<Terminal>();

  /** The terminal of each mission's run that ended at its end signal and is still open, keyed by the mission's path. */
  private readonly waitingByMission = new Map<string, Terminal>();

  /**
   * Holds `terminal` as the run of the mission at `mission`, noted with `stage`, the step its
   * recipe declares, when given, or, `mission` undefined, of no mission, noted with no step. A run
   * held for a mission whose note another run holds takes that note over whole, its own step or
   * none replacing the earlier one.
   */
  hold(mission: string | undefined, terminal: Terminal, stage?: Stage): void {
    if (mission === undefined) {
      this.starting.add(terminal);
    } else {
      this.byMission.set(mission, stage === undefined ? { terminal } : { terminal, stage });
    }
  }

  /**
   * Releases the mission whose run `terminal` holds, at the run's end signal: the mission is held no
   * longer, its step going with it, and `terminal` is noted as that mission's waiting terminal until
   * it closes, replacing any earlier one. Returns the mission's path, or undefined when `terminal`
   * holds no mission's run, a run following it having taken the note over or its terminal closed.
   */
  release(terminal: Terminal): string | undefined {
    for (const [mission, held] of this.byMission) {
      if (held.terminal === terminal) {
        this.byMission.delete(mission);
        this.waitingByMission.set(mission, terminal);
        return mission;
      }
    }
    return undefined;
  }

  /** Clears every note `terminal` held when it closes, its waiting included, and returns whether it held one. */
  close(terminal: Terminal): boolean {
    let cleared = this.starting.delete(terminal);
    for (const [mission, held] of this.byMission) {
      if (held.terminal === terminal) {
        this.byMission.delete(mission);
        cleared = true;
      }
    }
    for (const [mission, waiting] of this.waitingByMission) {
      if (waiting === terminal) {
        this.waitingByMission.delete(mission);
        cleared = true;
      }
    }
    return cleared;
  }

  /** The path of the mission whose run `terminal` holds, or undefined when it holds none, a run following it having taken the note over, or its run released or closed. */
  mission(terminal: Terminal): string | undefined {
    for (const [mission, held] of this.byMission) {
      if (held.terminal === terminal) {
        return mission;
      }
    }
    return undefined;
  }

  /** The terminal of the running runner of the mission at `mission`, or undefined when it has none. */
  terminal(mission: string): Terminal | undefined {
    return this.byMission.get(mission)?.terminal;
  }

  /**
   * The step noted beside the running runner of the mission at `mission`, the one its recipe
   * declares, or undefined when it has none or its recipe declares none.
   */
  stage(mission: string): Stage | undefined {
    return this.byMission.get(mission)?.stage;
  }

  /** The paths of the missions with a running runner, sorted. */
  missions(): string[] {
    return [...this.byMission.keys()].sort();
  }

  /** The terminal of the mission at `mission` whose run ended at its end signal and is still open, or undefined when it has none. */
  waiting(mission: string): Terminal | undefined {
    return this.waitingByMission.get(mission);
  }

  /** The paths of the missions with a terminal waiting after its run's end signal, sorted. */
  waitingMissions(): string[] {
    return [...this.waitingByMission.keys()].sort();
  }
}
