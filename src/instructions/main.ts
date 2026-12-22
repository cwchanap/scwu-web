import { mount } from 'svelte';
import { initLanguage, language } from '../i18n';
import { preloadGuideText } from './guideText';
import './page.css';
import { installBackdrop } from './page';
import Instructions from './Instructions.svelte';

initLanguage();
installBackdrop();
mount(Instructions, {
  target: document.getElementById('app')!,
  props: { preloaded: await preloadGuideText(language()) },
});
