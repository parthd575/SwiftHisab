import { createApp } from 'vue';
import { VueQueryPlugin } from '@tanstack/vue-query';
import App from './app/App.vue';
import { router } from './app/router.ts';
import { queryClient } from './shared/api/query.ts';
import { lang } from './shared/i18n/index.ts';
import { watchForUpdates } from './shared/lib/updates.ts';
import './shared/styles/app.css';

document.documentElement.lang = lang.value;
createApp(App).use(router).use(VueQueryPlugin, { queryClient }).mount('#app');
watchForUpdates();
