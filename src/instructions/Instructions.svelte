<script lang="ts">
  import { untrack } from 'svelte';
  import { ASSET_BASE } from '../game/assetBase';
  import type { Who } from '../game/characters';
  import { cellOf, GRID, tileOrigin } from '../game/grid';
  import LanguagePicker from '../i18n/LanguagePicker.svelte';
  import { language, t, type Language } from '../i18n';
  import { ROSTER } from './fighters';
  import { guideIn, loadGuideText, type GuideText } from './guideText';
  import { GUIDES_DATA, SHARED, STOCKS } from './moves';
  import { back } from './page';

  const byId: Map<string, (typeof ROSTER)[number]> = new Map(
    ROSTER.map((entry) => [entry.id, entry]),
  );
  const nameOf = (id: Who) => byId.get(id)?.name ?? id;

  // CSS url()s cannot read ASSET_BASE, so the stylesheet takes them as properties.
  const root = document.documentElement.style;
  root.setProperty('--face-sheet', `url(${ASSET_BASE}select/13.png)`);
  // A cell's second form's face, at the cell's own place (grid.ts, HPA-1082).
  root.setProperty('--form-sheet', `url(${ASSET_BASE}select/8000.png)`);
  root.setProperty('--gauge-art', `url(${ASSET_BASE}ui/27.png)`);

  // Hash routing: #<id> picks the fighter; only that page renders.
  let picked = $state(location.hash.slice(1));
  const current = $derived(
    byId.has(picked) && Object.hasOwn(GUIDES_DATA, picked)
      ? (picked as Who)
      : 'ryuko',
  );
  const guide = $derived(GUIDES_DATA[current]);

  // Roster: the select grid's own faces, positioned on its sheets. A two-form
  // cell is one link: the form whose page is open, else its base.
  const faces = $derived(
    GRID.flatMap((cell, index) => {
      if (!cell) return [];
      const form = cell.form === current;
      const id = form ? current : cell.base;
      const [x, y] = tileOrigin(index);
      return [{ index, id, name: nameOf(id), x, y, form, two: !!cell.form }];
    }),
  );
  // The two forms of the open page's cell, where it has two.
  const forms = $derived.by(() => {
    const cell = GRID[cellOf(current)];
    return cell?.form ? [cell.base, cell.form] : null;
  });

  // The guide's text in the chosen language, kept under its language as it
  // arrives, so a slow load never replaces a newer pick. English until then;
  // main.ts hands over the text of the language the page opens in.
  const {
    preloaded = {},
  }: { preloaded?: Partial<Record<Language, GuideText>> } = $props();
  let texts = $state.raw(untrack(() => preloaded));
  $effect(() => {
    const lang = language();
    if (lang === 'en' || untrack(() => texts[lang])) return;
    loadGuideText(lang).then((text) => {
      if (text) texts = { ...texts, [lang]: text };
    });
  });
  const shown = $derived(guideIn(texts[language()], current, guide, SHARED));

  $effect(() => {
    const onHash = () => {
      picked = location.hash.slice(1);
      // On narrow screens the pick leaves the folded roster open over the page.
      if (!wide.matches) open = false;
      scrollTo(0, 0);
    };
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  });

  // Hover name under the grid; back to the current fighter on leave.
  let hovered = $state<string | null>(null);
  const pick = $derived(hovered ?? nameOf(current));
  const show = (e: Event) => {
    const a = e.type === 'focusout' ? null : (e.target as Element).closest('a');
    hovered = a ? a.getAttribute('aria-label') : null;
  };

  // Folded on narrow screens, open beside the content on wide ones.
  const wide = matchMedia('(min-width: 900px)');
  let open = $state(wide.matches);
  $effect(() => {
    const widen = () => {
      if (wide.matches) open = true;
    };
    wide.addEventListener('change', widen);
    return () => wide.removeEventListener('change', widen);
  });

  // Stocks on the fighter's power gauge (moves.ts STOCKS; three for most).
  const cap = $derived(STOCKS[current] ?? 3);
  const slots = $derived([...Array(cap).keys()]);
  const stocks = (count: number) =>
    t(count > 1 ? 'guide.stocks' : 'guide.stock', { count });
  const pipText = (cost: number) =>
    cost === 0.5 ? t('guide.halfStock') : stocks(cost);
  const pipLabel = (cost: number) =>
    cost === 0.5
      ? t('guide.halfStockLabel')
      : t('guide.stockOf', { cost, cap });
  const halfStock = (cost: number) => cost !== Math.floor(cost);
  // At 18 px a pip, six fill the cost column.
  const pipWidth = $derived(
    Math.min(18, Math.floor((104 - 3 * (cap - 1)) / cap)),
  );
