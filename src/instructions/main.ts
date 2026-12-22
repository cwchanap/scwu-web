import { mount } from 'svelte';
import { initLanguage, language } from '../i18n';
import { loadGuideText } from './guideText';
import './page.css';
import { installBackdrop } from './page';
import Instructions from './Instructions.svelte';

initLanguage();
installBackdrop();
// The chosen language's text first, so a 日本語 or 繁中 page never opens with the
// English guide and then swaps. A stalled download must not hold back the page,
// though: after 3 s it opens in English and the component swaps the text in.
const lang = language();
const text = await Promise.race([
  loadGuideText(lang),
  new Promise<undefined>((resolve) => setTimeout(resolve, 3000)),
]);
mount(Instructions, {
  target: document.getElementById('app')!,
  props: { preloaded: { [lang]: text } },
});
