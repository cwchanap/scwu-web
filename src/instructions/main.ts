import { mount } from 'svelte';
import { initLanguage } from '../i18n';
import './page.css';
import { installBackdrop } from './page';
import Instructions from './Instructions.svelte';

initLanguage();
installBackdrop();
mount(Instructions, { target: document.getElementById('app')! });
