import { mount } from 'svelte';
import { initLanguage, language } from '../i18n';
import { loadGuideText } from './guideText';
import './page.css';
import { installBackdrop } from './page';
import Instructions from './Instructions.svelte';

initLanguage();
installBackdrop();
// The chosen language's text first, so a 日本語 or 繁中 page never opens with the
// English guide and then swaps.
const lang = language();
mount(Instructions, {
  target: document.getElementById('app')!,
  props: { preloaded: { [lang]: await loadGuideText(lang) } },
});
