import { mount } from 'svelte';
import { initLanguage } from '../i18n';
import '../instructions/page.css';
import { installBackdrop } from '../instructions/page';
import Profile from './Profile.svelte';

initLanguage();
installBackdrop();
mount(Profile, { target: document.getElementById('app')! });
