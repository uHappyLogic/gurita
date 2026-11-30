// The note of the runs the extension holds: the terminal of each mission's running runner, keyed
// by the mission's path, with beside it the workflow step the recipe the run was started as
// declares by its `Stage:` line, when it declares one, and the terminals of the runs a
// mission-starting row started, which belong to no mission. A mission's run is held from its start
// until its terminal closes. The mission windows draw the held missions' pages as running, every
// action button on them disabled and the workflow diagram's filled block pulsing, the diagram
// filling the noted step, and a click that still reaches the extension for a held mission is
// refused. This module imports nothing from `vscode`, so the terminal and the step are any values.

export class RunningRuns<Terminal, Stage = string> {
  /** The terminal of each mission's running runner and the step its recipe declares, keyed by the mission's path. */
  private readonly byMission = new Map<string, { terminal: Terminal; stage?: Stage }>();

  /** The terminals of the running runners a mission-starting row started. */
  private readonly starting = new Set<Terminal>();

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

  /** Clears every note `terminal` held when it closes, and returns whether it held one. */
  close(terminal: Terminal): boolean {
    let cleared = this.starting.delete(terminal);
    for (const [mission, held] of this.byMission) {
      if (held.terminal === terminal) {
        this.byMission.delete(mission);
        cleared = true;
      }
    }
    return cleared;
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
}
