<script module lang="ts">
  // The pause menu's static art paths. The exporter's dom_art() scan
  // publishes exactly the literal paths written in this file, so every
  // entry stays a whole literal path (no template strings) and the paths
  // keep existing in the export.

  // The Max EN stock digits, 100–1000: the source's own digits for 100–600
  // (KGT images 18–23), then HPA-971's authored art for 700–1000.
  export const EN_DIGITS = [
    'ui/18.png',
    'ui/19.png',
    'ui/20.png',
    'ui/21.png',
    'ui/22.png',
    'ui/23.png',
    'en/7.png',
    'en/8.png',
    'en/9.png',
    'en/10.png',
  ] as const;
</script>

<script lang="ts">
  import { onDestroy, tick } from 'svelte';
  import { ACHIEVEMENT_IDS } from './achievements/rules';
  import ControlsPanel, {
    type BindDevice,
    type CaptureState,
  } from './ControlsPanel.svelte';
  import { ASSET_BASE } from './game/assetBase';
  import type { CheatOptions } from './game/cheats';
  import type { Who } from './game/characters';
  import {
    assign,
    buttonLabel,
    keyLabel,
    RESERVED_KEYS,
    resetControls,
    type AttackControl,
    type BindableControl,
    type Controls,
    type Displacement,
    type RawPadEdge,
  } from './game/input';
  import type { PracticeOptions } from './game/matchTypes';
  import type { GameStatus } from './game/scene';
  import { STAGE_CATALOG, type Stage } from './game/stages';
  import { chooseLanguage, language, languageStep, LANGUAGES, t } from './i18n';
  import type { WindSetting } from './game/wind';
  import { fighterName, ROSTER } from './instructions/fighters';
  import {
    CHEAT_GROUPS,
    changedCheats,
    isChangedCheat,
    opponentChoiceOf,
    opponentStep,
    resetCheats,
    resolvePadMenu,
    stageStep,
    stepCheat,
    summonables,
    summonStep,
    SUMMON_COLUMNS,
    tabStep,
    tileStyle,
    toggleSide,
    windNoteArgs,
    windStep,
    type MenuIdentity,
    type MenuTab,
    type OpponentChoice,
  } from './menu';

  // The wind row's arrow box (HPA-1050), per mockup.
  const WIND_GLYPHS: Record<WindSetting, string> = {
    off: '–',
    right: '→',
    left: '←',
    galeRight: '⇉',
    galeLeft: '⇇',
  };

  // One dialog, three contents: the Match, Cheats and Controls tabs, and
  // the alternate Summon overlay App opens with Ctrl+Backquote.
  export type MenuView = 'match' | 'cheats' | 'summon';

  interface Props {
    open: boolean;
    view: MenuView;
    status: GameStatus;
    practice: PracticeOptions;
    cheats: CheatOptions;
    controls: Controls;
    fighter: Who;
    opponent: Who;
    stage: Stage;
    identity: MenuIdentity;
    mePending: boolean;
    profileRow: boolean;
    onclose: () => void;
    onopponentchoice: (value: OpponentChoice) => void;
    onpractice: (changes: Partial<PracticeOptions>) => void;
    oncheats: (changes: Partial<CheatOptions>) => void;
    oncontrols: (next: Controls) => void;
    onseal: () => void;
    onfighter: (who: Who) => void;
    onopponent: (who: Who) => void;
    onstage: (stage: Stage) => void;
    onmusic: (on: boolean) => void;
    onselect: () => void;
    onsummon: (who: Who, side: -1 | 1) => Promise<void>;
  }

  let {
    open,
    view,
    status,
    practice,
    cheats,
    controls,
    fighter,
    opponent,
    stage,
    identity,
    mePending,
    profileRow,
    onclose,
    onopponentchoice,
    onpractice,
    oncheats,
    oncontrols,
    onseal,
    onfighter,
    onopponent,
    onstage,
    onmusic,
    onselect,
    onsummon,
  }: Props = $props();

  let dialog = $state<HTMLDialogElement>();
  // The dialog's own view state: the active tab and, for Summon, the grid
  // cursor and the side it would join. Opening resets them.
  let tab = $state<MenuTab>('match');
  let cursor = $state(0);
  let side = $state<-1 | 1>(-1);
  let summoning = $state(false);
  // Controls tab state (HPA-1220): the player being edited, the preferred
  // binding column ↑/↓ restores on each row, the one listening capture and
  // its conflict/refusal note. Opening resets them; closing, a player or
  // tab change and teardown all clear the capture.
  let controlsPlayer = $state<0 | 1>(0);
  let bindColumn = $state<BindDevice>('keyboard');
  let capture = $state<CaptureState | null>(null);
  // The pad id seen when a controller capture started: a reused native index
  // with a new id is a different device, so its held buttons bind nothing.
  let capturePadId: string | null = null;
  // The last focused binding cell, so a pad disconnect that disables its
  // focused controller cell can restore focus to the same action's keyboard
  // cell instead of stranding keys on the body.
  let focusedBind = $state<{
    player: 0 | 1;
    action: BindableControl;
    device: BindDevice;
  } | null>(null);
  // The live note under the Controls rows, held as the text's lookup so a
  // language switch rewrites it too.
  let controlsNote = $state<(() => string) | null>(null);
  // Set by pad navigation, cleared by a pointer press: programmatic focus
  // after opening with the mouse draws no :focus-visible ring, so the pad
  // path marks the dialog and the CSS draws the ring for every focus.
  let padFocus = $state(false);
  // Set when Esc ended a capture in keydown: a native cancel still arriving
  // for that same press is spent here instead of closing the dialog.
  let ignoreNextCancel = false;
  // A Space that ended a capture in keydown must not click the refocused
  // cell on its keyup either; spent by the dialog's keyup guard.
  let suppressKeyupCode: string | null = null;
  let note = $state<{
    kind: 'load' | 'ok' | 'error';
    text: () => string;
  } | null>(null);
  // The confirm generation, bumped on each confirm and on open, so a
  // settle from an earlier visit writes nothing into the new one.
  let summonSeq = 0;
  // Every settled confirm bumps this — a superseded one's included,
  // whose suppression writes nothing else a test could wait on.
  let summonSettles = $state(0);

  $effect(() => {
    if (open) {
      // A confirm that outlived its visit can still settle after this
      // one starts: spending its generation keeps its late outcome —
      // the note and the dialog refocus — out of the reopened view.
      summonSeq++;
      tab = view === 'cheats' ? 'cheats' : 'match';
      cursor = 0;
      side = -1;
      summoning = false;
      note = null;
      capture = null;
      capturePadId = null;
      focusedBind = null;
      controlsPlayer = 0;
      bindColumn = 'keyboard';
      controlsNote = null;
      padFocus = false;
      ignoreNextCancel = false;
      suppressKeyupCode = null;
      if (dialog && !dialog.open) dialog.showModal();
      // The summon grid highlights its first cell; focus rides there too,
      // so an immediate Enter confirms the fighter instead of clicking
      // whichever button the dialog landed on (Back to game). The tick
      // waits out this reset's own flush: a tile still disabled by the
      // prior visit's `summoning` cannot take focus.
      if (view === 'summon') void tick().then(() => focusCell(0));
    } else if (dialog?.open) {
      dialog.close();
    }
  });

  // Every row takes programmatic focus so ↑/↓ can land on one whose
  // controls are all disabled; otherwise the walk sits on the row's
  // first enabled control. Re-runs as each tab mounts its rows.
  $effect(() => {
    void tab;
    void view;
    for (const row of dialog?.querySelectorAll<HTMLElement>('[data-row]') ?? [])
      row.tabIndex = -1;
  });

  // A tab switch unmounts the panel focus sat in, dropping focus to the
  // body — outside the dialog, where the keydown model cannot hear it.
  // Pull it back to the bare dialog when it escaped.
  $effect(() => {
    void tab;
    if (dialog?.open && !dialog.contains(document.activeElement))
      dialog.focus();
  });

  // ↑/↓ land a row's first enabled control — a portrait, then a stepper's
  // ◀, a checkbox, an input — or the row itself when everything it holds
  // is disabled. The portrait precedes the steppers: Enter on it opens
  // character select rather than stepping (and restarting) at once. On a
  // Controls action row the preferred binding column is restored instead
  // (the keyboard column on a fixed Move row, where the controller cell
  // cannot take focus).
  function focusRow(row: HTMLElement | undefined) {
    if (!row) return;
    const cells = row.querySelectorAll<HTMLElement>('[data-bind-cell]');
    if (cells.length) {
      const preferred =
        [...cells].find(
          (cell) =>
            cell.dataset.bindCell === bindColumn &&
            !(cell as HTMLButtonElement).disabled,
        ) ?? [...cells].find((cell) => !(cell as HTMLButtonElement).disabled);
      (preferred ?? row).focus();
      return;
    }
    const control =
      row.querySelector<HTMLElement>('.tilebtn:not([disabled])') ??
      row.querySelector<HTMLElement>('[data-step] button:not([disabled])') ??
      row.querySelector<HTMLElement>(
        'input:not([disabled]), button:not([disabled])',
      );
    (control ?? row).focus();
  }

  function focusBindCell(
    player: 0 | 1,
    action: BindableControl,
    device: BindDevice,
  ) {
    if (player !== controlsPlayer || !dialog?.open) return;
    const cellOf = (which: BindDevice) =>
      dialog?.querySelector<HTMLElement>(
        `[data-bind-cell="${which}"][data-action="${action}"]`,
      );
    // A disabled cell (a controller cell whose pad is gone) cannot take
    // focus — calling it strands focus on the body, so fall back to the
    // same action's keyboard cell, which is always enabled.
    const cell = cellOf(device);
    if (cell && !(cell as HTMLButtonElement).disabled) cell.focus();
    else cellOf('keyboard')?.focus();
  }

  // ↑/↓ (keyboard or pad) walk the [data-row]s, wrapping at both ends.
  function walkRow(delta: 1 | -1) {
    const rows = [
      ...(dialog?.querySelectorAll<HTMLElement>('[data-row]') ?? []),
    ];
    if (!rows.length) return;
    const active = document.activeElement;
    const at = rows.findIndex((row) => row === active || row.contains(active));
    const next =
      at < 0
        ? rows[delta > 0 ? 0 : rows.length - 1]!
        : rows[(at + delta + rows.length) % rows.length]!;
    focusRow(next);
  }

  // The row a control sits in (or the control itself when it is the row).
  function rowOf(el: Element | null): HTMLElement | null {
    if (!el) return null;
    if (el.matches?.('[data-row]')) return el as HTMLElement;
    return (el.closest?.('[data-row]') as HTMLElement | null) ?? null;
  }

  // Click a row's default control: its portrait, its first enabled
  // stepper, then any enabled input or button. A row that is itself a
  // button (Reset all) is its own default.
  function clickRowDefault(row: HTMLElement) {
    if (row instanceof HTMLButtonElement) {
      if (!row.disabled) row.click();
      return;
    }
    const control =
      row.querySelector<HTMLElement>('.tilebtn:not([disabled])') ??
      row.querySelector<HTMLElement>('[data-step] button:not([disabled])') ??
      row.querySelector<HTMLElement>(
        'input:not([disabled]), button:not([disabled])',
      );
    if (control instanceof HTMLInputElement && control.type === 'number')
      control.focus();
    else control?.click();
  }

  // ←/→ shared by keyboard and pad: a checkbox toggles, a stepper row
  // steps, a nullable cheat input steps coarsely (pad only — the keyboard
  // keeps its caret in a text field), and a multi-control row moves focus
  // between its cells, updating the preferred binding column on an action
  // row. Returns whether the press was handled.
  function adjustRow(dir: 1 | -1, el: Element | null, viaPad: boolean) {
    if (!el || el === dialog) return false;
    if ((el as HTMLElement).matches?.('input[type="checkbox"]')) {
      const box = el as HTMLInputElement;
      if (!box.disabled) box.click();
      return true;
    }
    if (!viaPad && el.closest?.('input, textarea')) return false;
    const row = rowOf(el);
    if (!row) return false;
    const cell = (el as HTMLElement).dataset?.bindCell as
      BindDevice | undefined;
    if (row.querySelector('[data-bind-cell]')) {
      const cells = [
        ...row.querySelectorAll<HTMLElement>(
          '[data-bind-cell]:not([disabled])',
        ),
      ];
      if (cells.length) {
        const at = cells.indexOf(el as HTMLElement);
        const next =
          at < 0
            ? cells[dir > 0 ? 0 : cells.length - 1]!
            : cells[Math.min(cells.length - 1, Math.max(0, at + dir))];
        next.focus();
        // A clamped press (→ on a one-cell Move row) refocuses the same
        // cell: the preferred column only changes on a real move.
        if (next !== el && next.dataset.bindCell)
          bindColumn = next.dataset.bindCell as BindDevice;
        return true;
      }
    } else if (cell) {
      return true;
    }
    const stepper = row.querySelector<HTMLElement>('[data-step]');
    if (stepper) {
      (
        stepper.querySelector(
          dir < 0 ? '[data-minus]' : '[data-plus]',
        ) as HTMLButtonElement | null
      )?.click();
      return true;
    }
    const cheatField = row.dataset.cheatField as CheatRowField | undefined;
    if (cheatField && cheats.enabled) {
      oncheats(stepCheat(cheats, cheatField, dir));
      return true;
    }
    const buttons = [
      ...row.querySelectorAll<HTMLButtonElement>('button:not([disabled])'),
    ];
    if (buttons.length > 1) {
      const at = buttons.indexOf(el as HTMLButtonElement);
      const next =
        at < 0
          ? buttons[dir > 0 ? 0 : buttons.length - 1]!
          : buttons[Math.min(buttons.length - 1, Math.max(0, at + dir))];
      next.focus();
      return true;
    }
    return false;
  }

  type CheatRowField = Parameters<typeof stepCheat>[1];

  // The rendered grid's columns: the stylesheet holds 8 desktop, 4 at
  // phone width — read the computed tracks so navigation matches what is
  // drawn.
  function gridColumns() {
    const grid = dialog?.querySelector<HTMLElement>('.grid');
    return grid
      ? getComputedStyle(grid).gridTemplateColumns.split(' ').length
      : SUMMON_COLUMNS;
  }

  // Focus the cursor's cell, scrolling the scrollable grid (phone widths)
  // so the pick stays visible. Focus rides with the cursor so a focused
  // tile's native Enter activation confirms the highlighted fighter.
  function focusCell(index: number) {
    const cell =
      dialog?.querySelectorAll<HTMLElement>('[role="option"]')[index];
    cell?.focus();
    cell?.scrollIntoView({ block: 'nearest' });
  }

  // Left/right roster stepping wraps; the seat keeps a fighter always.
  const rosterStep = (who: Who, delta: 1 | -1): Who => {
    const at = ROSTER.findIndex((entry) => entry.id === who);
    return ROSTER[(at + delta + ROSTER.length) % ROSTER.length]!.id;
  };
  // A cheat row's name, and its unit when the unit is a word.
  const rowLabel = (field: CheatRowField) => t(`cheats.rows.${field}.label`);
  const suffixOf = (row: { suffix?: string }) =>
    row.suffix === 'stocks' ? t('cheats.stocks') : row.suffix;
  const opponentChoice = $derived(
    opponentChoiceOf(status.mode, practice.partner, status.versus),
  );

  const pairDisabled = $derived(
    !status.ready || status.selecting || status.story,
  );
  const optionsDisabled = $derived(
    !status.ready || status.versus || status.mode !== 'practice',
  );
  const changed = $derived(changedCheats(cheats));

  // Summon confirm: the same action the grid's Enter/G and a tile's click
  // take. The scene holds the fight (setModal) for the whole dialog visit;
  // this only reports what the summon did. A request outlives its cancel —
  // the dialog's close drops it live but its await still settles with the
  // pack — so a reopen can start a newer confirm while an older one hangs:
  // each generation alone writes its own outcome, and a superseded one's
  // late settle can neither clobber the newer note nor re-enable the grid.
  async function confirmSummon() {
    if (summoning) return;
    const seq = ++summonSeq;
    const entry = summonables[cursor]!;
    summoning = true;
    // Confirming disables the tiles, which would drop a focused tile's
    // focus to the body — where the dialog's keydown never runs and the
    // arena reads Esc and P again. Take the dialog itself first, so the
    // keys stay ours through a slow pack load.
    dialog?.focus();
    note = {
      kind: 'load',
      text: () => t('summon.loading', { name: entry.name }),
    };
    try {
      await onsummon(entry.id, side);
      if (seq === summonSeq)
        note = {
          kind: 'ok',
          text: () => t('summon.joined', { name: entry.name }),
        };
    } catch (error) {
      // The engine's own message stays as it is.
      const message = error instanceof Error ? error.message : String(error);
      if (seq === summonSeq) note = { kind: 'error', text: () => message };
    } finally {
      summonSettles++;
      if (seq === summonSeq) {
        summoning = false;
        // The re-enable and a pointer click elsewhere can still have
        // moved focus off the dialog; keep the keys ours.
        dialog?.focus();
      }
    }
  }

  // ---- Controls capture (HPA-1220) ----
  // One modal-local listening state. Entry and exit both seal through App
  // (scene.sealMenuCapture samples held levels and discards pending pad
  // edges); the close path never seals, because setModal already sealed
  // that boundary and the seal throws outside the modal.
  const playerLabel = (player: 0 | 1) => `${player + 1}P`;
  const actionName = (action: BindableControl) => t(`actions.${action}`);

  function endCapture(seal: boolean, restoreFocus: boolean) {
    const cap = capture;
    if (!cap) return;
    capture = null;
    capturePadId = null;
    if (seal) onseal();
    if (restoreFocus)
      void tick().then(() => focusBindCell(cap.player, cap.action, cap.device));
  }

  function cancelCapture() {
    endCapture(true, true);
  }

  // A controller capture listens on the assigned player's slot: if that
  // pad disconnects, is replaced, or stops being assigned the capture can
  // never be answered, so it ends here — sealed like any exit, announced in
  // the live note, with focus restored to an enabled cell (the keyboard cell
  // of the same action, via focusBindCell's fallback).
  $effect(() => {
    const cap = capture;
    if (!cap || cap.device !== 'pad') return;
    const slot = controls[cap.player].slot;
    if (
      slot !== null &&
      status.padIds[slot] !== null &&
      status.padIds[slot] === capturePadId
    )
      return;
    const { player, action } = cap;
    controlsNote = () =>
      t(slot === null ? 'controls.notes.noPad' : 'controls.notes.padGone', {
        slot: (slot ?? 0) + 1,
        player: playerLabel(player),
        action: actionName(action),
      });
    endCapture(true, true);
  });

  // A focused controller cell that becomes disabled (its pad disconnects)
  // strands focus on the body in Chromium; restore it to the same action's
  // keyboard cell. Runs only when focus was lost — a user on another control
  // keeps it.
  $effect(() => {
    if (tab !== 'controls') return;
    const focus = focusedBind;
    if (!focus || focus.device !== 'pad' || capture) return;
    if (focus.player !== controlsPlayer) return;
    const slot = controls[focus.player].slot;
    if (slot !== null && status.padIds[slot] !== null) return;
    // The just-disabled cell can still be activeElement here: Chromium blurs it a task later.
    const active = document.activeElement;
    if (
      active &&
      active !== document.body &&
      dialog?.contains(active) &&
      !(active as HTMLButtonElement).disabled
    )
      return;
    void tick().then(() =>
      focusBindCell(focus.player, focus.action, 'keyboard'),
    );
  });

  // While a capture listens, the external Move list/Profile links must not
  // activate either (the same click-through suppression as the bind cells);
  // the capture keydown guard already covers their keyboard activation.
  function onLinkClick(event: MouseEvent) {
    if (capture) event.preventDefault();
  }

  function refuseCapture(message: () => string) {
    controlsNote = message;
    endCapture(true, true);
  }

  // A displacement note from assign's structured result: who lost what to
  // the action just bound, in the mockup's words.
  // `dest.action` is read only by keyboard/pad displacements; a slot
  // displacement names just its player, so the slot caller passes none.
  function displacementNote(
    displaced: Displacement[] | undefined,
    dest: { player: 0 | 1; action?: BindableControl },
  ): (() => string) | null {
    if (!displaced?.length) return null;
    const list = displaced;
    return () =>
      list
        .map((entry) => {
          const params = {
            dest: dest.action ? actionName(dest.action) : '',
            to: playerLabel(dest.player),
            player: playerLabel(entry.player),
          };
          if (entry.target.device === 'keyboard')
            return t('controls.notes.keyMoved', {
              ...params,
              value: keyLabel(entry.value as string),
              action: actionName(entry.target.action),
            });
          if (entry.target.device === 'pad')
            return t('controls.notes.buttonMoved', {
              ...params,
              value: buttonLabel(entry.value as number),
              action: actionName(entry.target.action),
            });
          return t('controls.notes.padMoved', {
            ...params,
            slot: (entry.value as number) + 1,
          });
        })
        .join(' ');
  }

  function startCapture(action: BindableControl, device: BindDevice) {
    if (capture) return;
    if (device === 'pad') {
      const slot = controls[controlsPlayer].slot;
      // A controller capture needs the player's assigned, connected pad.
      if (slot === null || status.padIds[slot] === null) return;
      capturePadId = status.padIds[slot];
    } else {
      capturePadId = null;
    }
    capture = { player: controlsPlayer, action, device };
    onseal();
    void tick().then(() => focusBindCell(controlsPlayer, action, device));
  }

  // A bind cell's click: its own listening cell cancels, any other cell
  // is suppressed while a capture waits. A click is also a column choice:
  // ←/→ already update `bindColumn`, so a pointer click on a Controller
  // (or Keyboard) cell updates it too, or the next ↑/↓ would jump back to
  // the stale column. Scoped to clicks, not every focus: programmatic
  // restores (a player switch landing on the keyboard cell because the
  // other player's pad is gone) must keep the pad preference. A keyboard
  // click sets the preference only when that row offers an enabled
  // Controller cell — Move rows and disconnected pads land on the
  // keyboard cell without surrendering it.
  function onBindCell(action: BindableControl, device: BindDevice) {
    if (device === 'pad') bindColumn = 'pad';
    else if (
      dialog?.querySelector(
        `[data-bind-cell="pad"][data-action="${action}"]:not([disabled])`,
      )
    )
      bindColumn = 'keyboard';
    if (capture) {
      if (
        capture.player === controlsPlayer &&
        capture.action === action &&
        capture.device === device
      )
        cancelCapture();
      return;
    }
    startCapture(action, device);
  }

  function assignKeyboardCapture(code: string) {
    const cap = capture!;
    if (!code) {
      refuseCapture(() => t('controls.notes.unknownKey'));
      return;
    }
    const result = assign(
      controls,
      cap.player,
      { device: 'keyboard', action: cap.action },
      code,
    );
    if (result.error) {
      refuseCapture(() =>
        t('controls.notes.cantBind', { name: keyLabel(code) }),
      );
      return;
    }
    const changed = result.config !== controls;
    if (changed) oncontrols(result.config);
    // A plain accepted bind announces itself too; an identity no-op (the
    // key already bound there) stays silent.
    const { player, action } = cap;
    controlsNote =
      displacementNote(result.displaced, cap) ??
      (changed
        ? () =>
            t('controls.notes.keyIs', {
              player: playerLabel(player),
              action: actionName(action),
              key: keyLabel(code),
            })
        : null);
    endCapture(true, true);
  }

  function clearKeyboardCapture() {
    const cap = capture!;
    const result = assign(
      controls,
      cap.player,
      { device: 'keyboard', action: cap.action },
      null,
    );
    const changed = result.config !== controls;
    if (changed) oncontrols(result.config);
    const { player, action } = cap;
    controlsNote = changed
      ? () =>
          t('controls.notes.keyCleared', {
            player: playerLabel(player),
            action: actionName(action),
          })
      : null;
    endCapture(true, true);
  }

  function assignPadCapture(button: number) {
    const cap = capture!;
    const result = assign(
      controls,
      cap.player,
      { device: 'pad', action: cap.action as AttackControl },
      button,
    );
    if (result.error) {
      refuseCapture(() =>
        t('controls.notes.cantBind', { name: buttonLabel(button) }),
      );
      return;
    }
    const changed = result.config !== controls;
    if (changed) oncontrols(result.config);
    const { player, action } = cap;
    controlsNote =
      displacementNote(result.displaced, cap) ??
      (changed
        ? () =>
            t('controls.notes.buttonIs', {
              player: playerLabel(player),
              action: actionName(action),
              button: buttonLabel(button),
            })
        : null);
    endCapture(true, true);
  }

  const PAD_BUTTON_NAMES: Record<number, string> = {
    8: 'View',
    9: 'Start',
    12: 'D-pad Up',
    13: 'D-pad Down',
    14: 'D-pad Left',
    15: 'D-pad Right',
  };

  function refusePadEdge(edge: RawPadEdge) {
    const label =
      edge.kind === 'direction'
        ? `${edge.direction[0]!.toUpperCase()}${edge.direction.slice(1)}`
        : (PAD_BUTTON_NAMES[edge.button] ??
          (edge.button <= 7
            ? buttonLabel(edge.button)
            : `Button ${edge.button}`));
    refuseCapture(() => t('controls.notes.cantBindAttack', { name: label }));
  }

  function setTab(next: MenuTab) {
    if (capture) endCapture(true, false);
    if (next !== 'controls') focusedBind = null;
    tab = next;
  }

  function switchPlayer(next: 0 | 1) {
    if (capture) endCapture(true, false);
    if (next === controlsPlayer) return;
    const active = document.activeElement as HTMLElement | null;
    const bindAction = active?.dataset?.action as BindableControl | undefined;
    const bindDevice = active?.dataset?.bindCell as BindDevice | undefined;
    const wasPlayerButton = active?.hasAttribute?.('data-player') ?? false;
    controlsPlayer = next;
    controlsNote = null;
    if (bindAction && bindDevice)
      void tick().then(() => focusBindCell(next, bindAction, bindDevice));
    else if (wasPlayerButton)
      void tick().then(() =>
        dialog?.querySelector<HTMLElement>(`[data-player="${next}"]`)?.focus(),
      );
  }

  function stepSlot(delta: 1 | -1) {
    if (capture) return;
    const slots = [0, 1, null] as const;
    const at = slots.indexOf(controls[controlsPlayer].slot);
    const next = slots[(at + delta + slots.length) % slots.length]!;
    const result = assign(controls, controlsPlayer, { device: 'slot' }, next);
    if (result.config === controls) return;
    oncontrols(result.config);
    const player = playerLabel(controlsPlayer);
    controlsNote =
      displacementNote(result.displaced, { player: controlsPlayer }) ??
      (() =>
        t('controls.notes.slotIs', {
          player,
          slot:
            next === null
              ? t('controls.none')
              : t('controls.pad', { slot: next + 1 }),
        }));
  }

  function resetPlayerControls() {
    if (capture) return;
    const result = resetControls(controls, controlsPlayer);
    if (result.config === controls) return;
    oncontrols(result.config);
    const player = playerLabel(controlsPlayer);
    const lost = result.displaced;
    controlsNote = () =>
      lost.length > 0
        ? t('controls.notes.resetLost', {
            player,
            lost: lost
              .map((entry) => {
                const who = playerLabel(entry.player);
                return entry.target.device === 'keyboard'
                  ? t('controls.notes.lostKey', {
                      player: who,
                      action: actionName(entry.target.action),
                    })
                  : entry.target.device === 'pad'
                    ? t('controls.notes.lostButton', {
                        player: who,
                        action: actionName(entry.target.action),
                      })
                    : t('controls.notes.lostPad', { player: who });
              })
              .join(' '),
          })
        : t('controls.notes.resetDone', { player });
  }

  function stepOpponent(delta: 1 | -1) {
    const next = opponentStep(opponentChoice, delta, status.ready);
    if (next) onopponentchoice(next);
  }

  // ---- Summon side focus (HPA-1220) ----
  function focusSideButton() {
    const sides = dialog?.querySelector('.sides');
    sides
      ?.querySelector<HTMLElement>(side === -1 ? '.enemy' : '.partner')
      ?.focus();
  }

  // One summon direction, keyboard arrows/WASD and pad alike: up from the
  // top grid row focuses the current side without moving the cursor;
  // left/right on a side selects and focuses the other side; down from a
  // side returns to the remembered tile without moving a row.
  function summonDir(direction: 'up' | 'down' | 'left' | 'right') {
    if (summoning) return;
    const onSide = !!document.activeElement?.closest?.('.sides');
    // Up on a side button has nowhere to go: stay put (Down still returns
    // to the remembered tile) instead of falling through to the grid
    // cursor clamp, which would yank focus into the grid.
    if (direction === 'up' && onSide) return;
    if (direction === 'up' && !onSide && cursor < gridColumns()) {
      focusSideButton();
      return;
    }
    if (direction === 'down' && onSide) {
      focusCell(cursor);
      return;
    }
    if ((direction === 'left' || direction === 'right') && onSide) {
      side = toggleSide(side);
      focusSideButton();
      return;
    }
    const key =
      direction === 'up'
        ? 'ArrowUp'
        : direction === 'down'
          ? 'ArrowDown'
          : direction === 'left'
            ? 'ArrowLeft'
            : 'ArrowRight';
    cursor = summonStep(cursor, summonables.length, key, gridColumns());
    focusCell(cursor);
  }

  // Pad A (and a row's Enter): click the enabled focused control, or the
  // containing row's default; the bare dialog focuses the first row, or
  // confirms the summon in the Summon view.
  function activateFocused() {
    const el = document.activeElement as HTMLElement | null;
    if (el && el !== dialog) {
      if (el instanceof HTMLButtonElement) {
        if (!el.disabled) el.click();
        return;
      }
      if (el instanceof HTMLInputElement && el.type === 'checkbox') {
        if (!el.disabled) el.click();
        return;
      }
      // A pad A on a text or number field activates nothing: the field
      // already holds focus, and its row default is for rows, not fields.
      if (el instanceof HTMLInputElement) return;
      const row = rowOf(el);
      if (row) {
        clickRowDefault(row);
        return;
      }
      if (el instanceof HTMLAnchorElement) return;
    }
    if (view === 'summon') {
      void confirmSummon();
      return;
    }
    const first = dialog?.querySelector<HTMLElement>('[data-row]');
    if (first) focusRow(first);
  }

  function padDir(direction: 'up' | 'down' | 'left' | 'right') {
    if (view === 'summon') {
      summonDir(direction);
      return;
    }
    if (direction === 'up' || direction === 'down') {
      walkRow(direction === 'down' ? 1 : -1);
      return;
    }
    const el = document.activeElement;
    if (adjustRow(direction === 'left' ? -1 : 1, el, true) || el !== dialog)
      return;
    const first = dialog?.querySelector<HTMLElement>('[data-row]');
    if (first) focusRow(first);
  }

  // The scene's raw pad batches, forwarded synchronously by App while the
  // dialog is open: resolve one action and execute it here, where the
  // focus and capture state live.
  export function handlePad(edges: readonly RawPadEdge[]) {
    if (!open) return;
    const action = resolvePadMenu(edges, {
      capture: capture
        ? {
            device: capture.device,
            slot:
              capture.device === 'pad' && capture.player === controlsPlayer
                ? controls[capture.player].slot
                : null,
          }
        : null,
    });
    if (!action) return;
    // Pad-driven focus moves draw their ring: mark it here, where every
    // pad action funnels through, until the next pointer press clears it.
    if (action.type !== 'close') padFocus = true;
    switch (action.type) {
      case 'close':
        capture = null;
        capturePadId = null;
        onclose();
        dialog?.close();
        break;
      case 'tab':
        if (view !== 'summon') setTab(tabStep(tab, action.delta));
        break;
      case 'dir':
        padDir(action.direction);
        break;
      case 'activate':
        activateFocused();
        break;
      case 'captureAssign':
        // A queued edge sampled before a disconnect must not bind: the
        // tracker already drops disconnected slots' queues, and this guard
        // covers a status snapshot that has not flushed yet. The disconnect
        // effect then cancels with its note.
        if (capture?.device === 'pad') {
          const slot = controls[capture.player].slot;
          if (slot === null || status.padIds[slot] === null) break;
        }
        assignPadCapture(action.button);
        break;
      case 'captureCancel':
        cancelCapture();
        break;
      case 'captureRefuse':
        refusePadEdge(action.edge);
        break;
    }
  }

  onDestroy(() => {
    capture = null;
    capturePadId = null;
  });

  // One keydown model for the whole dialog. Typing stays inside inputs;
  // everything else is ours, and stops before the arena or App's window
  // handlers can read a key (the modal focus trap already holds Phaser).
  // While a binding capture listens, every key is the capture's: fresh
  // keys assign, Esc cancels, Backspace/Delete clear, bare modifiers and
  // system keys refuse with a note, and modified chords and repeats are
  // ignored — navigation never runs.
  const BARE_MODIFIERS = new Set([
    'ControlLeft',
    'ControlRight',
    'AltLeft',
    'AltRight',
    'MetaLeft',
    'MetaRight',
  ]);

  function onkeydown(event: KeyboardEvent) {
    event.stopPropagation();
    const target = event.target as HTMLElement;
    const key = event.key;
    if (capture) {
      event.preventDefault();
      if (event.repeat) return;
      if (capture.device === 'pad') {
        if (event.code === 'Escape') {
          ignoreNextCancel = true;
          cancelCapture();
        }
        return;
      }
      const code = event.code;
      if (code === 'Space') suppressKeyupCode = code;
      // A bare modifier refuses before any shortcut guard can read it as
      // a chord; other modified chords are simply ignored.
      if (BARE_MODIFIERS.has(code)) {
        refuseCapture(() =>
          t('controls.notes.systemKey', { key: keyLabel(code) }),
        );
        return;
      }
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      if (code === 'Escape') {
        ignoreNextCancel = true;
        cancelCapture();
      } else if (code === 'Backspace' || code === 'Delete') {
        clearKeyboardCapture();
      } else if (RESERVED_KEYS.has(code)) {
        refuseCapture(() =>
          t('controls.notes.systemKey', { key: keyLabel(code) }),
        );
      } else {
        assignKeyboardCapture(code);
      }
      return;
    }
    // The capture-ending Escape holds the close guard until its release:
    // held repeats are consumed here so one press cannot close, while other
    // keys still work and a fresh Escape after release closes.
    if (ignoreNextCancel) {
      if (event.code === 'Escape') {
        event.preventDefault();
        return;
      }
    }
    if (!(event.repeat && event.code === suppressKeyupCode))
      suppressKeyupCode = null;
    // Left/right on a focused switch or stepper button adjusts it, on an
    // action row it moves between binding cells; inside a text or number
    // field they stay the caret's own. The summon view's arrows walk the
    // grid (below), so they are not claimed here.
    if (
      (key === 'ArrowLeft' || key === 'ArrowRight') &&
      view !== 'summon' &&
      adjustRow(key === 'ArrowLeft' ? -1 : 1, target, false)
    ) {
      event.preventDefault();
      return;
    }
    // ↑/↓ walk the rows — from a control, a disabled row or a bare field.
    // They run before the input early-return, so navigation never strands
    // once an edit field is focused; the summon view's arrows walk the
    // grid instead.
    if ((key === 'ArrowDown' || key === 'ArrowUp') && view !== 'summon') {
      event.preventDefault();
      walkRow(key === 'ArrowDown' ? 1 : -1);
      return;
    }
    // Typing stays inside inputs; a checkbox takes no characters, so Q/E
    // still reach the tab switch.
    if (target.closest?.('input:not([type="checkbox"]), textarea')) return;
    if (view === 'summon') {
      // Tab flips the side; WASD and the arrows walk the grid and the side
      // buttons; G/Enter join the picked fighter; Esc closes natively. A Tab
      // while a side button has focus moves focus to the newly selected
      // side; a focused tile keeps it.
      if (key === 'Tab') {
        event.preventDefault();
        side = toggleSide(side);
        if (target.closest?.('.sides')) focusSideButton();
      } else if (key === 'g' || key === 'G') {
        event.preventDefault();
        void confirmSummon();
      } else if (key === 'Enter') {
        // A focused tile or side button clicks natively — and focus rides
        // the cursor below, so that activation is the confirm. Only the
        // bare dialog confirm runs here.
        if (target === dialog) {
          event.preventDefault();
          void confirmSummon();
        }
      } else if (/^[wasd]$/i.test(key) || key.startsWith('Arrow')) {
        // Every recognised nav key rides focus to the cursor — a step the
        // grid edge clamps too, so Enter confirms the highlight instead
        // of whichever button focus sat on (HPA-972 review round 2) —
        // except the side rules: up from the top row and left/right on a
        // side move focus between grid and side (HPA-1220).
        event.preventDefault();
        const dir =
          key === 'w' || key === 'W' || key === 'ArrowUp'
            ? 'up'
            : key === 's' || key === 'S' || key === 'ArrowDown'
              ? 'down'
              : key === 'a' || key === 'A' || key === 'ArrowLeft'
                ? 'left'
                : 'right';
        summonDir(dir);
      }
      return;
    }
    // Enter on a focused row clicks its default control, as pad A does;
    // a focused button keeps its native activation.
    if (key === 'Enter' && target.matches?.('[data-row]')) {
      event.preventDefault();
      clickRowDefault(target);
      return;
    }
    // Tab toggles the Controls player; on the other tabs it keeps the
    // dialog's native focus order.
    if (key === 'Tab' && tab === 'controls') {
      event.preventDefault();
      switchPlayer(controlsPlayer === 0 ? 1 : 0);
      return;
    }
    // Q/E cycle the three tabs with wraparound.
    if (key === 'q' || key === 'Q') {
      event.preventDefault();
      setTab(tabStep(tab, -1));
    } else if (key === 'e' || key === 'E') {
      event.preventDefault();
      setTab(tabStep(tab, 1));
    }
  }
