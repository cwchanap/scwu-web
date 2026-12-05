<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { ACHIEVEMENTS } from '../achievements/rules';
  import type { AchievementId } from '../achievements/rules';
  import { badgeUrl, lockedBadgeUrl } from '../achievements/badges';
  import { readMe, signInGoogle, signOut, type ProfileUser } from '../auth/api';
  import { back } from '../instructions/page';
  import { CHEATS_KEY, identityRefresher, loadCheats } from '../menu';

  interface GoogleIdentity {
    accounts: {
      id: {
        initialize(config: {
          client_id: string;
          callback: (response: { credential?: string }) => void;
        }): void;
        renderButton(
          element: HTMLElement,
          options: {
            theme?: string;
            size?: string;
            text?: string;
            shape?: string;
            width?: number;
          },
        ): void;
      };
    };
  }

  const clientId: string | undefined = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  const google = () => (window as { google?: GoogleIdentity }).google;
  const readableDate = (value: string) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? value
      : date.toLocaleDateString(undefined, {
          year: 'numeric',
          month: 'long',
          day: 'numeric',
        });
  };

  let me = $state<ProfileUser | null>(null);
  let loaded = $state(false);
  let exchangeFailed = $state(false);
  let signOutFailed = $state(false);
  let refreshFailed = $state(false);
  let pending = $state(false);
  let gisReady = $state(false);
  let gisFailed = $state(false);
  let gisButton = $state<HTMLDivElement>();
  // Hash-only navigation (#profile/#achievements) on /profile and
  // /profile.html: no reload, no path change, and no extra auth read.
  let hash = $state(location.hash);
  let heading = $state<HTMLElement>();
  $effect(() => {
    const onHash = () => {
      hash = location.hash;
      // A hash change keeps the document (and its scroll position), so a
      // mid-page link would leave the new view's heading off screen with
      // focus on BODY. Move to and focus the heading once it has updated.
      void tick().then(() => {
        heading?.scrollIntoView();
        heading?.focus({ preventScroll: true });
      });
    };
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  });
  // A signed-out #achievements falls back to the Profile prompt; signing in
  // reveals the view the hash already names.
  const view = $derived(
    me && hash === '#achievements' ? 'achievements' : 'profile',
  );
  // The Profile cheat banner mirrors the game tab's saved master switch.
  let cheatMode = $state(false);
  $effect(() => {
    const read = () => {
      cheatMode = loadCheats((key) => localStorage.getItem(key)).enabled;
    };
    read();
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === CHEATS_KEY) read();
    };
    addEventListener('storage', onStorage);
    return () => removeEventListener('storage', onStorage);
  });

  const refresh = identityRefresher(readMe, (result) => {
    loaded = true;
    if (result.ok) {
      // An authoritative signed-out response (the cookie never stuck, or the
      // session expired) clears the profile; only failed reads keep it.
      refreshFailed = me !== null && result.user === null;
      me = result.user;
      if (me !== null) exchangeFailed = false;
    } else {
      refreshFailed = true;
    }
  });

  const exchange = async (response: { credential?: string }) => {
    if (!response.credential || pending) return;
    pending = true;
    try {
      const user = await signInGoogle(response.credential);
      refresh.invalidate();
      loaded = true;
      if (user === null) {
        exchangeFailed = true;
        // A timed-out exchange may still have set the cookie; resync
        // before letting the failure banner retry.
        void refresh();
      } else {
        exchangeFailed = false;
        signOutFailed = false;
        refreshFailed = false;
        me = user;
        void refresh();
      }
    } finally {
      pending = false;
    }
  };

  const leave = async () => {
    if (pending || !me) return;
    pending = true;
    try {
      if (await signOut()) {
        signOutFailed = false;
        refreshFailed = false;
        refresh.invalidate();
        me = null;
        void refresh();
      } else {
        signOutFailed = true;
        // The request may have cleared the cookie before its response
        // stalled; reconcile with the authoritative session state.
        void refresh();
      }
    } finally {
      pending = false;
    }
  };

  const loadGis = () =>
    new Promise<boolean>((resolve) => {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.head.appendChild(script);
    });

  onMount(() => {
    if (!clientId) return;
    void refresh();
    void loadGis().then((ok) => {
      if (ok && google() && clientId) {
        google()!.accounts.id.initialize({
          client_id: clientId,
          callback: exchange,
        });
        gisReady = true;
      } else {
        gisFailed = true;
      }
    });
  });

  $effect(() => {
    const button = gisButton;
    if (!gisReady || me || !button) return;
    button.replaceChildren();
    google()!.accounts.id.renderButton(button, {
      theme: 'filled_black',
      size: 'large',
      text: 'signin_with',
      shape: 'pill',
      width: 260,
    });
  });

  const since = $derived.by(() => {
    if (!me) return '';
    return readableDate(me.createdAt);
  });
  const earned = $derived(
    new Map(
      (me?.unlocks ?? []).map((unlock) => [unlock.id, unlock.unlockedAt]),
    ),
  );
  const earnedCount = $derived(me?.unlocks.length ?? 0);
  // Latest first; equal timestamps settle by achievement id.
  const latest = $derived(
    [...(me?.unlocks ?? [])]
      .sort(
        (a, b) =>
          Date.parse(b.unlockedAt) - Date.parse(a.unlockedAt) ||
          a.id.localeCompare(b.id),
      )
      .slice(0, 3),
  );
  const percent = $derived(
    me ? Math.round((earnedCount / ACHIEVEMENTS.length) * 100) : 0,
  );
  const labelOf = (id: AchievementId) =>
    ACHIEVEMENTS.find((entry) => entry.id === id)?.label ?? id;
  const criterionOf = (id: AchievementId) =>
    ACHIEVEMENTS.find((entry) => entry.id === id)?.criterion ?? '';
