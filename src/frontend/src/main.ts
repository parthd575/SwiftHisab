import { createApp } from 'vue';
import { VueQueryPlugin } from '@tanstack/vue-query';
import App from './app/App.vue';
import { router } from './app/router.ts';
import { queryClient } from './shared/api/query.ts';
import { lang } from './shared/i18n/index.ts';
import { restoreCache, startPersisting } from './shared/offline/persist.ts';
import { startSync } from './shared/offline/sync.ts';
import { watchForUpdates } from './shared/lib/updates.ts';
import { refreshMe } from './features/auth/api.ts';
import './shared/styles/app.css';

document.documentElement.lang = lang.value;
await restoreCache(queryClient); // saved data first, so an offline reload is never an empty screen
createApp(App).use(router).use(VueQueryPlugin, { queryClient }).mount('#app');
watchForUpdates();
startPersisting(queryClient);
void startSync(queryClient);
void refreshMe();