</script>

<!-- A blur can lose the capture-ending Escape's keyup before it reaches
     the dialog: drop the close guard with the window, or the next fresh
     Escape would be swallowed as that press's repeat. -->
<svelte:window onblur={() => (ignoreNextCancel = false)} />

<dialog
  class="menu"
  class:pad-focus={padFocus}
  bind:this={dialog}
  aria-label={t('menu.dialog')}
  tabindex="-1"
  onpointerdown={() => (padFocus = false)}
  onfocusin={(event) => {
    const cell = (event.target as HTMLElement).closest?.(
      '[data-bind-cell][data-action]',
    ) as HTMLElement | null;
    if (cell?.dataset.bindCell && cell.dataset.action)
      focusedBind = {
        player: controlsPlayer,
        action: cell.dataset.action as BindableControl,
        device: cell.dataset.bindCell as BindDevice,
      };
  }}
  {onkeydown}
  onkeyup={(event) => {
    if (suppressKeyupCode === event.code) {
      suppressKeyupCode = null;
      event.preventDefault();
      event.stopPropagation();
    }
    // A capture-ending Escape holds the close guard until its release, so a
    // held Escape cannot close through repeats; a fresh press closes.
    if (event.code === 'Escape') ignoreNextCancel = false;
  }}
  onclose={() => {
    // A close event fires only once the open attribute is gone — so one
    // arriving while the dialog is open again is the previous close,
    // delivered late (Chrome queues it as a task, and an immediate
    // Ctrl+Backquote reopen can outrun it). Dropping it keeps the stale
    // close from closing the reopened dialog. The capture clear lives
    // inside that same guard: a stale close arriving after a reopen must
    // not cancel a capture the new visit started (its exit seal included).
    if (!dialog?.open) {
      capture = null;
      capturePadId = null;
      onclose();
    }
  }}
  oncancel={(event) => {
    // While a capture listens, Esc cancels the capture, never the dialog:
    // preventDefault keeps it open and the initiating cell refocuses. A
    // cancel spent by the capture's own Esc keydown is consumed here so
    // that one press cannot also close through this second event. The guard
    // holds until the Escape release (onkeyup), so held repeats cannot close.
    if (capture) {
      event.preventDefault();
      cancelCapture();
      return;
    }
    if (ignoreNextCancel) {
      event.preventDefault();
      return;
    }
    // Esc's cancel event is the close's own start: reporting the close
    // here — not at the close event Chrome queues as a task — cancels
    // the scene's summon before a pack finishing inside the gap could
    // seat a fighter into the match the dialog already left.
    onclose();
  }}
