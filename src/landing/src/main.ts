import { createApp, createSSRApp } from 'vue';
import App from './App.vue';
import '@fontsource-variable/anek-latin/standard.css';
import '@fontsource-variable/instrument-sans/wght.css';
import './styles/app.css';

const el = document.getElementById('app')!;
// The built page is pre-rendered, so hydrate it; the dev server starts from an empty shell.
(el.firstElementChild ? createSSRApp(App) : createApp(App)).mount(el);
