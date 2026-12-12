import { DestroyRef, Signal, inject, signal } from '@angular/core';

/**
 * `body.dark-theme` sınıfını izleyen sinyal. Grafik kütüphanesi renkleri CSS değişkeninden okuyamadığından seri
 * renkleri tema değişince bu sinyalle yeniden seçilir. Bileşenin injection bağlamında çağrılır.
 */
export function koyuTemaSinyali(): Signal<boolean> {
  const body = typeof document !== 'undefined' ? document.body : null;
  const koyu = signal(!!body?.classList.contains('dark-theme'));
  if (body && typeof MutationObserver !== 'undefined') {
    const gozlemci = new MutationObserver(() => koyu.set(body.classList.contains('dark-theme')));
    gozlemci.observe(body, { attributes: true, attributeFilter: ['class'] });
    inject(DestroyRef).onDestroy(() => gozlemci.disconnect());
  }
  return koyu.asReadonly();
}