>
  <div
    class="page"
    style="--face-sheet: url({ASSET_BASE}select/13.png); --form-sheet: url({ASSET_BASE}select/8000.png)"
  >
    <header class="top">
      <button
        class="back"
        onclick={() => {
          // As oncancel: the close begins at the click, not at the
          // queued close event, so the scene's request dies first. Any
          // listening capture dies with the visit, unsealed — setModal's
          // own boundary covers the close.
          capture = null;
          capturePadId = null;
          onclose();
          dialog?.close();
        }}
      >
        {t('menu.back')}
      </button>
      <span class="title">{t('menu.title')}</span>
    </header>
    {#if view === 'summon'}
      <section class="summon" aria-label={t('summon.section')}>
        <h2 class="chrome"><span>{t('summon.heading')}</span></h2>
        <div class="sides" role="group" aria-label={t('summon.side')}>
          <button
            class="side enemy"
            class:on={side === -1}
            aria-pressed={side === -1}
            disabled={summoning}
            onclick={() => (side = -1)}
          >
            {t('summon.enemy')}
          </button>
          <button
            class="side partner"
            class:on={side === 1}
            aria-pressed={side === 1}
            disabled={summoning}
            onclick={() => (side = 1)}
          >
            {t('summon.partner')}
          </button>
        </div>
        <div class="grid" role="listbox" aria-label={t('summon.fighters')}>
          {#each summonables as entry, i (entry.id)}
            <button
              class="cell"
              class:picked={i === cursor}
              role="option"
              aria-selected={i === cursor}
              aria-label={entry.name}
              disabled={summoning}
              onclick={() => {
                cursor = i;
                void confirmSummon();
              }}
            >
              <i class="tile" style={tileStyle(entry.id)}></i>
              {#if entry.plate}
                <img
                  class="plate"
                  src={ASSET_BASE + entry.plate}
                  alt=""
                  width="85"
                  height="26"
                />
              {:else}
                <span class="plate-text">{entry.name}</span>
              {/if}
            </button>
          {/each}
        </div>
        <p
          class="note"
          class:ok={note?.kind === 'ok'}
          class:error={note?.kind === 'error'}
          data-summon-settles={summonSettles}
          aria-live="polite"
        >
          {note
            ? note.text()
            : side === -1
              ? t('summon.pickEnemy')
              : t('summon.pickPartner')}
        </p>
      </section>
    {:else}
      <div class="body">
        <nav class="rail" aria-label={t('menu.sections')}>
          <button
            class="railbtn"
            class:on={tab === 'match'}
            aria-current={tab === 'match' ? 'page' : undefined}
            onclick={() => setTab('match')}
          >
            {t('menu.tabs.match')}
          </button>
          <button
            class="railbtn"
            class:on={tab === 'cheats'}
            aria-current={tab === 'cheats' ? 'page' : undefined}
            onclick={() => setTab('cheats')}
          >
            {t('menu.tabs.cheats')}
            {#if changed}
              <span class="count">{changed}</span>
            {/if}
          </button>
          <button
            class="railbtn"
            class:on={tab === 'controls'}
            aria-current={tab === 'controls' ? 'page' : undefined}
            onclick={() => setTab('controls')}
          >
            {t('menu.tabs.controls')}
          </button>
          <a
            class="railbtn"
            href={`instructions.html#${fighter}`}
            target="_blank"
            rel="noopener"
            onclick={onLinkClick}
            onauxclick={onLinkClick}
          >
            {t('menu.tabs.moves')}
          </a>
          {#if profileRow}
            <div class="profile">
              <span class="who" class:dim={mePending}>
                {#if identity.user?.avatarUrl}
                  <img
                    class="avatar"
                    src={identity.user.avatarUrl}
                    alt=""
                    referrerpolicy="no-referrer"
                  />
                {/if}
                <span class="truncate">
                  {!identity.loaded
                    ? t('menu.identity.checking')
                    : identity.user
                      ? identity.user.name
                      : identity.failed
                        ? t('menu.identity.failed')
                        : t('menu.identity.signedOut')}
                </span>
              </span>
              {#if identity.user}
                <span class="achievements">
                  {t('menu.identity.achievements', {
                    count: identity.user.unlocks.length,
                    total: ACHIEVEMENT_IDS.length,
                  })}
                </span>
              {/if}
              <a
                class="railbtn"
                href="profile.html"
                target="_blank"
                rel="noopener"
                onclick={onLinkClick}
                onauxclick={onLinkClick}
              >
                {t('menu.tabs.profile')}
              </a>
            </div>
          {/if}
        </nav>
        <div class="content">
          {#if tab === 'match'}
            <section aria-label={t('menu.tabs.match')}>
              <h2 class="chrome"><span>{t('match.heading')}</span></h2>
              <div class="panel stack">
                <div class="field" data-row>
                  <span class="label">{t('match.opponent')}</span>
                  <span class="step oppstep" data-step>
                    <button
                      data-minus
                      aria-label={t('match.previousOpponent')}
                      aria-describedby="opp-value"
                      disabled={!status.ready || opponentChoice === 'story'}
                      onclick={() => stepOpponent(-1)}
                    >
                      ◀
                    </button>
                    <span class="oppvalue" id="opp-value" aria-live="polite">
                      {opponentChoice === 'story'
                        ? t('match.story')
                        : opponentChoice === 'versus'
                          ? t('match.versus')
                          : opponentChoice === 'vsCpu'
                            ? t('match.vsCpu')
                            : t(`partners.${opponentChoice}`)}
                    </span>
                    <button
                      data-plus
                      aria-label={t('match.nextOpponent')}
                      aria-describedby="opp-value"
                      disabled={!status.ready || opponentChoice === 'story'}
                      onclick={() => stepOpponent(1)}
                    >
                      ▶
                    </button>
                  </span>
                </div>
                <div class="pair">
                  <div class="card" class:disabled={pairDisabled} data-row>
                    <span class="seat">1P</span>
                    <button
                      class="tilebtn"
                      aria-label={t('match.openSelect', {
                        seat: '1P',
                        name: fighterName(fighter),
                      })}
                      disabled={pairDisabled}
                      onclick={() => {
                        dialog?.close();
                        onselect();
                      }}
                    >
                      <i class="tile" style={tileStyle(fighter)}></i>
                    </button>
                    <strong class="pickname">{fighterName(fighter)}</strong>
                    <span class="step" data-step>
                      <button
                        data-minus
                        aria-label={t('match.previousFighter', { seat: '1P' })}
                        disabled={pairDisabled}
                        onclick={() => onfighter(rosterStep(fighter, -1))}
                      >
                        ◀
                      </button>
                      <button
                        data-plus
                        aria-label={t('match.nextFighter', { seat: '1P' })}
                        disabled={pairDisabled}
                        onclick={() => onfighter(rosterStep(fighter, 1))}
                      >
                        ▶
                      </button>
                    </span>
                  </div>
                  <div class="card" class:disabled={pairDisabled} data-row>
                    <span class="seat">2P</span>
                    <button
                      class="tilebtn"
                      aria-label={t('match.openSelect', {
                        seat: '2P',
                        name: fighterName(opponent),
                      })}
                      disabled={pairDisabled}
                      onclick={() => {
                        dialog?.close();
                        onselect();
                      }}
                    >
                      <i class="tile" style={tileStyle(opponent)}></i>
                    </button>
                    <strong class="pickname">{fighterName(opponent)}</strong>
                    <span class="step" data-step>
                      <button
                        data-minus
                        aria-label={t('match.previousFighter', { seat: '2P' })}
                        disabled={pairDisabled}
                        onclick={() => onopponent(rosterStep(opponent, -1))}
                      >
                        ◀
                      </button>
                      <button
                        data-plus
                        aria-label={t('match.nextFighter', { seat: '2P' })}
                        disabled={pairDisabled}
                        onclick={() => onopponent(rosterStep(opponent, 1))}
                      >
                        ▶
                      </button>
                    </span>
                  </div>
                </div>
                <div class="card stage" data-row>
                  <span class="seat">{t('match.stage')}</span>
                  <img
                    class="thumb"
                    src={ASSET_BASE + STAGE_CATALOG[stage].thumbnail}
                    alt=""
                    width="128"
                    height="96"
                  />
                  <strong class="pickname">{STAGE_CATALOG[stage].name}</strong>
                  <span class="step" data-step>
                    <button
                      data-minus
                      aria-label={t('match.previousStage')}
                      disabled={!status.ready || status.story}
                      onclick={() => onstage(stageStep(stage, -1))}
                    >
                      ◀
                    </button>
                    <button
                      data-plus
                      aria-label={t('match.nextStage')}
                      disabled={!status.ready || status.story}
                      onclick={() => onstage(stageStep(stage, 1))}
                    >
                      ▶
                    </button>
                  </span>
                </div>
                <label class="check" data-row>
                  <input
                    type="checkbox"
                    checked={status.music}
                    disabled={!status.ready}
                    onchange={(event) => onmusic(event.currentTarget.checked)}
                  />
                  {t('match.music')}
                </label>
                <!-- HPA-901: a stepper like Opponent, so ← → and the pad's
                     D-pad switch it through the Menu's own row machinery. The
                     values are each language in its own script. -->
                <div class="field langrow" data-row>
                  <span class="label">
                    <svg
                      class="globe"
                      viewBox="0 0 16 16"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.6"
                      aria-hidden="true"
                    >
                      <circle cx="8" cy="8" r="6.6" />
                      <ellipse cx="8" cy="8" rx="2.9" ry="6.6" />
                      <path d="M1.6 8h12.8M2.6 4.6h10.8M2.6 11.4h10.8" />
                    </svg>
                    {t('match.language')}
                  </span>
                  <span class="step oppstep" data-step>
                    <button
                      data-minus
                      aria-label={t('match.previousLanguage')}
                      aria-describedby="language-value"
                      onclick={() =>
                        chooseLanguage(languageStep(language(), -1))}
                    >
                      ◀
                    </button>
                    <span
                      class="langvalue"
                      id="language-value"
                      aria-live="polite"
                    >
                      {LANGUAGES.find(({ id }) => id === language())?.name}
                    </span>
                    <button
                      data-plus
                      aria-label={t('match.nextLanguage')}
                      aria-describedby="language-value"
                      onclick={() =>
                        chooseLanguage(languageStep(language(), 1))}
                    >
                      ▶
                    </button>
                  </span>
                </div>
                <label class="check" data-row>
                  <input
                    type="checkbox"
                    checked={practice.enemyBars}
                    disabled={!status.ready}
                    onchange={(event) =>
                      onpractice({ enemyBars: event.currentTarget.checked })}
                  />
                  {t('match.enemyBars')}
                </label>
                <div class="practice-only">
                  <label class="check" data-row>
                    <input
                      type="checkbox"
                      checked={practice.maxStock}
                      disabled={optionsDisabled}
                      onchange={(event) =>
                        onpractice({ maxStock: event.currentTarget.checked })}
                    />
                    {t('match.maxStock')}
                  </label>
                  <label class="check" data-row>
                    <input
                      type="checkbox"
                      checked={practice.lowHealth}
                      disabled={optionsDisabled}
                      onchange={(event) =>
                        onpractice({
                          lowHealth: event.currentTarget.checked,
                        })}
                    />
                    {t('match.lowHealth')}
                  </label>
                  <div class="card wind" data-row>
                    <span class="seat">{t('match.wind')}</span>
                    <span class="val">
                      <span
                        class="arrow"
                        aria-hidden="true"
                        class:gale={practice.wind === 'galeRight' ||
                          practice.wind === 'galeLeft'}
                        class:off={practice.wind === 'off'}
                      >
                        {WIND_GLYPHS[practice.wind]}
                      </span>
                      <span data-wind-value id="wind-value" aria-live="polite">
                        {t(`match.windValues.${practice.wind}`)}
                      </span>
                    </span>
                    <span class="windnote">
                      {t(
                        `match.windNotes.${practice.wind}`,
                        windNoteArgs(practice.wind),
                      )}
                    </span>
                    <span class="step" data-step>
                      <button
                        data-minus
                        aria-label={t('match.previousWind')}
                        aria-describedby="wind-value"
                        disabled={optionsDisabled}
                        onclick={() =>
                          onpractice({ wind: windStep(practice.wind, -1) })}
                      >
                        ◀
                      </button>
                      <button
                        data-plus
                        aria-label={t('match.nextWind')}
                        aria-describedby="wind-value"
                        disabled={optionsDisabled}
                        onclick={() =>
                          onpractice({ wind: windStep(practice.wind, 1) })}
                      >
                        ▶
                      </button>
                    </span>
                  </div>
                  <p class="windhelp">{t('match.windHelp')}</p>
                </div>
                <button
                  class="ghost"
                  data-row
                  disabled={!status.ready || status.selecting}
                  onclick={() => {
                    dialog?.close();
                    onselect();
                  }}
                >
                  {t('match.select')}
                </button>
              </div>
            </section>
          {:else if tab === 'cheats'}
            <section aria-label={t('menu.tabs.cheats')}>
              <h2 class="chrome">
                <span>{t('cheats.heading')}</span>
                {#if changed}<small>
                    {t('cheats.changed', { count: changed })}
                  </small>{/if}
              </h2>
              <div class="panel stack">
                <div class="master" class:on={cheats.enabled}>
                  <label class="check" data-row>
                    <input
                      type="checkbox"
                      checked={cheats.enabled}
                      onchange={(event) =>
                        oncheats({ enabled: event.currentTarget.checked })}
                    />
                    {t('cheats.master')}
                  </label>
                  <button
                    class="ghost"
                    data-row
                    onclick={() => oncheats(resetCheats())}
                  >
                    {t('cheats.reset')}
                  </button>
                </div>
                {#each CHEAT_GROUPS as group (group.id)}
                  <h3>{t(`cheats.groups.${group.id}`)}</h3>
                  {#each group.rows as row (row.field)}
                    <div
                      class="cheat"
                      class:disabled={!cheats.enabled}
                      data-row
                      data-cheat-field={row.field}
                    >
                      <span
                        class="label"
                        class:gold={isChangedCheat(cheats, row.field)}
                      >
                        {rowLabel(row.field)}
                      </span>
                      {#if row.kind === 'stepper'}
                        <span class="value" data-step>
                          <button
                            data-minus
                            aria-label={t('cheats.decrease', {
                              label: rowLabel(row.field),
                            })}
                            disabled={!cheats.enabled}
                            onclick={() =>
                              oncheats(stepCheat(cheats, row.field, -1))}
                          >
                            ◀
                          </button>
                          <input
                            type="number"
                            aria-label={rowLabel(row.field)}
                            min={row.min}
                            max={row.max}
                            step={row.inputStep ?? row.step}
                            value={cheats[row.field]}
                            disabled={!cheats.enabled}
                            onchange={(event) => {
                              const input =
                                event.currentTarget as HTMLInputElement;
                              if (Number.isFinite(input.valueAsNumber))
                                oncheats({ [row.field]: input.valueAsNumber });
                              input.value = String(cheats[row.field]);
                            }}
                          />
                          {#if row.digits}
                            <img
                              class="digit"
                              src={ASSET_BASE +
                                EN_DIGITS[cheats.playerMaxEn / 100 - 1]}
                              alt={`${cheats.playerMaxEn} EN`}
                              height="16"
                            />
                          {/if}
                          <span class="suffix">{suffixOf(row)}</span>
                          <button
                            data-plus
                            aria-label={t('cheats.increase', {
                              label: rowLabel(row.field),
                            })}
                            disabled={!cheats.enabled}
                            onclick={() =>
                              oncheats(stepCheat(cheats, row.field, 1))}
                          >
                            ▶
                          </button>
                        </span>
                      {:else if row.kind === 'input'}
                        <span class="value">
                          <input
                            type="number"
                            aria-label={rowLabel(row.field)}
                            min={row.min}
                            max={row.max}
                            step="1"
                            placeholder={t('cheats.blank')}
                            value={cheats[row.field] ?? ''}
                            disabled={!cheats.enabled}
                            onchange={(event) => {
                              const input =
                                event.currentTarget as HTMLInputElement;
                              oncheats({
                                [row.field]: Number.isFinite(
                                  input.valueAsNumber,
                                )
                                  ? input.valueAsNumber
                                  : null,
                              });
                              input.value = String(cheats[row.field] ?? '');
                            }}
                          />
                          <span class="suffix">{suffixOf(row)}</span>
                        </span>
                      {:else}
                        <span class="value">
                          <input
                            type="checkbox"
                            aria-label={rowLabel(row.field)}
                            checked={cheats[row.field] as boolean}
                            disabled={!cheats.enabled}
                            onchange={(event) =>
                              oncheats({
                                [row.field]: event.currentTarget.checked,
                              })}
                          />
                        </span>
                      {/if}
                      <small class="help">
                        {t(`cheats.rows.${row.field}.help`)}
                      </small>
                    </div>
                  {/each}
                {/each}
                <p class="hint">{t('cheats.hint')}</p>
              </div>
            </section>
          {:else}
            <ControlsPanel
              {controls}
              player={controlsPlayer}
              padIds={status.padIds}
              {capture}
              note={controlsNote?.() ?? null}
              {padFocus}
              onplayer={switchPlayer}
              onreset={resetPlayerControls}
              onslot={stepSlot}
              oncapture={onBindCell}
            />
          {/if}
        </div>
      </div>
    {/if}
    <footer class="legend">
      {view === 'summon' ? t('menu.summonLegend') : t('menu.legend')}
    </footer>
  </div>
</dialog>

<style>
  /* Full-window translucent view of the paused arena; the panels sit on
     the guide's navy. */
  dialog.menu {
    width: 100vw;
    height: 100svh;
    max-width: none;
    max-height: none;
    border: 0;
    padding: 0;
    background: #05070ad9;
    color: var(--text);
    font: 500 15px/1.5 var(--body);
  }
  dialog.menu::backdrop {
    background: #05070ae6;
  }
  .page {
    display: flex;
    flex-direction: column;
    height: 100%;
    max-width: 1240px;
    margin: 0 auto;
    padding: 14px 20px 0;
  }
  .top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding-bottom: 10px;
  }
  .title {
    font: italic 900 26px/1 var(--display);
    color: var(--gold);
    text-shadow: 2px 2px 0 #7a2d00;
    letter-spacing: 1px;
  }
  .body {
    display: grid;
    grid-template-columns: 190px minmax(0, 1fr);
    /* The row is bounded to the body's flex height so .content's own
       overflow-y can scroll inside it; start alignment keeps the rail
       content-sized. */
    grid-template-rows: minmax(0, 1fr);
    gap: 24px;
    flex: 1;
    min-height: 0;
    align-items: start;
  }
  .rail {
    display: flex;
    flex-direction: column;
    gap: 6px;
    position: sticky;
    top: 0;
    padding-top: 4px;
  }
  .railbtn {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 9px 14px;
    font: 700 15px/1 var(--body);
    color: var(--text);
    text-decoration: none;
    text-align: left;
    background: var(--ink);
    border: 0;
    cursor: pointer;
    clip-path: polygon(0 0, 100% 0, calc(100% - 9px) 100%, 0 100%);
  }
  .railbtn:hover {
    color: var(--gold);
  }
  .railbtn.on {
    color: var(--gold);
    background: linear-gradient(90deg, #241a0c, var(--ink) 70%);
    border-left: 4px solid var(--gold);
  }
  .railbtn:focus-visible {
    outline: 3px solid #fff;
    outline-offset: 1px;
  }
  .count {
    min-width: 20px;
    padding: 2px 6px;
    font: 700 12px/1 var(--body);
    text-align: center;
    color: var(--ink);
    background: var(--gold);
  }
  .profile {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin-top: 10px;
    padding: 8px 10px;
    background: var(--navy);
    border: 1px solid var(--edge);
  }
  .who {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    font: 700 13px/1.3 var(--body);
  }
  .who.dim {
    opacity: 0.6;
  }
  .achievements {
    font: 600 12px/1.3 var(--body);
    color: var(--gold);
  }
  .avatar {
    width: 24px;
    height: 24px;
    border-radius: 50%;
    object-fit: cover;
    image-rendering: auto;
  }
  .truncate {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .content {
    min-height: 0;
    /* A grid item's automatic minimum is its content's, which at phone
       widths is wider than the viewport: let the column shrink and the
       panel inside it fit instead of overflowing. */
    min-width: 0;
    align-self: stretch;
    overflow-y: auto;
    padding-bottom: 16px;
  }
  /* After pad navigation the browser's :focus-visible misses the
     pointer-to-pad handoff (the Menu was opened with the mouse), so the
     pad path marks the dialog and every focused control draws the ring. */
  dialog.pad-focus :focus {
    outline: 3px solid #fff;
    outline-offset: 1px;
  }
  /* The clipped side/rail buttons hide an outside outline under their
     clip-path corner, so theirs sits inset, inside the clip. */
  dialog.pad-focus .side:focus,
  dialog.pad-focus .railbtn:focus {
    outline-offset: -3px;
    box-shadow: inset 0 0 0 3px #fff;
  }
  .stack {
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 16px;
    background: var(--navy);
    border-top: 5px solid var(--gold);
  }
  .field {
    display: block;
  }
  /* Rows take programmatic focus so ↑/↓ can land on one whose controls
     are all disabled or are the Opponent select's — the ring shows where
     the walk sits. */
  [data-row]:focus-visible {
    outline: 3px solid #fff;
    outline-offset: 1px;
  }
  .label {
    display: block;
    font: 700 12px/1 var(--body);
    text-transform: uppercase;
    letter-spacing: 1.5px;
    color: var(--gold);
  }
  /* The Language row (HPA-901) labels itself with a globe, so it is
     findable from any language. */
  .langrow .label {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .globe {
    width: 13px;
    height: 13px;
    flex: none;
  }
  /* The Opponent stepper: the old select's full-width row, stepped by the
     round ◀/▶ buttons instead (HPA-1220). */
  .oppstep {
    margin-top: 6px;
    width: 100%;
  }
  .oppstep .oppvalue,
  .oppstep .langvalue {
    flex: 1;
    display: flex;
    align-items: center;
    padding: 0 10px;
    height: 30px;
    font: 700 15px/1 var(--body);
    color: var(--text);
    background: var(--ink);
    border: 1px solid var(--steel);
    border-left: 4px solid var(--gold);
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .oppstep button:disabled + .oppvalue,
  .oppvalue:has(+ button:disabled) {
    opacity: 0.4;
  }
  /* 1P/2P cards and the stage card: face tiles and thumbnail from the
     game's own sheets, stepped with the round ◀/▶ buttons. */
  .pair {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
  }
  .card {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 12px;
    background: var(--ink);
    border: 1px solid var(--edge);
    border-left: 4px solid var(--gold);
  }
  .card.disabled .tile {
    filter: brightness(0.4) saturate(0.5);
  }
  .seat {
    font: italic 900 15px/1 var(--display);
    color: var(--gold);
    min-width: 34px;
  }
  /* The select sheet's own 24 x 60 face tile, magnified as a whole so no
     tile samples the sheet at a fractional texel. */
  .tile {
    display: block;
    width: 24px;
    height: 60px;
    transform: scale(1.25);
    transform-origin: center;
    background: var(--face-sheet) calc(var(--x) * -1px) calc(var(--y) * -1px) /
      206px 417px no-repeat;
    image-rendering: pixelated;
  }
  .tilebtn {
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
  }
  .tilebtn:focus-visible {
    outline: 3px solid #fff;
    outline-offset: 2px;
  }
  .tilebtn:hover .tile {
    filter: brightness(1.2);
  }
  .pickname {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font: 700 16px/1.2 var(--body);
  }
  .thumb {
    width: 64px;
    height: 48px;
    object-fit: cover;
    border: 1px solid var(--edge);
  }
  .step {
    display: flex;
    gap: 4px;
  }
  .step button {
    width: 30px;
    height: 30px;
    padding: 0;
    font: 700 14px/1 var(--body);
    color: var(--text);
    background: #241a0c;
    border: 1px solid var(--steel);
    cursor: pointer;
  }
  .step button:hover:not(:disabled) {
    color: var(--gold);
    border-color: var(--gold);
  }
  .step button:disabled {
    opacity: 0.4;
    cursor: default;
  }
  .check {
    display: flex;
    align-items: center;
    gap: 8px;
    font: 700 15px/1 var(--body);
  }
  .check input {
    width: 16px;
    height: 16px;
    accent-color: var(--gold);
  }
  input:disabled {
    opacity: 0.4;
  }
  .practice-only {
    display: flex;
    flex-wrap: wrap;
    gap: 20px;
    padding-left: 10px;
    border-left: 3px solid var(--edge);
  }
  /* The wind row (HPA-1050): the Stage card's stepper with the mockup's
     arrow box, label and note, wrapped onto its own line. */
  .wind {
    flex: 1 1 100%;
    display: grid;
    grid-template-columns: auto 150px 1fr auto;
    align-items: center;
    gap: 4px 14px;
    border-left-color: var(--cyan-hi);
  }
  .wind .seat {
    color: var(--cyan-hi);
    min-width: 0;
  }
  .wind .val {
    display: flex;
    align-items: center;
    gap: 10px;
    font: 700 16px/1.2 var(--body);
  }
  .wind .arrow {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 22px;
    font:
      900 22px/1 Arial,
      sans-serif;
    color: #dff6ff;
    background: #0a2a40;
    border: 1px solid var(--cyan);
  }
  .wind .arrow.gale {
    color: #fff;
    background: var(--cyan);
    text-shadow: 0 0 4px #003a5c;
  }
  .wind .arrow.off {
    color: #7d8ea5;
    background: none;
    border-color: #22385c;
  }
  .wind .windnote {
    font: 500 12px/1.4 var(--body);
    color: var(--muted);
  }
  .windhelp {
    flex: 1 1 100%;
    margin: 0;
    padding: 8px 12px;
    font: 600 13px/1.45 var(--body);
    color: var(--cyan-hi);
    background: #062236;
    border-left: 4px solid var(--cyan);
  }
  .ghost {
    align-self: flex-start;
    padding: 8px 14px;
    font: 700 13px/1 var(--body);
    color: var(--gold);
    background: none;
    border: 1px solid var(--steel);
    cursor: pointer;
  }
  .ghost:hover:not(:disabled) {
    color: #ffe08a;
    border-color: var(--gold);
  }
  .ghost:disabled {
    opacity: 0.4;
    cursor: default;
  }
  /* Cheats: one master row, then the metadata-built groups. */
  .master {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }
  /* The mockup's red cheat-mode band while the master switch is on. */
  .master.on {
    padding: 10px 12px;
    background: rgba(238, 36, 33, 0.12);
    box-shadow: inset 4px 0 0 var(--red);
  }
  /* The mockup's gold group headings over a fading rule line. */
  h3 {
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 6px 0 0;
    font: italic 900 15px/1 var(--display);
    color: var(--gold);
    letter-spacing: 0.5px;
  }
  h3::after {
    content: '';
    flex: 1;
    height: 2px;
    background: linear-gradient(90deg, var(--edge), transparent);
  }
  .cheat {
    display: grid;
    grid-template-columns: minmax(90px, 1fr) auto;
    align-items: center;
    gap: 4px 10px;
    padding: 6px 8px;
    background: var(--ink);
    border: 1px solid #14263f;
  }
  .cheat .label {
    color: var(--text);
    text-transform: none;
    letter-spacing: 0;
    font-size: 14px;
  }
  .cheat .label.gold {
    color: var(--gold);
  }
  .cheat.disabled {
    opacity: 0.55;
  }
  .value {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 6px;
    font: 700 14px/1 var(--body);
  }
  .value input[type='number'] {
    width: 64px;
    padding: 5px 6px;
    text-align: right;
    font: 700 14px/1 var(--body);
    color: var(--gold);
    background: #241a0c;
    border: 1px solid var(--steel);
  }
  .value input[type='number']:disabled {
    opacity: 0.5;
  }
  .digit {
    height: 16px;
    width: auto;
  }
  .suffix {
    color: var(--muted);
    font-size: 12px;
  }
  .help {
    grid-column: 1 / -1;
    font: 500 12px/1.4 var(--body);
    color: var(--muted);
  }
  .hint {
    font: 600 12px/1.5 var(--body);
    color: var(--muted);
  }
  /* Summon: the select grid's tiles under a side switch. */
  .summon {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .sides {
    display: flex;
    gap: 8px;
  }
  .side {
    padding: 8px 22px;
    font: 700 15px/1 var(--body);
    color: var(--text);
    background: var(--ink);
    border: 1px solid var(--steel);
    cursor: pointer;
    clip-path: polygon(0 0, 100% 0, calc(100% - 9px) 100%, 0 100%);
  }
  .side.on {
    color: var(--gold);
    border-color: var(--gold);
    background: #241a0c;
  }
  /* The mockup codes the two sides: red for enemies, gold for partners. */
  .side.enemy.on {
    color: #fff;
    /* The mockup's #ff6a5a→#ee2421 ramp leaves white 15px text at 2.8–4.3:1;
       this darker ramp keeps the red coding at ≥5.4:1 on every stop
       (menu-contrast.test.ts pins the AA floor). */
    background: linear-gradient(#d31412, #a5110f);
    border-color: var(--red);
  }
  .side:disabled {
    opacity: 0.4;
  }
  .grid {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: grid;
    grid-template-columns: repeat(8, minmax(0, 1fr));
    gap: 8px;
    align-content: start;
    padding: 12px;
    background: var(--navy);
    border-top: 5px solid var(--gold);
  }
  .cell {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    padding: 8px 2px 4px;
    background: var(--ink);
    border: 1px solid #14263f;
    cursor: pointer;
  }
  .cell:hover:not(:disabled) {
    border-color: var(--edge);
  }
  .cell.picked {
    border-color: var(--gold);
    box-shadow: 0 0 0 1px var(--gold);
  }
  .cell:disabled {
    opacity: 0.5;
    cursor: default;
  }
  .cell .plate {
    width: 85px;
    height: auto;
  }
  .cell .plate-text {
    height: 26px;
    display: flex;
    align-items: center;
    font: 700 11px/1 var(--body);
    color: var(--muted);
  }
  .note {
    min-height: 1.5em;
    font: 600 14px/1.5 var(--body);
    color: var(--muted);
  }
  .note.ok {
    color: var(--cyan-hi);
  }
  .note.error {
    color: var(--red);
  }
  .legend {
    position: sticky;
    bottom: 0;
    padding: 10px 0 12px;
    font: 600 12px/1.4 var(--body);
    color: var(--muted);
    background: #05070ae6;
    border-top: 1px solid #14263f;
  }
  /* Phone: tabs become a horizontal row above the scrolling content. */
  @media (max-width: 700px) {
    .page {
      padding: 10px 12px 0;
    }
    .body {
      grid-template-columns: 1fr;
      /* One column stacks rail over content: the rail keeps its own
         height and the content row bounds to what remains, so the
         content scrolls inside it here too. */
      grid-template-rows: auto minmax(0, 1fr);
      gap: 10px;
    }
    .rail {
      position: static;
      flex-direction: row;
      overflow-x: auto;
      padding-bottom: 4px;
    }
    .railbtn {
      white-space: nowrap;
      clip-path: polygon(9px 0, 100% 0, calc(100% - 9px) 100%, 0 100%);
    }
    .profile {
      flex-direction: row;
      align-items: center;
      margin-top: 0;
      margin-left: auto;
      padding: 2px 8px;
      border: 0;
      background: none;
    }
    .profile .who {
      max-width: 130px;
    }
    .grid {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
    .pair {
      grid-template-columns: 1fr;
    }
    /* The wind card: the four-column row reserves more than a phone has
       before the note, so at the narrow widths here the note drops to a
       second row and the label, value and both steppers keep one. */
    .wind {
      grid-template-columns: auto minmax(0, 1fr) auto;
      grid-template-areas:
        'seat val step'
        'note note note';
    }
    .wind .seat {
      grid-area: seat;
    }
    .wind .val {
      grid-area: val;
    }
    .wind .windnote {
      grid-area: note;
    }
    .wind .step {
      grid-area: step;
    }
  }
</style>