</script>

<div class="topbar">
  <a class="back" href={import.meta.env.BASE_URL} onclick={back}>
    ◂ Back to game
  </a>
</div>

<div class="shell">
  <aside class="side">
    <div class="card">
      {#if me?.avatarUrl}
        <img
          class="avatar"
          src={me.avatarUrl}
          alt=""
          referrerpolicy="no-referrer"
        />
      {:else}
        <div class="avatar placeholder" aria-hidden="true">
          {me ? me.name.charAt(0).toUpperCase() : '?'}
        </div>
      {/if}
      <p class="who">{me ? me.name : 'Not signed in'}</p>
      {#if me}
        <p class="provider">Signed in with Google</p>
      {/if}
      {#if !clientId}
        <p class="unavailable">Sign-in unavailable</p>
      {:else if me}
        <button
          class="signout"
          type="button"
          onclick={leave}
          disabled={pending}
        >
          Sign out
        </button>
        {#if signOutFailed}
          <p class="failed">Sign-out failed — try again.</p>
        {/if}
      {:else if loaded}
        <div class="gis" bind:this={gisButton}></div>
        {#if gisFailed}
          <p class="failed">Google sign-in couldn't load.</p>
        {:else if exchangeFailed}
          <p class="failed">Sign-in failed — try again.</p>
        {/if}
      {:else}
        <p class="unavailable">Checking sign-in…</p>
      {/if}
      {#if refreshFailed}
        <p class="failed">Couldn't refresh your sign-in — try again.</p>
      {/if}
    </div>
    <nav class="pagenav" aria-label="Profile">
      <a href="#profile" aria-current={view === 'profile' ? 'page' : undefined}>
        Profile
      </a>
      {#if me}
        <a
          href="#achievements"
          aria-current={view === 'achievements' ? 'page' : undefined}
        >
          Achievements
          <span class="navcount">{earnedCount} / {ACHIEVEMENTS.length}</span>
        </a>
      {:else}
        <span class="disabled" aria-disabled="true">Achievements</span>
      {/if}
    </nav>
  </aside>

  <main>
    {#if cheatMode}
      <p class="cheat-banner" role="note">
        Cheat mode is on. Runs begun with cheats on don’t earn achievements.
      </p>
    {/if}
    <h2 class="chrome" bind:this={heading} tabindex="-1">
      <span>{view === 'achievements' ? 'Achievements' : 'Profile'}</span>
      {#if view === 'achievements' && me}
        <small>{earnedCount} of {ACHIEVEMENTS.length} unlocked</small>
      {/if}
    </h2>
    {#if view === 'achievements' && me}
      <section class="achievements" aria-label="Achievements">
        <div class="progress-panel">
          <p class="summary">
            {earnedCount} of {ACHIEVEMENTS.length} earned
          </p>
          <div
            class="progress"
            role="progressbar"
            aria-label="Achievements earned"
            aria-valuemin="0"
            aria-valuemax={ACHIEVEMENTS.length}
            aria-valuenow={earnedCount}
          >
            <span style="width: {percent}%"></span>
          </div>
        </div>
        <ul class="badges">
          {#each ACHIEVEMENTS as entry (entry.id)}
            {@const at = earned.get(entry.id)}
            <li class="badge" class:locked={!at}>
              <img
                src={at ? badgeUrl(entry.id) : lockedBadgeUrl}
                alt=""
                width="96"
                height="96"
              />
              <strong>{entry.label}</strong>
              <span class="criterion">{entry.criterion}</span>
              <span class="status">{at ? readableDate(at) : 'Locked'}</span>
            </li>
          {/each}
        </ul>
      </section>
    {:else if me}
      <section aria-label="Profile">
        <div class="panel">
          <dl class="rows">
            <div class="row">
              <dt>Name</dt>
              <dd>{me.name}</dd>
            </div>
            <div class="row">
              <dt>Signed in with</dt>
              <dd>Google</dd>
            </div>
            <div class="row">
              <dt>Playing since</dt>
              <dd>{since}</dd>
            </div>
          </dl>
        </div>
      </section>
      <section class="achievements" aria-label="Achievements">
        <h3 class="subhead">Achievements</h3>
        <div class="progress-panel">
          <p class="summary">
            {earnedCount} of {ACHIEVEMENTS.length} earned
          </p>
          <div
            class="progress"
            role="progressbar"
            aria-label="Achievements earned"
            aria-valuemin="0"
            aria-valuemax={ACHIEVEMENTS.length}
            aria-valuenow={earnedCount}
          >
            <span style="width: {percent}%"></span>
          </div>
        </div>
        {#if latest.length}
          <ul class="badges latest">
            {#each latest as unlock (unlock.id)}
              <li class="badge">
                <img src={badgeUrl(unlock.id)} alt="" width="96" height="96" />
                <div class="meta">
                  <strong>{labelOf(unlock.id)}</strong>
                  <span class="criterion">{criterionOf(unlock.id)}</span>
                  <span class="status">
                    {readableDate(unlock.unlockedAt)}
                  </span>
                </div>
              </li>
            {/each}
          </ul>
        {:else}
          <p class="empty">
            Win a match or story battle to earn your first achievement.
          </p>
        {/if}
        <a class="see-all" href="#achievements">See all achievements</a>
      </section>
    {:else}
      <section aria-label="Profile">
        {#if clientId}
          <div class="panel">
            <p class="empty">
              Sign in with Google to see your name, sign-in provider and the day
              you started playing.
            </p>
          </div>
        {:else}
          <div class="panel">
            <p class="empty">
              Sign-in unavailable — this deployment has no Google sign-in
              configured.
            </p>
          </div>
        {/if}
      </section>
      <section class="achievements" aria-label="Achievements">
        <h3 class="subhead">
          Achievements
          {#if clientId}<small>sign in to earn</small>{/if}
        </h3>
        <p class="empty">
          {clientId
            ? 'Sign in to start earning achievements.'
            : 'Achievements appear here once sign-in is configured.'}
        </p>
        <ul class="badges locked">
          {#each ACHIEVEMENTS as entry (entry.id)}
            <li class="badge locked">
              <img src={lockedBadgeUrl} alt="" width="96" height="96" />
              <strong>{entry.label}</strong>
              <span class="criterion">{entry.criterion}</span>
              <span class="status">Locked</span>
            </li>
          {/each}
        </ul>
      </section>
    {/if}
  </main>
</div>

<style>
  /* The hash change moves focus here, so it needs a visible ring. */
  h2:focus-visible {
    outline: 3px solid #fff;
    outline-offset: 4px;
  }
  .shell {
    display: grid;
    grid-template-columns: 300px minmax(0, 1fr);
    gap: 32px;
    max-width: 1240px;
    margin: 0 auto;
    padding: 14px 20px 64px;
    align-items: start;
  }

  .side {
    position: sticky;
    top: 12px;
  }
  .card {
    padding: 22px 20px 24px;
    text-align: center;
    background: var(--ink);
    border-top: 5px solid var(--gold);
    clip-path: polygon(0 16px, 16px 0, 100% 0, 100% 100%, 0 100%);
  }
  .avatar {
    width: 96px;
    height: 96px;
    margin: 0 auto;
    border-radius: 50%;
    object-fit: cover;
    background: var(--navy-2);
    image-rendering: auto;
  }
  .placeholder {
    display: grid;
    place-items: center;
    font: italic 900 40px/1 var(--display);
    color: var(--steel);
  }
  .who {
    margin-top: 14px;
    font: italic 900 22px/1.15 var(--display);
    color: #fff;
    overflow-wrap: anywhere;
  }
  .provider {
    margin-top: 6px;
    font-size: 14px;
    font-weight: 600;
    color: var(--muted);
  }
  .unavailable {
    margin-top: 16px;
    font-size: 14px;
    font-weight: 600;
    color: var(--muted);
  }
  .signout {
    margin-top: 16px;
    padding: 9px 26px;
    border: 0;
    cursor: pointer;
    font: 700 14px/1 var(--body);
    color: var(--ink);
    background: linear-gradient(#ffe36a, var(--gold) 50%, var(--ember));
    clip-path: polygon(0 0, 100% 0, calc(100% - 10px) 100%, 0 100%);
  }
  .gis {
    display: grid;
    place-items: center;
    min-height: 40px;
    margin-top: 16px;
  }
  .failed {
    margin-top: 10px;
    font-size: 13px;
    font-weight: 600;
    color: var(--ember);
  }

  .pagenav {
    margin-top: 14px;
    background: var(--ink);
    border-top: 5px solid var(--steel);
    clip-path: polygon(0 0, 100% 0, 100% 100%, 16px 100%, 0 calc(100% - 16px));
  }
  .pagenav a {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 12px 18px;
    font: italic 900 17px/1 var(--display);
    color: var(--muted);
    text-decoration: none;
  }
  .pagenav a[aria-current] {
    padding-left: 13px;
    border-left: 5px solid var(--gold);
    color: var(--gold);
  }
  .navcount {
    font: 700 13px/1 var(--body);
    color: var(--gold);
    white-space: nowrap;
  }
  .pagenav .disabled {
    display: block;
    padding: 12px 18px;
    font: italic 900 17px/1 var(--display);
    color: var(--muted);
    opacity: 0.55;
  }

  .cheat-banner {
    margin-bottom: 18px;
    padding: 10px 16px;
    font-weight: 700;
    color: var(--ink);
    background: var(--gold);
    clip-path: polygon(0 0, 100% 0, calc(100% - 10px) 100%, 0 100%);
  }

  .achievements {
    margin-top: 26px;
  }
  .subhead {
    display: flex;
    align-items: center;
    gap: 14px;
    margin: 0 0 10px;
    font: italic 900 22px/1.1 var(--display);
    color: var(--gold);
  }
  .subhead small {
    margin-left: auto;
    padding: 4px 10px;
    font: 600 14px/1 var(--body);
    color: var(--muted);
    background: var(--ink);
    white-space: nowrap;
  }
  /* The count's steel text needs the dark panel the profile rows already
     use; on the cyan backdrop it is unreadable. */
  .progress-panel {
    padding: 12px 16px 2px;
    border-left: 5px solid var(--steel);
    background: #071733f2;
  }
  .summary {
    font-weight: 700;
    color: var(--steel);
  }
  .progress {
    height: 14px;
    margin: 8px 0 12px;
    background: #071733f2;
    border: 1px solid var(--edge);
    clip-path: polygon(0 0, 100% 0, calc(100% - 6px) 100%, 0 100%);
  }
  .progress span {
    display: block;
    height: 100%;
    background: linear-gradient(#ffe36a, var(--gold) 50%, var(--ember));
  }
  .badges {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
    gap: 12px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  /* The mockup keeps a 4+4+4 grid; auto-fill gave 5 tracks on desktop. */
  @media (min-width: 900px) {
    .badges {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
  }
  .badges.latest {
    /* Two-up when the content column cannot fit three readable cards (the
       900px shell leaves 40px for text at three tracks); three-up above. */
    grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  }
  .badges.latest .badge {
    flex-direction: row;
    align-items: center;
    gap: 12px;
    text-align: left;
  }
  .badges.latest .meta {
    display: grid;
    gap: 3px;
    min-width: 0;
  }
  .badge {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    padding: 14px 10px;
    text-align: center;
    background: var(--ink);
    border-top: 4px solid var(--gold);
  }
  .badge img {
    width: 96px;
    height: 96px;
    max-width: 100%;
    image-rendering: auto;
  }
  .badge strong {
    font: italic 900 16px/1.2 var(--display);
    color: #fff;
    overflow-wrap: anywhere;
  }
  .badge span {
    font-size: 13px;
    font-weight: 600;
    color: var(--muted);
  }
  .badge .criterion {
    font-size: 12px;
    font-weight: 500;
    line-height: 1.35;
    color: #d7e3f1;
  }
  .badge.locked {
    border-top-color: var(--steel);
  }
  .badge.locked img {
    filter: grayscale(1) brightness(0.62);
  }
  .badge.locked strong {
    color: var(--muted);
  }
  .see-all {
    display: inline-block;
    margin-top: 16px;
    padding: 9px 18px;
    font: 700 14px/1 var(--body);
    color: var(--ink);
    background: linear-gradient(#ffe36a, var(--gold) 50%, var(--ember));
    text-decoration: none;
    clip-path: polygon(0 0, 100% 0, calc(100% - 10px) 100%, 0 100%);
  }

  .rows {
    display: grid;
    margin: 0;
    border-left: 5px solid var(--steel);
    background: #071733f2;
  }
  .row {
    display: grid;
    grid-template-columns: 190px minmax(0, 1fr);
    gap: 18px;
    padding: 14px 18px;
    border-bottom: 1px solid var(--edge);
  }
  .row:last-child {
    border-bottom: 0;
  }
  .row:nth-child(even) {
    background: #0d2750f2;
  }
  dt {
    font-weight: 700;
    color: var(--steel);
  }
  dd {
    margin: 0;
    font-size: 16px;
    font-weight: 700;
    color: #fff;
    overflow-wrap: anywhere;
  }
  .empty {
    padding: 18px;
    border-left: 5px solid var(--steel);
    background: #071733f2;
    color: #d7e3f1;
  }

  @media not all and (min-width: 900px) {
    .shell {
      grid-template-columns: minmax(0, 1fr);
      gap: 20px;
    }
    .side {
      position: static;
    }
  }
  @media (max-width: 700px) {
    h2 {
      font-size: 24px;
    }
    .row {
      grid-template-columns: minmax(0, 1fr);
      gap: 2px;
    }
    .badges.latest {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
