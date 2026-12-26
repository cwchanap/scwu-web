<script lang="ts">
  import { onMount } from 'svelte';
  import { badgeUrl } from './achievements/badges';
  import type {
    AchievementFact,
    AchievementId,
    AchievementUnlock,
  } from './achievements/rules';
  import { createAchievementToasts } from './achievements/toast';
  import { readMe, submitAchievements } from './auth/api';
  import { ASSET_BASE } from './game/assetBase';
  import { authoredOf } from './game/authored';
  import { buttonsOf, KEYS, usesButton } from './game/commands';
  import { DEFAULT_CHEATS, normalizeCheats } from './game/cheats';
  import type { CheatOptions } from './game/cheats';
  import type { Control, Mode, PracticeOptions } from './game/matchTypes';
  import type { Original, Stage, Who } from './game/characters';
  import { DUMMY_BEHAVIORS } from './game/dummy';
  import { parseSeed } from './game/runSeed';
  import type { GameStatus, createGame } from './game/scene';
  import { STAGE_CATALOG } from './game/stages';
  import {
    arenaControlsLabel,
    defaultControls,
    loadControls,
    saveControls,
    toBindings,
  } from './game/input';
  import type { BindableControl, Controls, RawPadEdge } from './game/input';
  import { t } from './i18n';
  import { fighterName } from './instructions/fighters';
  import Menu from './Menu.svelte';
  import {
    applyMe,
    identityRefresher,
    loadCheats,
    loadWind,
    profileConfigured,
    resetModeOf,
    saveCheats,
    saveWind,
    type MenuIdentity,
    type OpponentChoice,
  } from './menu';

  let host: HTMLDivElement;
  // The always-mounted Menu, bound so its modal pad batches forward
  // synchronously into handlePad (HPA-1220).
  let menu: { handlePad: (edges: readonly RawPadEdge[]) => void } | undefined;
  let session: ReturnType<typeof createGame> | undefined;
  let disposed = false;
  let practice = $state<PracticeOptions>({
    partner: 'stand',
    maxStock: false,
    lowHealth: false,
    enemyBars: false,
    wind: 'off',
  });
  let cheats = $state<CheatOptions>({ ...DEFAULT_CHEATS });
  // HPA-1220: the device-local bindings, loaded in onMount before the scene
  // exists so the first title input already honors them.
  let controls = $state<Controls>(defaultControls());
  let fighter = $state<Who>('ryuko');
  let opponent = $state<Who>('zoma');
  let stage = $state<Stage>('court');
  let status = $state<GameStatus>({
    ready: false,
    paused: false,
    hp: [510, 490],
    life: [510, 490],
    seconds: Infinity,
    action: 'idle',
    roundActive: false,
    winner: null,
    matchWinner: null,
    error: '',
    selecting: true,
    fighters: ['ryuko', 'zoma'],
    stage: 'court',
    story: false,
    mode: 'practice',
    versus: false,
    music: true,
    cheated: false,
    padIds: [null, null],
  });
  let menuOpen = $state(false);
  // Which content the open dialog shows: the tabs, or the Summon grid its
  // Ctrl+Backquote shortcut opens (HPA-972).
  let menuView = $state<'match' | 'cheats' | 'summon'>('match');
  let identity = $state<MenuIdentity>({
    user: null,
    loaded: false,
    failed: false,
  });
  let mePending = $state(false);
  const profileRow = profileConfigured(import.meta.env.VITE_GOOGLE_CLIENT_ID);
  const refreshIdentity = profileRow
    ? identityRefresher(
        async () => {
          mePending = true;
          try {
            return await readMe();
          } finally {
            mePending = false;
          }
        },
        (result) => {
          identity = applyMe(identity, result);
        },
      )
    : null;
  // The dialog element lives in Menu.svelte now.
  const asset = ASSET_BASE;
  // HPA-771: each clean fact batch posts once, and its newly persisted
  // unlocks queue behind the badge already showing. App owns only the timer
  // and rendering; an unconfigured build's queue sends nothing at all.
  const toasts = createAchievementToasts(() => profileRow, submitAchievements);
  const TOAST_MS = 4_000;
  let toast = $state<AchievementUnlock | null>(null);
  let toastTimer: ReturnType<typeof setTimeout> | undefined;
  // Where the card can sit off the fight: inside the band above the power
  // HUD, in the top letterbox ring (>= the card's 52px plus its 8px gap), or
  // on a short canvas that fills most of the width (568x320, 390x280, 390x300),
  // in a side letterbox strip at least 64px wide (the card narrows with it).
  let toastPlacement = $state<'band' | 'letterbox' | 'side'>('band');
  let toastRing = $state(0);
  function syncToastPlacement() {
    if (!host) return;
    const { clientWidth: width, clientHeight: height } = host;
    const canvasWidth = Math.min(width, (height * 4) / 3);
    const canvasHeight = Math.min(height, (width * 3) / 4);
    toastRing = (width - canvasWidth) / 2;
    toastPlacement =
      toastRing >= 64 && canvasWidth <= 480
        ? 'side'
        : (height - canvasHeight) / 2 >= 60
          ? 'letterbox'
          : 'band';
  }
  const achievementLabel = (id: AchievementId) => t(`achievements.${id}.name`);
  function showToast() {
    toast = toasts.queue()[0] ?? null;
    if (!toast || toastTimer !== undefined) return;
    toastTimer = setTimeout(() => {
      toastTimer = undefined;
      toasts.advance();
      showToast();
    }, TOAST_MS);
  }
  function deliverFacts(facts: AchievementFact[] | undefined) {
    if (!facts?.length) return;
    void toasts.dispatch(facts).then((unlocks) => {
      // The POST already persisted; an unmounted App only drops its queue.
      if (disposed) {
        toasts.clear();
        return;
      }
      if (unlocks.length) showToast();
    });
  }
  const touchControls: { control: BindableControl; symbol: string }[] = [
    { control: 'left', symbol: '←' },
    { control: 'right', symbol: '→' },
    { control: 'jump', symbol: '↑' },
    { control: 'crouch', symbol: '↓' },
    { control: 'punch', symbol: 'G' },
    { control: 'kick', symbol: 'H' },
    { control: 'dash', symbol: '⇧' },
    { control: 'throw', symbol: 'J' },
    { control: 'hitUp', symbol: 'K' },
    { control: 'iori', symbol: 'F' },
    { control: 'ex', symbol: 'E' },
  ];
  // The others' moves take Ryuko's keys (commands.ts). An authored fighter's
  // labels are its spec's (authored.ts), so none is named here.
  const fighterLabels: Partial<
    Record<Original, Partial<Record<Control, string>>>
  > = {
    zoma: {
      iori: 'Dragon 2',
      ex: 'G Beam',
    },
    kiki: {
      iori: 'Tatumaki',
    },
    chung: {
      iori: 'Orochi',
    },
    amiro: {
      iori: 'Coment Chuck',
    },
    anmc: {
      iori: 'Twis Att',
    },
    giant: {
      iori: 'H Punch',
    },
    suneo: {
      iori: 'G Driver',
    },
    yo: {
      iori: 'Zombi Walk',
    },
    sin: {
      iori: 'Run Chuck',
    },
    lizard: {
      iori: 'Jump Att',
    },
    kay: {
      iori: 'Counter',
    },
    dido: {
      iori: 'RAiden',
    },
    sakuya: {
      iori: 'Iori',
    },
    alex: {
      iori: 'Reflect',
    },
    sou: {
      iori: 'Iori',
    },
    hiso: {
      iori: 'Bannaku',
    },
    erus: {
      iori: 'Coin',
    },
    feng: {
      iori: 'Iori',
    },
    sean: {
      iori: 'Whip K',
    },
    gon: {
      iori: 'Drill',
    },
    kate: {
      iori: 'Dash Att',
    },
    remu: {
      iori: 'Jet',
    },
    rear: {
      iori: 'Down Att',
    },
    gigi: {
      iori: 'Dive',
      ex: 'Change',
    },
    sww: {
      iori: 'Chain',
      ex: 'Chan',
    },
    ogi: {
      iori: 'Rose',
    },
    ziro: {
      iori: 'Telepot',
      ex: 'Type',
    },
    masa: {
      iori: '3 Hit',
    },
    times: {
      iori: 'Dash P',
    },
    zenka: {
      iori: 'New Move',
    },
    zmega: {
      iori: 'Giga',
      ex: 'Shin Z',
    },
    alpha: {
      iori: 'NC',
    },
    shinz: {
      iori: 'Giga',
      ex: 'Gaisa',
    },
    ttro: {
      iori: 'Dash K',
    },
    astroman: {
      iori: 'Ass Gun',
    },
    yinan: {
      iori: 'Doge',
      ex: 'Type',
    },
    aya: {
      iori: 'SHO',
      ex: 'TE K',
    },
    dora: {
      punch: 'HP',
      kick: 'LK',
      throw: 'Chuck',
      ex: 'EN',
      iori: 'Charge',
    },
    rario: {
      iori: 'Tatumaki',
    },
    training: {
      punch: 'Drain',
      kick: 'Refill',
      throw: 'Self KO',
    },
  };
  // A button's text: the fighter's own move name, else the control's.
  const touchText = (control: BindableControl) => {
    // On a select screen EX flips the form under the cursor (HPA-1082).
    if (control === 'ex' && status.selecting) return t('app.touchForm');
    const labels =
      authoredOf(fighter)?.labels ?? fighterLabels[fighter as Original];
    return labels?.[control] || t(`touch.${control}`);
  };
  // Left and right read as just the direction on the button.
  const touchLabel = (control: BindableControl) =>
    control === 'left' || control === 'right'
      ? t('touchMove', { direction: touchText(control) })
      : touchText(control);
  // A move key the fighter has no command or button for has no button, nor
  // a button no command with an action takes.
  const moveKeys = new Set(
    Object.values(KEYS).flatMap((keys) => keys.map(([control]) => control)),
  );
  // A select screen's pad (authored, HPA-765): the directions and every
  // button the screens' input word reads — each chooses, in its own
  // palette (select.ts word/buttonIndex), so keeping G alone would cost
  // touch players H/K/J's alternate palettes in SINGLE, VS and TEAM VS.
  // Over a two-form cell, EX joins them to flip it (HPA-1082).
  const SELECT_CONTROLS: ReadonlySet<Control> = new Set([
    'left',
    'right',
    'jump',
    'crouch',
    'punch',
    'kick',
    'hitUp',
    'throw',
  ]);
  const has = (control: Control) =>
    status.selecting
      ? SELECT_CONTROLS.has(control) || (control === 'ex' && !!status.formFlip)
      : control in buttonsOf(fighter)
        ? usesButton(fighter, control)
        : !moveKeys.has(control) ||
          KEYS[fighter].some(([key]) => key === control);

  onMount(() => {
    // The Cheats menu's saved settings (HPA-767): read here — a failed
    // read opens the defaults — and handed to the scene as pending values
    // the moment it exists; the initial title is not a played match.
    const saved = loadCheats((key) => localStorage.getItem(key));
    cheats = saved;
    controls = loadControls((key) => localStorage.getItem(key));
    // HPA-1050: the saved wind, the one practice option kept on the
    // device, read before the scene exists so the first match plays it.
    practice = {
      ...practice,
      wind: loadWind((key) => localStorage.getItem(key)),
    };
    import('./game/scene')
      .then(({ createGame }) => {
        if (!disposed) {
          session = createGame(
            host,
            (next) => {
              const { achievementEvents, ...snapshot } = next;
              status = snapshot;
              [fighter, opponent] = next.fighters;
              stage = next.stage;
              deliverFacts(achievementEvents);
            },
            // HPA-1219/HPA-1220: raw pad batches. While the dialog is open
            // they forward synchronously to the Menu's handlePad; outside
            // it the scene has already gated Start-first (View escapes
            // there), so only the Start that opens the Menu lands here.
            (edges: readonly RawPadEdge[]) => {
              if (menuOpen) menu?.handlePad(edges);
              else if (
                edges.some(
                  (edge) => edge.kind === 'button' && edge.button === 9,
                )
              )
                openMenu();
            },
            toBindings(controls),
            // HPA-1223: the run's `?seed=`, parsed once here.
            parseSeed(window.location.search),
          );
          session.scene.setCheats(saved);
          // createGame takes no practice options, so hand the whole set
          // over here; in free practice this installs the saved wind.
          session.scene.setPractice(practice);
        }
      })
      .catch((error: unknown) => {
        if (!disposed) status = { ...status, error: String(error) };
      });
    // The touch pad or a viewport change can resize the arena without a
    // window resize; keep the letterbox in step.
    const observer = new ResizeObserver(() => {
      session?.game.scale.refresh();
      syncToastPlacement();
    });
    observer.observe(host);
    syncToastPlacement();
    return () => {
      disposed = true;
      clearTimeout(toastTimer);
      observer.disconnect();
      session?.game.destroy(true);
    };
  });

  // Every setter calls this; keep focus inside the open menu dialog.
  function focusArena() {
    if (menuOpen) return;
    (session?.game.canvas ?? host).focus({ preventScroll: true });
  }
  // Restart the match in the picked opponent mode — 'practice' or 'cpu' is
  // all resetModeOf hands over (menu.ts). An explicit mode change ends a
  // joined VS; ordinary R/fighter/stage resets keep it (HPA-1219).
  function setOpponentMode(next: Mode) {
    session?.scene.setOpponentMode(next);
    focusArena();
  }
  function openSelect() {
    session?.scene.openSelect();
    focusArena();
  }
  function setPractice(changes: Partial<PracticeOptions>) {
    practice = { ...practice, ...changes };
    // HPA-1050: the wind is the one practice option saved on the device;
    // a failed write is swallowed, leaving the setting usable.
    if (changes.wind !== undefined)
      saveWind((key, value) => localStorage.setItem(key, value), changes.wind);
    session?.scene.setPractice(practice);
    focusArena();
  }
  // HPA-1220: the one reactive bindings value. An accepted Menu mutation
  // reaches the scene's live streams first (modal-only setter), then the
  // device-local save; a no-op identity writes nothing.
  function setControls(next: Controls) {
    if (next === controls) return;
    controls = next;
    if (menuOpen) session?.scene.setBindings(toBindings(next));
    saveControls((key, value) => localStorage.setItem(key, value), next);
  }
  // Capture entry/exit (HPA-1220): the scene's one seal samples held
  // levels and discards pending pad edges while the modal is open.
  function sealMenuCapture() {
    if (menuOpen) session?.scene.sealMenuCapture();
  }
  // The Cheats menu's settings: normalized, kept in one saved object and
  // pushed to the scene as pending values, which the next battle takes.
  function setCheats(changes: Partial<CheatOptions>) {
    cheats = normalizeCheats({ ...cheats, ...changes });
    saveCheats((key, value) => localStorage.setItem(key, value), cheats);
    session?.scene.setCheats(cheats);
    focusArena();
  }
  // A clamped entry that lands on the value already held leaves the raw
  // out-of-range text in the field (Svelte sees no change to re-apply), so
  // each numeric field rewrites itself from the normalized value. A cleared
  // field (NaN) keeps the value it had instead of saving the default.
  // (The fields live in Menu.svelte now; the normalization is menu.ts's.)
  function setOpponentChoice(value: OpponentChoice) {
    const partner = DUMMY_BEHAVIORS.find((b) => b === value);
    if (partner) setPractice({ partner });
    // Any mode the pick starts ends a joined VS, a practice partner
    // included while practice already runs (HPA-1219).
    const to = resetModeOf(value, status.mode, status.versus);
    if (to) setOpponentMode(to);
  }
  function setFighter(who: Who) {
    fighter = who;
    session?.scene.setFighter(who);
    focusArena();
  }
  function setOpponent(who: Who) {
    opponent = who;
    session?.scene.setOpponent(who);
    focusArena();
  }
  function setStage(next: Stage) {
    stage = next;
    session?.scene.setStage(next);
    focusArena();
  }
  function pause() {
    session?.scene.togglePause();
    focusArena();
  }
  function openMenu() {
    // The scene holds the modal's freeze, so a reset's unpause can't slip a
    // tick through and a select screen after a match freezes too.
    menuView = 'match';
    session?.scene.setModal(true);
    menuOpen = true;
    void refreshIdentity?.();
  }
  // Ctrl+Backquote in an active, ready, unfinished, non-selecting match
  // opens the Summon view — only with the Menu's master cheat switch on.
  // The same dialog, no scene→App callback.
  const summonOpenable = $derived(
    cheats.enabled && status.ready && !status.winner && !status.selecting,
  );
  function openSummon() {
    menuView = 'summon';
    session?.scene.setModal(true);
    menuOpen = true;
  }
  function summonInto(who: Who, side: -1 | 1): Promise<void> {
    return (
      session?.scene.summon(who, side) ??
      Promise.reject(new Error('The arena is not running.'))
    );
  }
  // close fires on every path (Close button, Character select, native Esc).
  function menuClosed() {
    menuOpen = false;
    session?.scene.setModal(false);
    focusArena();
  }
  const sayWinner = (winner: GameStatus['winner']) =>
    winner === 'draw'
      ? t('app.result.draw')
      : winner === 'player'
        ? t('app.result.player1')
        : t('app.result.player2');
  // The arena description follows the live keyboard bindings (HPA-1220):
  // defaults keep their phrasing, a remapped or unbound action reads as its
  // new key. Touch labels stay the defaults, as before.
  const arenaLabel = $derived(
    arenaControlsLabel(
      controls,
      status.versus,
      status.selecting ? undefined : status.fighters,
    ),
  );
  function press(event: PointerEvent, control: Control) {
    if (!status.ready || status.paused || (status.winner && !status.selecting))
      return;
    event.preventDefault();
    (event.currentTarget as HTMLButtonElement).setPointerCapture(
      event.pointerId,
    );
    session?.scene.control(control, true);
  }
