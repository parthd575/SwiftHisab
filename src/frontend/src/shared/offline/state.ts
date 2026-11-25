import { reactive } from 'vue';

/** What the whole app needs to know about the connection. `online` means "the API answered recently", not merely "the radio is on". */
export const net = reactive({
  online: typeof navigator === 'undefined' ? true : navigator.onLine,
  syncing: false,
  lastSyncAt: 0,
});