</script>

<svelte:head><title>{t('guide.title')}</title></svelte:head>

<div class="topbar">
  <a class="back" href={import.meta.env.BASE_URL} onclick={back}>
    {t('page.back')}
  </a>
  <LanguagePicker />
</div>

<div class="shell">
  <details class="roster" bind:open>
    <summary>{t('guide.fighter', { name: nameOf(current) })}</summary>
    <!-- The art's own title, English in every language; the nav below is
         labelled in the page's language. -->
    <img
      class="title"
      src="{ASSET_BASE}select/2.png"
      alt=""
      width="256"
      height="37"
    />
    <nav
      class="faces"
      aria-label={t('guide.fighters')}
      onpointerover={show}
      onfocusin={show}
      onpointerleave={show}
      onfocusout={show}
    >
      <div class="faces-scale">
        {#each faces as face (face.index)}
          <a
            href={'#' + face.id}
            aria-label={face.name}
            aria-current={face.id === current ? 'page' : null}
            style="--x: {face.x}; --y: {face.y}"
            style:--face-sheet={face.form ? 'var(--form-sheet)' : null}
          ></a>
          {#if face.two}
            <svg
              class="two"
              viewBox="0 0 20 20"
              aria-hidden="true"
              style="--x: {face.x}; --y: {face.y}"
            >
              <circle cx="10" cy="10" r="8" />
              <path
                d="M6 7.5h7.5M11 5l2.7 2.5L11 10M14 12.5H6.5M9 10l-2.7 2.5L9 15"
              />
            </svg>
          {/if}
        {/each}
      </div>
    </nav>
    <p class="pick" aria-hidden="true">{pick}</p>
  </details>

  <main>
    <header class="hero">
      <img class="hero-art" src={ASSET_BASE + guide.art} alt="" />
      <div class="hero-body">
        <div>
          <div class="name-row">
            <h1>
              {#if guide.nameplate}
                <img
                  src={ASSET_BASE + guide.nameplate}
                  width="85"
                  height="26"
                  alt={nameOf(current)}
                />
              {:else}
                <span class="name-text">{nameOf(current)}</span>
              {/if}
            </h1>
            {#if guide.ex}<span class="ex-mode">{t('guide.exMode')}</span>{/if}
          </div>
          {#if forms}
            <nav class="forms" aria-label={t('guide.form')}>
              <span aria-hidden="true">{t('guide.form')}</span>
              {#each forms as id (id)}
                <a
                  href={'#' + id}
                  aria-current={id === current ? 'page' : null}
                >
                  {nameOf(id)}
                </a>
              {/each}
            </nav>
          {/if}
        </div>
        <div>
          <p class="role">{shown.role}</p>
          <p class="tag">{shown.tag}</p>
        </div>
      </div>
    </header>

    <p class="motion-note">{t('guide.motionNote')}</p>

    {#each shown.sections as section (section.key)}
      <section>
        <h2 class="chrome">
          <span>{section.title}</span>
          {#if section.note && !section.cost}<small>{section.note}</small>{/if}
        </h2>
        <div class="panel">
          <table class="moves">
            <thead class="sr-only">
              <tr>
                <th>{t('guide.columns.move')}</th>
                <th>{t('guide.columns.input')}</th>
                {#if section.cost}<th>{t('guide.columns.cost')}</th>{/if}
                <th>{t('guide.columns.description')}</th>
              </tr>
            </thead>
            <tbody>
              {#each section.rows as row (row.key)}
                <tr>
                  <td class="name">
                    <!-- eslint-disable-next-line svelte/no-at-html-tags -->
                    {@html row.name}
                  </td>
                  <td class="input">
                    <!-- eslint-disable-next-line svelte/no-at-html-tags -->
                    {@html row.input}
                  </td>
                  {#if section.cost}
                    <td class="cost">
                      {#if row.cost > 0}
                        <div
                          class="pips"
                          role="img"
                          aria-label={pipLabel(row.cost)}
                          style="--pw: {pipWidth}px"
                        >
                          {#each slots as i (i)}
                            <i
                              class:on={i < Math.floor(row.cost)}
                              class:half={halfStock(row.cost) &&
                                i === Math.floor(row.cost)}
                            ></i>
                          {/each}
                        </div>
                        <span>{pipText(row.cost)}</span>
                      {/if}
                    </td>
                  {/if}
                  <td class="desc">
                    {#if row.damage}
                      <b class="damage">{t('guide.damage')} {row.damage}</b>
                    {/if}
                    <!-- eslint-disable-next-line svelte/no-at-html-tags -->
                    {@html row.desc}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        {#if section.cost && section.note}
          <aside class="gauge-note">
            <div
              class="gauge"
              role="img"
              aria-label={t('guide.gauge', { stocks: stocks(cap) })}
            >
              {#each slots.slice(1) as i (i)}
                <i style="left: {(i / cap) * 100}%"></i>
              {/each}
            </div>
            <p>{section.note}</p>
          </aside>
        {/if}
      </section>
    {/each}

    <p class="footnote">{t('guide.footnote')}</p>
  </main>
</div>

<style>
  :global(:root) {
    /* Face-tile scale: the source sheet is 206 x 417. */
    --s: 1.25;
  }
  @media (min-height: 860px) {
    :global(:root) {
      --s: 1.5;
    }
  }

  .shell {
    display: grid;
    grid-template-columns: calc(206px * var(--s) + 32px) minmax(0, 1fr);
    gap: 32px;
    max-width: 1240px;
    margin: 0 auto;
    padding: 14px 20px 64px;
    align-items: start;
  }

  /* ---- Roster: the select screen's own face grid ---- */
  .roster {
    position: sticky;
    top: 12px;
    padding: 16px 16px 14px;
    background: var(--ink);
    clip-path: polygon(0 16px, 16px 0, 100% 0, 100% 100%, 0 100%);
    border-top: 5px solid var(--gold);
  }
  .roster summary {
    list-style: none;
    cursor: pointer;
  }
  .roster summary::-webkit-details-marker {
    display: none;
  }
  @media (min-width: 900px) {
    .roster {
      /* Sticky and taller than the window: let it scroll so the bottom
         row stays reachable. */
      max-height: calc(100vh - 24px);
      overflow-y: auto;
    }
    .roster summary {
      display: none;
    }
  }
  .roster .title {
    display: block;
    width: 256px;
    max-width: 100%;
    margin: 0 auto 12px;
  }
  .faces {
    position: relative;
    width: calc(206px * var(--s));
    height: calc(417px * var(--s));
    margin: 0 auto;
  }
  /* The grid renders at 1:1 integer sheet coordinates; the scale transform
     magnifies it as a whole, so no tile ever samples the sheet at a
     fractional texel. */
  .faces-scale {
    position: absolute;
    top: 0;
    left: 0;
    width: 206px;
    height: 417px;
    transform: scale(var(--s));
    transform-origin: top left;
    isolation: isolate;
  }
  .faces a {
    position: absolute;
    left: calc(var(--x) * 1px);
    top: calc(var(--y) * 1px);
    width: 24px;
    height: 60px;
    background: var(--face-sheet) calc(var(--x) * -1px) calc(var(--y) * -1px) /
      206px 417px no-repeat;
    image-rendering: pixelated;
    filter: brightness(0.74) saturate(0.85);
    transition:
      filter 0.12s,
      transform 0.12s;
  }
  .faces a:hover,
  .faces a:focus-visible {
    filter: none;
    transform: translateY(-3px);
  }
  /* The current fighter: a gold silhouette of the tile glows behind it. The
     hover lift's transform makes the tile a stacking context, where a
     z-index: -1 child would paint over its own background — so the face
     moves to an ::after above the ::before glow. */
  .faces a[aria-current] {
    filter: none;
    background: none;
  }
  .faces a[aria-current]::after {
    content: '';
    position: absolute;
    inset: 0;
    background: var(--face-sheet) calc(var(--x) * -1px) calc(var(--y) * -1px) /
      206px 417px no-repeat;
  }
  .faces a[aria-current]::before {
    content: '';
    position: absolute;
    inset: 0;
    z-index: -1;
    background: linear-gradient(var(--gold), var(--ember));
    transform: scale(1.42);
    -webkit-mask: var(--face-sheet) calc(var(--x) * -1px)
      calc(var(--y) * -1px) / 206px 417px no-repeat;
    mask: var(--face-sheet) calc(var(--x) * -1px) calc(var(--y) * -1px) / 206px
      417px no-repeat;
    animation: cursor 1s steps(2) infinite;
  }
  @keyframes cursor {
    50% {
      opacity: 0.4;
    }
  }
  /* The gold tab of a two-form cell, at its foot, over the tile. */
  .two {
    position: absolute;
    left: calc(var(--x) * 1px + 12px);
    top: calc(var(--y) * 1px + 46px);
    width: 13px;
    height: 13px;
    overflow: visible;
    pointer-events: none;
  }
  .two circle {
    fill: var(--gold);
    stroke: #0b1730;
    stroke-width: 2;
  }
  .two path {
    fill: none;
    stroke: #0b1730;
    stroke-width: 1.6;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .pick {
    margin-top: 12px;
    font: italic 900 20px/1 var(--display);
    text-align: center;
    color: #fff;
    min-height: 20px;
  }

  /* ---- Hero ---- */
  .hero {
    position: relative;
    display: grid;
    grid-template-columns: 195px minmax(0, 1fr);
    gap: 0 32px;
    align-items: end;
    min-height: 447px;
    padding: 0 36px 0 24px;
  }
  /* The steel slab sits low so the portrait breaks out of its top edge. */
  .hero::before {
    content: '';
    position: absolute;
    inset: auto 0 0 0;
    height: 196px;
    background:
      repeating-linear-gradient(90deg, #ffffff14 0 1px, transparent 1px 3px),
      linear-gradient(165deg, #c4d3e6 0%, #94abc8 52%, #7088ab 100%);
    clip-path: polygon(
      26px 0,
      100% 0,
      100% 38%,
      calc(100% - 30px) 50%,
      100% 62%,
      100% 100%,
      0 100%,
      0 26px
    );
  }
  /* Rivets, as on the game's own panel. */
  .hero::after {
    content: '';
    position: absolute;
    right: 40px;
    bottom: 156px;
    width: 11px;
    height: 11px;
    border-radius: 50%;
    background: radial-gradient(circle at 35% 35%, #ffc15a, #e0700a);
    box-shadow:
      -15px 5px 0 #e0700a,
      -4px 17px 0 #e0700a;
  }
  .hero-art {
    position: relative;
    display: block;
    width: auto;
    height: auto;
    max-width: 100%;
    max-height: 447px;
    animation: step-in 0.5s cubic-bezier(0.2, 0.9, 0.3, 1) both;
  }
  @keyframes step-in {
    from {
      opacity: 0;
      transform: translateX(-28px);
    }
  }
  .hero-body {
    position: relative;
    align-self: stretch;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 18px 0 26px;
  }
  .name-row {
    display: flex;
    align-items: center;
    gap: 18px;
    flex-wrap: wrap;
  }
  /* The heading is a flex item; without min-width: 0 its automatic
     minimum keeps the banner's full scaled width and defeats the img clamp. */
  .name-row h1 {
    min-width: 0;
    max-width: 100%;
  }
  .name-row img {
    height: 78px;
    width: auto;
    max-width: 100%;
    object-fit: contain;
    filter: drop-shadow(0 4px 0 #02020a88);
  }
  /* No nameplate art: the display name drawn in its place. */
  .name-text {
    font: italic 900 44px/1.1 var(--display);
    color: var(--ink);
  }
  .ex-mode {
    padding: 5px 16px 5px 14px;
    font: italic 900 15px/1 var(--display);
    color: var(--gold);
    background: linear-gradient(#c01818, #7a0000);
    clip-path: polygon(0 0, 100% 0, calc(100% - 9px) 100%, 0 100%);
  }
  /* A two-form page's switch, under the name lettering. */
  .forms {
    margin-top: 10px;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    font: italic 900 18px/1.2 var(--display);
    letter-spacing: 0.5px;
  }
  .forms span {
    padding: 2px 8px;
    border-radius: 4px;
    font-size: 13px;
    text-transform: uppercase;
    color: #0b1730;
    background: #fff;
  }
  .forms a {
    padding: 3px 14px;
    border: 2px solid #fff;
    border-radius: 16px;
    color: #fff;
    background: #061026bf;
    text-decoration: none;
  }
  .forms a[aria-current] {
    color: #0b1730;
    border-color: var(--gold);
    background: var(--gold);
  }
  .role {
    font: italic 900 28px/1.1 var(--display);
    color: var(--ink);
  }
  .motion-note {
    margin-top: 10px;
    font-size: 13px;
    color: var(--muted);
  }
  .tag {
    margin-top: 8px;
    max-width: 50ch;
    font-size: 19px;
    line-height: 1.4;
    font-weight: 600;
    color: #061530;
  }

  /* ---- Sections ---- */
  section {
    margin-top: 34px;
  }

  .moves {
    width: 100%;
    border-collapse: separate;
    border-spacing: 0 3px;
  }
  .moves td {
    padding: 12px 16px;
    vertical-align: top;
    background: #071733f2;
    border-block: 1px solid var(--edge);
  }
  .moves tr:nth-child(even) td {
    background: #0d2750f2;
  }
  .moves td:first-child {
    border-left: 5px solid var(--steel);
    padding-left: 14px;
  }
  .moves tr:hover td:first-child {
    border-left-color: var(--gold);
  }
  .name {
    width: 190px;
    font-size: 16px;
    font-weight: 700;
    color: #fff;
  }
  .moves .name :global(em) {
    font-style: normal;
    font-weight: 600;
    color: var(--cyan-hi);
  }
  .input {
    width: 205px;
    white-space: nowrap;
  }
  .desc {
    font-size: 15px;
    line-height: 1.45;
    color: #d7e3f1;
  }
  .damage {
    display: block;
    font-variant-numeric: tabular-nums;
  }
  .moves .desc :global(b) {
    color: var(--gold);
  }

  /* kbd, motions and separators ride in through {@html}, so they anchor
     inside the table instead of Svelte's scope class. */
  .moves :global(kbd) {
    display: inline-grid;
    place-items: center;
    min-width: 27px;
    height: 27px;
    padding: 0 7px;
    margin: 1px 2px 3px 0;
    font: 700 14px/1 var(--body);
    color: var(--ink);
    background: linear-gradient(#f7faff, #c5d5e8);
    border-radius: 5px;
    box-shadow:
      0 2px 0 #4f6a90,
      0 3px 0 #02020a99;
  }
  .moves :global(.motion) {
    font: 700 18px/1 var(--body);
    letter-spacing: 2px;
    color: var(--gold);
  }
  .moves :global(.sep) {
    padding: 0 3px;
    color: var(--muted);
    font-weight: 600;
  }

  /* Cost: stocks on the power gauge, three to a bar. */
  .cost {
    width: 112px;
  }
  .pips {
    display: flex;
    gap: 3px;
    margin-bottom: 3px;
  }
  .pips i {
    width: var(--pw, 18px);
    height: 14px;
    background: #2a4d85;
    clip-path: polygon(24% 0, 100% 0, 76% 100%, 0 100%);
  }
  .pips .on {
    background: linear-gradient(#ffe36a, var(--gold) 50%, var(--ember));
  }
  .pips .half {
    background: linear-gradient(90deg, #ffcb00 0 50%, #2a4d85 50% 100%);
  }
  .cost span {
    font-size: 13px;
    font-weight: 600;
    color: var(--muted);
  }

  /* ---- Power gauge note ---- */
  .gauge-note {
    margin-top: 12px;
    padding: 14px 18px 16px;
    background: #071733f2;
    border-left: 5px solid var(--steel);
  }
  .gauge {
    position: relative;
    height: 21px;
    margin-bottom: 12px;
    background: var(--gauge-art) 0 0 / 100% 100% no-repeat;
    image-rendering: pixelated;
    clip-path: polygon(0 0, 100% 0, calc(100% - 8px) 100%, 0 100%);
  }
  .gauge i {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 4px;
    margin-left: -2px;
    background: var(--ink);
  }
  .gauge-note p {
    max-width: 70ch;
    color: #d7e3f1;
  }

  .footnote {
    display: inline-block;
    margin-top: 30px;
    padding: 5px 12px;
    font-size: 12px;
    color: var(--muted);
    background: #02020acc;
  }

  /* ---- Narrow screens: the roster folds away, rows stack ---- */
  /* not (min-width) so a fractional width like 899.5px can't fall between. */
  @media not all and (min-width: 900px) {
    .shell {
      grid-template-columns: minmax(0, 1fr);
      gap: 20px;
    }
    .roster {
      position: static;
    }
    .roster summary {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font: italic 900 18px/1 var(--display);
      color: var(--gold);
      padding-bottom: 4px;
    }
    .roster summary::after {
      content: '▾';
    }
    .roster[open] summary::after {
      content: '▴';
    }
    .roster .title {
      display: none;
    }
    :global(:root) {
      --s: 1.2;
    }
  }
  @media (max-width: 700px) {
    .hero {
      grid-template-columns: 1fr;
      min-height: 0;
      padding: 0 18px;
    }
    .hero::before {
      height: calc(100% - 150px);
    }
    .hero::after {
      display: none;
    }
    .hero-art {
      margin: 0 auto -8px;
    }
    .hero-body {
      padding-top: 10px;
    }
    .moves,
    .moves tbody,
    .moves tr,
    .moves td {
      display: block;
      width: 100%;
    }
    .moves tr {
      margin-bottom: 3px;
    }
    .moves td {
      border-block: 0;
      padding: 4px 14px;
    }
    .moves td:first-child {
      padding-top: 12px;
    }
    .moves tr td:last-child {
      padding-bottom: 12px;
    }
    .name,
    .input,
    .cost {
      width: auto;
    }
    .input {
      white-space: normal;
    }
    h2 {
      font-size: 24px;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .hero-art,
    .faces a[aria-current]::before {
      animation: none;
    }
    .faces a {
      transition: none;
    }
  }
</style>
