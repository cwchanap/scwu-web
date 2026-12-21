<script lang="ts">
  import {
    ATTACK_CONTROLS,
    buttonLabel,
    isChangedControl,
    keyLabel,
    MOVE_CONTROLS,
    type AttackControl,
    type BindableControl,
    type Controls,
  } from './game/input';
  import { t } from './i18n';

  export type BindDevice = 'keyboard' | 'pad';
  export interface CaptureState {
    player: 0 | 1;
    action: BindableControl;
    device: BindDevice;
  }

  interface Props {
    controls: Controls;
    player: 0 | 1;
    padIds: readonly [string | null, string | null];
    capture: CaptureState | null;
    note: string | null;
    padFocus?: boolean;
    onplayer: (player: 0 | 1) => void;
    onreset: () => void;
    onslot: (delta: 1 | -1) => void;
    oncapture: (action: BindableControl, device: BindDevice) => void;
  }

  let {
    controls,
    player,
    padIds,
    capture,
    note,
    padFocus = false,
    onplayer,
    onreset,
    onslot,
    oncapture,
  }: Props = $props();

  const playerName = $derived(`${player + 1}P`);
  const padSlot = $derived(controls[player].slot);
  const padConnected = $derived(padSlot !== null && padIds[padSlot] !== null);
  // The pad's own id stays as the browser names it.
  const padIdText = $derived(
    padSlot === null
      ? ''
      : (padIds[padSlot] ?? t('controls.notConnected')) ||
          t('controls.standardGamepad'),
  );
  const padHelp = $derived(
    padSlot === null
      ? t('controls.padNone', { player: playerName })
      : padConnected
        ? t('controls.padConnected', { slot: padSlot + 1, player: playerName })
        : t(padSlot === 0 ? 'controls.padWakeFirst' : 'controls.padWakeSecond'),
  );

  const actionName = (action: BindableControl) => t(`actions.${action}`);
  // The text under an action's name, for the few rows that have one.
  const HINTED = ['jump', 'crouch', 'hitUp', 'iori', 'dash'] as const;
  const actionHint = (action: BindableControl) =>
    (HINTED as readonly string[]).includes(action)
      ? t(`controls.actionHints.${action as (typeof HINTED)[number]}`)
      : null;
  const cell = (
    key:
      'cellPressKey' | 'cellKeyNotSet' | 'cellPressButton' | 'cellButtonNotSet',
    action: BindableControl,
  ) => t(`controls.${key}`, { player: playerName, action: actionName(action) });
  const cellValue = (
    key: 'cellKey' | 'cellButton',
    action: BindableControl,
    value: string,
  ) =>
    t(`controls.${key}`, {
      player: playerName,
      action: actionName(action),
      [key === 'cellKey' ? 'key' : 'button']: value,
    });

  // The short cap a keycap shows (the mockup's keycaps); the full spoken
  // label stays in the aria-label via keyLabel.
  const CAP_LABELS: Record<string, string> = {
    ArrowLeft: '←',
    ArrowRight: '→',
    ArrowUp: '↑',
    ArrowDown: '↓',
    ShiftLeft: 'L Shift',
    ShiftRight: 'R Shift',
    ControlLeft: 'L Ctrl',
    ControlRight: 'R Ctrl',
    AltLeft: 'L Alt',
    AltRight: 'R Alt',
    MetaLeft: 'L Meta',
    MetaRight: 'R Meta',
    Comma: ',',
    Period: '.',
    Semicolon: ';',
    Slash: '/',
    Quote: "'",
    Space: 'Space',
  };
  const capLabel = (code: string): string =>
    CAP_LABELS[code] ??
    (/^Key.$/.test(code)
      ? code.slice(3)
      : /^Digit.$/.test(code)
        ? code.slice(5)
        : keyLabel(code));
  const isArrowCap = (code: string) => code.startsWith('Arrow');

  const isChanged = (action: BindableControl) =>
    isChangedControl(controls, player, { device: 'keyboard', action }) ||
    (ATTACK_CONTROLS.includes(action as AttackControl) &&
      isChangedControl(controls, player, {
        device: 'pad',
        action: action as AttackControl,
      }));

  const listening = (action: BindableControl, device: BindDevice) =>
    capture?.player === player &&
    capture.action === action &&
    capture.device === device;
</script>

