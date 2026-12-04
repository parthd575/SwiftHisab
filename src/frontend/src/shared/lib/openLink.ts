import { watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

/** A search result can open a page with one thing already open: /manage/staff?open=<id>, or ?open=new for an empty form. Runs once the page's list has loaded. */
export function useOpenLink(ready: () => boolean, open: (id: string) => void) {
  const route = useRoute(), router = useRouter();
  watch([() => route.query.open, ready], ([id, ok]) => {
    if (typeof id !== 'string' || !ok) return;
    const { open: _, ...query } = route.query;
    void router.replace({ query }).then(() => open(id)); // after the page is on screen: a dialog that starts out open never shows
  }, { immediate: true });
}

/** After a search result opens a page: bring the setting or card with this label into view and mark it for a moment. */
export function spotlight(text: string) {
  const until = performance.now() + 4000;
  const find = () => {
    const main = document.querySelector('main'), walk = main && document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
    while (walk?.nextNode()) {
      const el = walk.currentNode.parentElement;
      if (walk.currentNode.nodeValue?.trim() === text && el?.offsetParent && !el.closest('nav')) return el;
    }
    return null;
  };
  const look = () => {
    const el = find();
    if (!el) { if (performance.now() < until) setTimeout(look, 80); return; }
    el.scrollIntoView({ block: 'center' });
    el.classList.add('spot');
    setTimeout(() => el.classList.remove('spot'), 2400);
  };
  setTimeout(look, 60);
}