</script>

<svelte:head><title>{t('app.title')}</title></svelte:head>
<svelte:window
  onkeydown={(event) => {
    if (event.ctrlKey && event.code === 'Backquote' && summonOpenable) {
      event.preventDefault();
      openSummon();
    }
  }}
/>

<main class="app-shell" id="main">
  <section class="cabinet" aria-label={t('app.cabinet')}>
    <div class="stage-shell">
      <div class="stage-body">
        <div
          class="arena"
          bind:this={host}
          tabindex="-1"
          role="application"
          aria-roledescription={t('app.roleDescription')}
          aria-label={arenaLabel}
        ></div>
        <div class="sr-only" aria-label={t('app.status.matchHealth')}>
          <div
            role="meter"
            aria-label={t('app.status.playerHealth')}
            aria-valuemin="0"
            aria-valuemax={status.life[0]}
            aria-valuenow={status.hp[0]}
          >
            {status.hp[0]}
          </div>
          <div
            role="meter"
            aria-label={t('app.status.opponentHealth')}
            aria-valuemin="0"
            aria-valuemax={status.life[1]}
            aria-valuenow={status.hp[1]}
          >
            {status.hp[1]}
          </div>
          <span>
            {t('app.status.time', {
              value: Number.isFinite(status.seconds)
                ? status.seconds
                : t('app.status.unlimited'),
            })}
          </span>
          <span>
            {t('app.status.round', {
              state: status.winner
                ? t('app.status.roundOver')
                : status.roundActive
                  ? t('app.status.roundLive')
                  : t('app.status.roundIdle'),
            })}
          </span>
          <span>{t('app.status.action', { action: status.action })}</span>
          <!-- A joined local VS (HPA-1219): the Menu's Vs. 2P and the
               second seat's own controls, announced off the canvas. -->
          {#if status.versus}<span>{t('app.status.versus')}</span>{/if}
          <!-- The canvas HUD's gold CHEAT tag, announced for assistive
               tech: set when the battle's snapshot runs under Cheat mode
               or a summon joined it (GameStatus.cheated). -->
          {#if status.cheated}<span>{t('app.status.cheated')}</span>{/if}
          <!-- The canvas HUD's ENEMIES LEFT counter, announced for
               assistive tech: defined only while a live B.R. CHAOS
               battle reports it, zero included (GameStatus
               .enemiesRemaining). -->
          <span role="status">
            {status.enemiesRemaining !== undefined
              ? t('app.status.enemiesLeft', { count: status.enemiesRemaining })
              : ''}
          </span>
        </div>
        <!-- HPA-1223: the game's readable state next to Match health —
             screen, choice, loading, the reinforcement hold and the seat
             roster, each row keyed by its fighter asset key. It stays
             outside every live region: it changes too often to announce,
             and the health, count, winner and pause announcements above
             and below keep their own regions. -->
        <section class="sr-only" aria-label="Game status">
          {#if status.screen}<span>Screen: {status.screen}</span>{/if}
          {#if status.choice}<span>Choice: {status.choice}</span>{/if}
          {#if status.loading !== undefined}<span>
              Loading: {status.loading}
            </span>{/if}
          {#if status.seatWait !== undefined}<span>
              Seat wait: {status.seatWait}
            </span>{/if}
          {#if status.seats}
            <ol>
              {#each status.seats as seat, i (i)}
                <li data-fighter={seat.key}>
                  {fighterName(seat.key)}: {seat.side}, {seat.hp}/{seat.maxHp},
                  {seat.state}
                </li>
              {/each}
            </ol>
          {/if}
        </section>
        {#if status.error}
          <div class="stage-overlay">
            <h2>{t('app.errorTitle')}</h2>
            <p>{status.error}</p>
            <button
              class="primary-button"
              onclick={() => window.location.reload()}
            >
              {t('app.retry')}
            </button>
          </div>
        {:else if !status.ready}
          <div class="stage-overlay">
            <h2>{t('app.loadingTitle')}</h2>
            <p>{t('app.loadingStage', { stage: STAGE_CATALOG[stage].name })}</p>
          </div>
        {:else if status.paused && !menuOpen}
          <!-- status.paused includes the modal's freeze; the open dialog
               covers the overlay's unclickable Resume button. -->
          <div class="pause-overlay" aria-live="polite">
            <img src={`${asset}ui/146.png`} alt={t('app.pause')} />
            <button class="primary-button" onclick={pause}>
              {t('app.resume')}
            </button>
          </div>
        {/if}
        <div class="sr-only" aria-live="polite">
          {#if status.winner}{status.seconds === 0
              ? t('app.result.timeUp')
              : t('app.result.ko')}
            {sayWinner(status.winner)}
            {#if status.matchWinner}{t('app.result.matchOver', {
                result: sayWinner(status.matchWinner),
              })}{/if}{/if}
        </div>
        <button
          class="absolute top-2 right-2 z-10 flex items-center gap-1.5 border border-[#8a6a2f] bg-[#141a20e6] px-3 py-2 font-bold italic text-[#ffd24a] hover:bg-[#241a0c] disabled:opacity-40"
          aria-haspopup="dialog"
          disabled={!status.ready || !!status.error}
          onclick={openMenu}
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="3" /><path
              d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"
            />
          </svg>
          {t('app.menuButton')}
        </button>
        <!-- HPA-771: the polite live region stays mounted, empty, so the first
             unlock is announced as a content change. It lives in the arena's
             own fitted-canvas box: in a portrait or short-and-narrow layout the
             card sits in the letterbox, elsewhere in the band between the
             result lettering and the power HUD, so it covers neither. It is
             transient, never focusable, silent and never blocks a control. -->
        <div
          class="toast-region"
          class:letterbox={toastPlacement === 'letterbox'}
          class:side={toastPlacement === 'side'}
          class:compact={toastPlacement === 'side' && toastRing < 96}
          style={`--toast-ring: ${toastRing}px`}
          role="status"
          aria-live="polite"
          aria-atomic="true"
        >
          {#if toast}
            <div class="achievement-toast">
              <img
                src={badgeUrl(toast.id)}
                alt=""
                width="52"
                height="52"
                decoding="async"
              />
              <span class="toast-copy">
                <span class="toast-kicker">{t('app.achievementUnlocked')}</span>
                <strong>{achievementLabel(toast.id)}</strong>
              </span>
            </div>
          {/if}
        </div>
      </div>
    </div>
  </section>
  <div class="touch-controls" aria-label={t('app.touchControls')}>
    {#each touchControls.filter( (item) => has(item.control) ) as item (item.control)}
      <!-- A button that unmounts while held gets no pointer-up, so it lets go
           of its control as it leaves. -->
      <button
        class:attack-control={[
          'punch',
          'kick',
          'throw',
          'hitUp',
          'iori',
          'ex',
        ].includes(item.control)}
        aria-label={touchLabel(item.control)}
        disabled={!status.ready ||
          status.paused ||
          (!!status.winner && !status.selecting)}
        onpointerdown={(event) => press(event, item.control)}
        onpointerup={() => session?.scene.control(item.control, false)}
        onpointercancel={() => session?.scene.control(item.control, false)}
        onlostpointercapture={() => session?.scene.control(item.control, false)}
        onkeydown={(event) => {
          if (event.key === ' ' || event.key === 'Enter') {
            event.preventDefault();
            session?.scene.control(item.control, true);
          }
        }}
        onkeyup={() => session?.scene.control(item.control, false)}
        onblur={() => session?.scene.control(item.control, false)}
        {@attach () => () => session?.scene.control(item.control, false)}
      >
        <strong>{item.symbol}</strong><span>{touchText(item.control)}</span>
      </button>
    {/each}
  </div>

  <Menu
    bind:this={menu}
    open={menuOpen}
    view={menuView}
    {status}
    {practice}
    {cheats}
    {controls}
    {fighter}
    {opponent}
    {stage}
    {identity}
    {mePending}
    {profileRow}
    onclose={menuClosed}
    onopponentchoice={setOpponentChoice}
    onpractice={setPractice}
    oncheats={setCheats}
    oncontrols={setControls}
    onseal={sealMenuCapture}
    onfighter={setFighter}
    onopponent={setOpponent}
    onstage={setStage}
    onmusic={(on) => {
      session?.scene.setMusic(on);
      focusArena();
    }}
    onselect={openSelect}
    onsummon={summonInto}
  />
</main>

<style>
  /* HPA-771 review: the card clears the result lettering (which ends ~53% of
     the canvas) and the power HUD (stocks 90.4%, gauges 92.3%). The region is
     sized to the letterboxed 4:3 canvas (like .pause-overlay). The card keeps
     to the band above the HUD; when the actual top ring is at least the card's
     52px plus its 8px gap it goes there instead, and a short canvas that fills
     most of the width puts it in a side ring so no part of the fight is
     covered. It stays mounted so its content change is announced;
     pointer-events: none keeps the arena playable through it. */
  .toast-region {
    position: absolute;
    inset: 0;
    margin: auto;
    width: min(100cqw, calc(100cqh * 4 / 3));
    height: min(100cqh, calc(100cqw * 3 / 4));
    /* The fitted canvas size is what the card's 100cqh and compact queries
       measure. */
    container-type: size;
    /* Under the arena's floating Menu button (z-10) so neither hides the
       other when the card sits in a portrait letterbox bar. */
    z-index: 5;
    pointer-events: none;
  }
  .achievement-toast {
    position: absolute;
    right: 2%;
    /* Above the power HUD's 90.4% stocks and 92.3% gauges. */
    bottom: 10%;
    /* The band between the result lettering (ends ~53%) and the HUD is 37%
       of a short canvas; a taller card clips there rather than reaching the
       lettering. */
    max-height: 37%;
    overflow: hidden;
    display: flex;
    align-items: center;
    gap: 8px;
    max-width: min(320px, 60%);
    padding: 6px 14px 6px 6px;
    color: var(--text);
    background: var(--ink);
    border-left: 4px solid var(--gold);
    box-shadow: 0 6px 22px #000a;
  }
  @media (max-width: 700px) {
    /* Full width on phones so the label stays one line in a short canvas. */
    .achievement-toast {
      left: 4%;
      right: 4%;
      max-width: none;
    }
  }
  .achievement-toast img {
    width: 40px;
    height: 40px;
    image-rendering: auto;
  }
  .toast-copy {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }
  /* One line keeps the card 52px tall, so the fallback band never reaches up
     into the result lettering on a short canvas; a too-narrow card ellipsizes
     instead of growing. */
  .toast-kicker {
    font: 700 10px/1.2 var(--body);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--gold);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .toast-copy strong {
    font: italic 900 16px/1.15 var(--display);
    color: #fff;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  /* Narrow canvases: a smaller badge and horizontal padding leave room for
     long achievement names (e.g. "Last One Standing" at 568x320). */
  @container (max-width: 480px) {
    .achievement-toast {
      gap: 6px;
      max-width: 94%;
      padding: 4px 8px 4px 4px;
    }
    .achievement-toast img {
      width: 28px;
      height: 28px;
    }
    .toast-kicker {
      font-size: 9px;
    }
    .toast-copy strong {
      font-size: 14px;
    }
  }
  /* A fitted canvas under 148px cannot hold the 52px card in the remaining
     band; the compact card keeps it below the result lettering. */
  @container (max-height: 147px) {
    .achievement-toast {
      gap: 6px;
      padding: 3px 8px 3px 3px;
    }
    .achievement-toast img {
      width: 28px;
      height: 28px;
    }
    .toast-kicker {
      font-size: 8px;
    }
    .toast-copy strong {
      font-size: 13px;
    }
  }
  /* A short canvas that fills most of the width leaves a side ring of 64px or
     more; a vertical card there covers none of the fight (568x320, 390x280,
     390x300). The card narrows with the measured ring. */
  .toast-region.side .achievement-toast {
    top: 50%;
    right: calc(100% + 10px);
    bottom: auto;
    left: auto;
    transform: translateY(-50%);
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
    width: min(160px, calc(var(--toast-ring) - 16px));
    max-width: none;
    max-height: none;
    overflow: visible;
    padding: 6px;
  }
  .toast-region.side .achievement-toast img {
    width: 32px;
    height: 32px;
  }
  /* The column has no room for the kicker; the label still names the badge. */
  .toast-region.side .toast-kicker {
    display: none;
  }
  .toast-region.side .toast-copy {
    width: 100%;
  }
  .toast-region.side .toast-copy strong {
    font-size: 14px;
    white-space: normal;
    overflow-wrap: anywhere;
  }
  /* The narrowest side rings (390x300 leaves 87px; the cutoff is 64px) hold
     the standard 32px badge and 14px type too tightly, splitting the label
     mid-word. Shrink both so whole words fit the narrower card. */
  .toast-region.side.compact .achievement-toast {
    gap: 3px;
    padding: 4px;
  }
  .toast-region.side.compact .achievement-toast img {
    width: 24px;
    height: 24px;
  }
  .toast-region.side.compact .toast-copy strong {
    font-size: 12px;
  }
  /* The measured top ring (>= the card's 52px + 8px gap) fits the card above
     the canvas; it needs no band clipping there. */
  .toast-region.letterbox .achievement-toast {
    bottom: calc(100% + 8px);
    left: 4%;
    right: 4%;
    margin-inline: auto;
    max-width: min(560px, 92%);
    max-height: none;
    overflow: visible;
  }
</style>
