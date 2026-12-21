import { mount } from 'svelte';
import App from './App.svelte';
import { initLanguage } from './i18n';
import './arcade.css';
import './style.css';

initLanguage();
mount(App, { target: document.getElementById('app')! });
