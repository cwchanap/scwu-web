<script lang="ts">
  // The guide and profile pages' language picker (HPA-901): one button per
  // language in the top bar, the current one in gold. A pick applies at once
  // and is saved for every page (chooseLanguage).
  import { chooseLanguage, language, LANGUAGES, t } from './index';
</script>

<div class="langpick" role="group" aria-label={t('match.language')}>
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
  {#each LANGUAGES as { id, name, short } (id)}
    <button
      type="button"
      lang={id}
      aria-label={name}
      aria-pressed={language() === id}
      onclick={() => chooseLanguage(id)}
    >
      {short}
    </button>
  {/each}
</div>

<style>
  .langpick {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .globe {
    width: 15px;
    height: 15px;
    margin-right: 4px;
    color: var(--ink);
  }
  /* The Back link's clipped ink shape (arcade.css .back). */
  button {
    padding: 7px 16px 7px 12px;
    font: 700 14px/1 var(--body);
    color: var(--text);
    background: var(--ink);
    border: 0;
    cursor: pointer;
    clip-path: polygon(0 0, 100% 0, calc(100% - 9px) 100%, 0 100%);
  }
  button[aria-pressed='true'] {
    color: var(--ink);
    background: var(--gold);
  }
  button:not([aria-pressed='true']):hover {
    color: var(--gold);
  }
</style>