<section aria-label={t('menu.tabs.controls')} class:pad-focus={padFocus}>
  <h2 class="chrome"><span>{t('controls.heading')}</span></h2>
  <div class="panel stack">
    <div class="toolbar" data-row>
      <div class="player" role="group" aria-label={t('controls.player')}>
        <button
          type="button"
          class="side"
          class:on={player === 0}
          aria-pressed={player === 0}
          data-player="0"
          onclick={() => onplayer(0)}
        >
          1P
        </button>
        <button
          type="button"
          class="side"
          class:on={player === 1}
          aria-pressed={player === 1}
          data-player="1"
          onclick={() => onplayer(1)}
        >
          2P
        </button>
      </div>
      <button type="button" class="ghost" onclick={() => onreset()}>
        {t('controls.reset', { player: playerName })}
      </button>
    </div>

    <div class="padrow" data-row>
      <span class="label">{t('controls.controller')}</span>
      <span class="padname">
        <i class="dot" class:on={padConnected}></i>
        <span>
          {padSlot === null
            ? t('controls.none')
            : t('controls.pad', { slot: padSlot + 1 })}
        </span>
        {#if padSlot !== null}<small>{padIdText}</small>{/if}
      </span>
      <span class="help">{padHelp}</span>
      <span class="step" data-step>
        <button
          type="button"
          data-minus
          aria-label={t('controls.previousPad')}
          onclick={() => onslot(-1)}
        >
          ◀
        </button>
        <button
          type="button"
          data-plus
          aria-label={t('controls.nextPad')}
          onclick={() => onslot(1)}
        >
          ▶
        </button>
      </span>
    </div>

    <div class="note-region" aria-live="polite">
      {#if note}<p class="note">{note}</p>{/if}
    </div>

    <div class="bindings">
      <div class="thead">
        <span>{t('controls.action')}</span><span>
          {t('controls.keyboard')}
        </span><span>{t('controls.controller')}</span>
      </div>
      <h3>{t('controls.move')}</h3>
      {#each MOVE_CONTROLS as action (action)}
        {@const code = controls[player].keys[action]}
        <div class="brow" data-row data-action={action}>
          <span class="name" class:gold={isChanged(action)}>
            {actionName(action)}
            {#if actionHint(action)}<small>{actionHint(action)}</small>{/if}
          </span>
          {#if listening(action, 'keyboard')}
            <button
              type="button"
              class="bind listen"
              data-bind-cell="keyboard"
              data-action={action}
              aria-label={cell('cellPressKey', action)}
              onclick={() => oncapture(action, 'keyboard')}
            >
              {t('controls.pressKey')}
            </button>
          {:else if code === null}
            <button
              type="button"
              class="bind unset"
              data-bind-cell="keyboard"
              data-action={action}
              aria-label={cell('cellKeyNotSet', action)}
              onclick={() => oncapture(action, 'keyboard')}
            >
              {t('controls.notSet')}
            </button>
          {:else}
            <button
              type="button"
              class="bind"
              data-bind-cell="keyboard"
              data-action={action}
              aria-label={cellValue('cellKey', action, keyLabel(code))}
              onclick={() => oncapture(action, 'keyboard')}
            >
              <span class="key" class:arrow={isArrowCap(code)}>
                {capLabel(code)}
              </span>
            </button>
          {/if}
          <span class="bind fixedcell">{t('controls.padMove')}</span>
        </div>
      {/each}
      <h3>{t('controls.attack')}</h3>
      {#each ATTACK_CONTROLS as action (action)}
        {@const code = controls[player].keys[action]}
        {@const button = controls[player].buttons[action]}
        <div class="brow" data-row data-action={action}>
          <span class="name" class:gold={isChanged(action)}>
            {actionName(action)}
            {#if actionHint(action)}<small>{actionHint(action)}</small>{/if}
          </span>
          {#if listening(action, 'keyboard')}
            <button
              type="button"
              class="bind listen"
              data-bind-cell="keyboard"
              data-action={action}
              aria-label={cell('cellPressKey', action)}
              onclick={() => oncapture(action, 'keyboard')}
            >
              {t('controls.pressKey')}
            </button>
          {:else if code === null}
            <button
              type="button"
              class="bind unset"
              data-bind-cell="keyboard"
              data-action={action}
              aria-label={cell('cellKeyNotSet', action)}
              onclick={() => oncapture(action, 'keyboard')}
            >
              {t('controls.notSet')}
            </button>
          {:else}
            <button
              type="button"
              class="bind"
              data-bind-cell="keyboard"
              data-action={action}
              aria-label={cellValue('cellKey', action, keyLabel(code))}
              onclick={() => oncapture(action, 'keyboard')}
            >
              <span class="key" class:arrow={isArrowCap(code)}>
                {capLabel(code)}
              </span>
            </button>
          {/if}
          {#if listening(action, 'pad')}
            <button
              type="button"
              class="bind listen"
              data-bind-cell="pad"
              data-action={action}
              aria-label={cell('cellPressButton', action)}
              onclick={() => oncapture(action, 'pad')}
            >
              {t('controls.pressButton')}
            </button>
          {:else if button === null}
            <button
              type="button"
              class="bind unset"
              data-bind-cell="pad"
              data-action={action}
              disabled={!padConnected}
              aria-label={cell('cellButtonNotSet', action)}
              onclick={() => oncapture(action, 'pad')}
            >
              {t('controls.notSet')}
            </button>
          {:else}
            {@const label = buttonLabel(button)}
            <button
              type="button"
              class="bind"
              data-bind-cell="pad"
              data-action={action}
              disabled={!padConnected}
              aria-label={cellValue('cellButton', action, label)}
              onclick={() => oncapture(action, 'pad')}
            >
              {#if label.length === 1}
                <span class="btn {label.toLowerCase()}">{label}</span>
              {:else}
                <span class="btn pill">{label}</span>
              {/if}
            </button>
          {/if}
        </div>
      {/each}
    </div>

    <p class="hint">{t('controls.hint')}</p>
  </div>
</section>

<style>
  .chrome {
    display: flex;
    align-items: center;
    gap: 14px;
    margin: 0 0 12px;
    font: italic 900 30px/1 var(--display);
  }
  .chrome span {
    color: transparent;
    background: linear-gradient(
      #fff4b8 0%,
      #ffe14d 40%,
      #ffcb00 52%,
      #f46315 100%
    );
    -webkit-background-clip: text;
    background-clip: text;
    padding: 2px 3px 4px;
    filter: drop-shadow(2px 0 0 #2a0e05) drop-shadow(-2px 0 0 #2a0e05)
      drop-shadow(0 2px 0 #2a0e05) drop-shadow(0 -2px 0 #2a0e05)
      drop-shadow(0 4px 0 #0008);
  }
  .chrome::after {
    content: '';
    flex: 1;
    height: 9px;
    background: repeating-linear-gradient(
      -55deg,
      var(--gold) 0 7px,
      var(--ink) 7px 14px
    );
    clip-path: polygon(0 0, 100% 0, calc(100% - 9px) 100%, 0 100%);
  }
  .stack {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 16px;
    background: var(--navy);
    border-top: 5px solid var(--gold);
  }
  h3 {
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 4px 0 0;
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
  .label {
    display: block;
    font: 700 12px/1 var(--body);
    text-transform: uppercase;
    letter-spacing: 1.5px;
    color: var(--gold);
  }
  .ghost {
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
  .hint {
    margin: 0;
    font: 600 12px/1.5 var(--body);
    color: var(--muted);
  }
  [data-row]:focus-visible,
  .bind:focus-visible,
  .ghost:focus-visible,
  .side:focus-visible,
  .step button:focus-visible {
    outline: 3px solid #fff;
    outline-offset: 1px;
  }
  /* After pad navigation the browser's :focus-visible misses the
     pointer-to-pad handoff, so Menu marks the dialog and every focused
     control here draws the ring plainly. The .side buttons clip their
     outside outline, so theirs sits inset instead. */
  section.pad-focus [data-row]:focus,
  section.pad-focus .bind:focus,
  section.pad-focus .ghost:focus,
  section.pad-focus .side:focus,
  section.pad-focus .step button:focus {
    outline: 3px solid #fff;
    outline-offset: 1px;
  }
  section.pad-focus .side:focus,
  .side:focus-visible {
    outline-offset: -3px;
    box-shadow: inset 0 0 0 3px #fff;
  }
  .toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }
  .player {
    display: flex;
    gap: 8px;
  }
  .side {
    padding: 8px 26px;
    font: italic 900 17px/1 var(--display);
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
  .padrow {
    display: grid;
    grid-template-columns: auto auto 1fr auto;
    align-items: center;
    gap: 4px 14px;
    padding: 8px 12px;
    background: var(--ink);
    border: 1px solid var(--edge);
    border-left: 4px solid var(--gold);
  }
  .padname {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
    font: 700 16px/1.2 var(--body);
  }
  .padname small {
    font: 600 13px/1.2 var(--body);
    color: var(--muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: #3b4a5e;
    flex: none;
  }
  .dot.on {
    background: #46d16a;
    box-shadow: 0 0 6px #46d16a;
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
  .padrow .help {
    font: 500 12px/1.4 var(--body);
    color: var(--muted);
  }
  .note-region {
    min-height: 0;
  }
  .note {
    margin: 0;
    padding: 8px 12px;
    font: 600 13px/1.4 var(--body);
    color: var(--cyan-hi);
    background: #062236;
    border-left: 4px solid var(--cyan);
  }
  .bindings {
    display: flex;
    flex-direction: column;
    gap: 5px;
    min-width: 0;
  }
  .thead,
  .brow {
    display: grid;
    grid-template-columns: minmax(110px, 1fr) 150px 150px;
    align-items: center;
    gap: 10px;
  }
  .thead {
    padding: 0 8px;
  }
  .thead span {
    font: 700 11px/1 var(--body);
    text-transform: uppercase;
    letter-spacing: 1.5px;
    color: var(--steel);
  }
  .brow {
    padding: 3px 8px;
    background: var(--ink);
    border: 1px solid #14263f;
  }
  .brow .name {
    font: 700 14px/1.2 var(--body);
  }
  .brow .name.gold {
    color: var(--gold);
  }
  .brow .name small {
    margin-left: 10px;
    font: 500 12px/1.3 var(--body);
    color: var(--muted);
  }
  .bind {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    overflow: hidden;
    height: 30px;
    padding: 0 10px;
    font: 700 13px/1 var(--body);
    color: var(--muted);
    background: #0a1428;
    border: 1px solid #22385c;
    cursor: pointer;
    text-align: left;
  }
  .bind:hover:not(:disabled) {
    border-color: var(--steel);
  }
  .bind:disabled {
    opacity: 0.45;
    cursor: default;
  }
  /* Not `.fixed`: Tailwind's utility of that name would seize the cell. */
  .bind.fixedcell {
    cursor: default;
    background: none;
    border-color: transparent;
    color: #7d8ea5;
    font-weight: 600;
  }
  .bind.listen {
    color: var(--gold);
    border: 1px dashed var(--gold);
    background: #241a0c;
    animation: blink 1s steps(2) infinite;
  }
  .bind.unset {
    color: #ff8a7a;
    border-color: #6b2320;
  }
  @keyframes blink {
    50% {
      border-color: transparent;
    }
  }
  .key {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 26px;
    height: 22px;
    padding: 0 7px;
    font: 700 13px/1 var(--body);
    color: #0b1220;
    background: linear-gradient(#f6f8fb, #c8d2de);
    border-radius: 4px;
    box-shadow: 0 2px 0 #66758a;
  }
  .key.arrow {
    font:
      700 16px/1 Arial,
      sans-serif;
  }
  .btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 23px;
    height: 23px;
    border-radius: 50%;
    font: 700 13px/1 var(--body);
    color: #fff;
    box-shadow:
      inset 0 -3px 0 #0005,
      0 0 0 2px #0b1220;
  }
  .btn.a {
    background: #49b33e;
  }
  .btn.b {
    background: #d9372c;
  }
  .btn.x {
    background: #2f74d8;
  }
  .btn.y {
    background: #e9b81c;
    color: #1b1300;
  }
  .btn.pill {
    width: auto;
    min-width: 34px;
    padding: 0 8px;
    border-radius: 8px;
    background: #3a4456;
    font-size: 12px;
  }
  @media (max-width: 700px) {
    .thead,
    .brow {
      /* All three tracks share the width as fractions. Fixed 110px bind
         tracks starved the flexible Action track to a few pixels at
         320px (labels overlapping the keyboard cell), and equally fixed
         tracks overflowed the panel outright; fractions keep every
         column inside the panel with the labels readable. */
      grid-template-columns: minmax(0, 0.95fr) minmax(0, 1fr) minmax(0, 1fr);
      gap: 6px;
      padding-inline: 6px;
    }
    .thead > *,
    .brow > * {
      min-width: 0;
    }
    .bind {
      padding: 0 6px;
      font-size: 12px;
      /* Long listening/fixed labels wrap inside their cell at phone
         widths instead of clipping at the cell's edge. */
      white-space: normal;
      height: auto;
      min-height: 30px;
    }
    .bind.listen {
      padding-top: 4px;
      padding-bottom: 4px;
    }
    .padrow {
      grid-template-columns: auto 1fr auto;
    }
    .padrow .help {
      grid-column: 1 / -1;
      order: 5;
    }
    .padname {
      flex-wrap: wrap;
    }
    .padname small {
      flex-basis: 100%;
      white-space: normal;
      overflow: visible;
    }
    .brow .name small {
      display: block;
      margin-left: 0;
    }
  }
</style>
