import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TanimPenceresiDirective } from './tanim-penceresi.directive';

/** Arkada bir liste (açan düğme, başka düğme) ve koşullu açılan pencere. */
@Component({
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TanimPenceresiDirective],
  template: `
    <button type="button" id="acan" (click)="acik.set(true)">Aç</button>
    <button type="button" id="arkadaki">Arkadaki</button>
    @if (acik()) {
      <div appTanimPenceresi id="pencere" tabindex="-1" (kapatIstendi)="escSayisi.set(escSayisi() + 1)">
        <button type="button" id="ilk">İlk</button>
        <input id="orta" />
        <button type="submit" tabindex="-1" id="gizli">Gizli gönder</button>
        <button type="button" id="kapali" disabled>Kapalı</button>
        <button type="button" id="son">Son</button>
      </div>
    }
  `,
})
class PencereHost {
  readonly acik = signal(false);
  readonly escSayisi = signal(0);
}

describe('TanimPenceresiDirective', () => {
  let fixture: ComponentFixture<PencereHost>;

  const oge = (id: string) => (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`#${id}`)!;
  /** Tuşa basar; olay varsayılanı engellendiyse (odak direktifçe taşındıysa) true döner. */
  const tus = (key: string, shiftKey = false): boolean => {
    const olay = new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true });
    (document.activeElement ?? document.body).dispatchEvent(olay);
    return olay.defaultPrevented;
  };

  /** Pencereyi "Aç" düğmesine odaklanıp tıklayarak açar (gerçek kullanımdaki gibi açan öğe odaktadır). */
  function ac(): void {
    TestBed.configureTestingModule({ imports: [PencereHost] });
    fixture = TestBed.createComponent(PencereHost);
    fixture.detectChanges();
    oge('acan').focus();
    oge('acan').click();
    fixture.detectChanges();
  }

  it('Tab son etkin öğeden ilk öğeye, Shift+Tab ilk öğeden son öğeye döner; aradaki geçişe karışmaz', () => {
    ac();
    oge('son').focus();
    expect(tus('Tab')).toBeTrue();
    expect(document.activeElement).toBe(oge('ilk'));

    expect(tus('Tab', true)).toBeTrue();
    expect(document.activeElement).withContext('kapalı ve tabindex=-1 öğeler sıraya girmez').toBe(oge('son'));

    oge('orta').focus();
    expect(tus('Tab')).withContext('pencere içindeki olağan geçiş tarayıcıya bırakılır').toBeFalse();
    expect(document.activeElement).toBe(oge('orta'));
  });

  it('odak pencerenin dışındayken (arkadaki düğme, gövde) Tab odağı pencereye çeker; arkadaki öğeye geçilemez', () => {
    ac();
    oge('arkadaki').focus();
    expect(tus('Tab')).toBeTrue();
    expect(document.activeElement).toBe(oge('ilk'));

    oge('arkadaki').focus();
    expect(tus('Tab', true)).toBeTrue();
    expect(document.activeElement).toBe(oge('son'));

    (document.activeElement as HTMLElement).blur();
    expect(tus('Tab')).toBeTrue();
    expect(document.activeElement).toBe(oge('ilk'));
  });

  it('odak pencere kabuğundayken Shift+Tab son öğeye gider', () => {
    ac();
    oge('pencere').focus();
    expect(tus('Tab', true)).toBeTrue();
    expect(document.activeElement).toBe(oge('son'));
  });

  it('Esc, odak pencerenin dışında olsa da kapatma isteğini bildirir', () => {
    ac();
    oge('orta').focus();
    tus('Escape');
    oge('arkadaki').focus();
    tus('Escape');
    expect(fixture.componentInstance.escSayisi()).toBe(2);
  });

  it('pencere kaldırılınca odak onu açan öğeye geri döner', () => {
    ac();
    oge('orta').focus();
    fixture.componentInstance.acik.set(false);
    fixture.detectChanges();
    expect(document.activeElement).toBe(oge('acan'));
  });

  it('açan öğe "İşlemler" menüsünün gizlenen öğesiyse odak satırın menü düğmesine döner', () => {
    TestBed.configureTestingModule({ imports: [PencereHost] });
    fixture = TestBed.createComponent(PencereHost);
    fixture.detectChanges();
    // Menü: tetikleyici + (tıklanınca gizlenen) panel içindeki işlem düğmesi.
    const menu = document.createElement('app-islemler-menusu');
    menu.innerHTML = '<button type="button" class="islemler-tetik">İşlemler</button><div><button type="button" id="islem">Düzenle</button></div>';
    (fixture.nativeElement as HTMLElement).appendChild(menu);
    const islem = menu.querySelector<HTMLElement>('#islem')!;
    islem.focus();
    fixture.componentInstance.acik.set(true);
    fixture.detectChanges();
    (islem.parentElement as HTMLElement).style.display = 'none';
    oge('orta').focus();

    fixture.componentInstance.acik.set(false);
    fixture.detectChanges();
    expect(document.activeElement).toBe(menu.querySelector('.islemler-tetik'));
  });

  it('odak üstte açılan başka bir modal pencerede (ConfirmService) iken Tab ve Esc o pencereye bırakılır', () => {
    ac();
    const onay = document.createElement('div');
    onay.setAttribute('aria-modal', 'true');
    const dugme = document.createElement('button');
    onay.appendChild(dugme);
    document.body.appendChild(onay);
    try {
      dugme.focus();
      expect(tus('Tab')).withContext('odak onay penceresinde kalır').toBeFalse();
      expect(document.activeElement).toBe(dugme);
      tus('Escape');
      expect(fixture.componentInstance.escSayisi()).withContext('Esc onay penceresinindir').toBe(0);
      oge('son').focus();
      tus('Escape');
      expect(fixture.componentInstance.escSayisi()).withContext('odak geri dönünce pencere Esc alır').toBe(1);
    } finally {
      onay.remove();
    }
  });

  it('pencere kaldırıldıktan sonra tuşlar dinlenmez', () => {
    ac();
    fixture.componentInstance.acik.set(false);
    fixture.detectChanges();
    oge('arkadaki').focus();
    expect(tus('Tab')).toBeFalse();
    tus('Escape');
    expect(fixture.componentInstance.escSayisi()).toBe(0);
  });
});
