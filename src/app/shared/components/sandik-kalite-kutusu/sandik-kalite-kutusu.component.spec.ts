import { TestBed } from '@angular/core/testing';
import { SandikKaliteKutusu } from '../../models/index';
import { SandikKaliteKutusuComponent } from './sandik-kalite-kutusu.component';

describe('Sandık kalite kutusu', () => {
  const ONAYLI: SandikKaliteKutusu = {
    onayli: true, dugme: true, baslik: 'Kontrol edildi', madde: null, duzeltme: null, ipucu: 'Kalite onayı: Ayşe',
  };
  const BEKLEYEN: SandikKaliteKutusu = {
    onayli: false, dugme: true, baslik: 'Kalite kontrol bekliyor', madde: '3/5 madde uygun',
    duzeltme: 'Düzeltme bekliyor', ipucu: 'Ayrıntı',
  };

  function kur(kutu: SandikKaliteKutusu, girdiler: { vurgulu?: boolean; damga?: boolean } = {}) {
    TestBed.configureTestingModule({ imports: [SandikKaliteKutusuComponent] });
    const fixture = TestBed.createComponent(SandikKaliteKutusuComponent);
    fixture.componentRef.setInput('kutu', kutu);
    fixture.componentRef.setInput('vurgulu', girdiler.vurgulu ?? false);
    fixture.componentRef.setInput('damga', girdiler.damga ?? false);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    return { fixture, el, kok: el.querySelector<HTMLElement>('[data-kalite-kutu]')! };
  }

  const metin = (e: Element | null) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim();

  it('onaylı: yeşil "Kontrol edildi", sağda onay simgesi (aria-hidden); düğmede pencere ipucu', () => {
    const { kok } = kur(ONAYLI);
    expect(kok.tagName).toBe('BUTTON');
    expect(kok.classList).toContain('is-onayli');
    expect(kok.hasAttribute('data-kalite-onayli')).toBeTrue();
    expect(kok.getAttribute('aria-haspopup')).toBe('dialog');
    expect(kok.title).toBe('Kalite onayı: Ayşe');
    expect(metin(kok)).toBe('Kontrol edildi');
    const ikon = kok.lastElementChild!;
    expect(ikon.classList).toContain('ri-checkbox-circle-line');
    expect(ikon.getAttribute('aria-hidden')).toBe('true');
  });

  it('bekleyen: solda saat simgesi, başlık ve ikinci satırda madde sayısı ile düzeltme', () => {
    const { kok } = kur(BEKLEYEN, { vurgulu: true });
    expect(kok.classList).not.toContain('is-onayli');
    expect(kok.classList).toContain('is-vurgulu');
    expect(kok.hasAttribute('data-kalite-onayli')).toBeFalse();
    expect(kok.firstElementChild!.classList).toContain('ri-time-line');
    expect(metin(kok.querySelector('.kk-baslik'))).toBe('Kalite kontrol bekliyor');
    expect(metin(kok.querySelector('[data-kalite-madde]'))).toBe('3/5 madde uygun');
    expect(metin(kok.querySelector('[data-kalite-duzeltme]'))).toBe('Düzeltme bekliyor');
    expect(metin(kok.querySelector('.kk-alt'))).toBe('3/5 madde uygun · Düzeltme bekliyor');
  });

  it('düğme değilse düz bilgi: div, pencere ipucu ve vurgu yok, tıklama üst öğeye düşer', () => {
    const { fixture, el, kok } = kur({ ...BEKLEYEN, dugme: false }, { vurgulu: true });
    const acilan: Event[] = [];
    fixture.componentInstance.ac.subscribe(e => acilan.push(e));
    let ust = 0;
    el.addEventListener('click', () => ust++);
    expect(kok.tagName).toBe('DIV');
    expect(kok.getAttribute('aria-haspopup')).toBeNull();
    expect(kok.classList).not.toContain('is-vurgulu');
    kok.click();
    expect(acilan.length).toBe(0);
    expect(ust).toBe(1);
  });

  it('düğme tıklaması ve Enter üst öğeye (karta) düşmez; özgün olay yayılır', () => {
    const { fixture, el, kok } = kur(BEKLEYEN);
    const acilan: Event[] = [];
    fixture.componentInstance.ac.subscribe(e => acilan.push(e));
    let ust = 0;
    el.addEventListener('click', () => ust++);
    el.addEventListener('keydown', () => ust++);
    const tik = new MouseEvent('click', { bubbles: true, cancelable: true });
    kok.dispatchEvent(tik);
    kok.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(acilan).toEqual([tik]);
    expect(tik.defaultPrevented).toBeTrue();
    expect(ust).toBe(0);
  });

  it('damga yalnız onaylı kutuda; kutunun kendi animasyonu bitince bir kez bildirilir', () => {
    const { fixture, kok } = kur(ONAYLI, { damga: true });
    let biten = 0;
    fixture.componentInstance.damgaBitti.subscribe(() => biten++);
    expect(kok.classList).toContain('is-damga');
    kok.querySelector('.kk-ikon')!.dispatchEvent(new AnimationEvent('animationend', { bubbles: true }));
    expect(biten).withContext('içteki simgenin animasyonu sayılmaz').toBe(0);
    kok.dispatchEvent(new AnimationEvent('animationend'));
    expect(biten).toBe(1);

    fixture.componentRef.setInput('kutu', BEKLEYEN);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-kalite-kutu]').classList).not.toContain('is-damga');
  });
});
