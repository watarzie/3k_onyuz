import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ConfirmService } from '../../../core/services/confirm.service';
import { TanimPenceresiDirective } from '../../directives/tanim-penceresi.directive';
import { ConfirmModalComponent } from './confirm-modal.component';

/** Arkada açan düğme ve (isteğe bağlı) klavye davranışlı bir pencere; üstte ortak onay penceresi. */
@Component({
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ConfirmModalComponent, TanimPenceresiDirective],
  template: `
    <button type="button" id="acan">Aç</button>
    @if (arkaPencere()) {
      <div appTanimPenceresi id="arka" role="dialog" aria-modal="true" tabindex="-1"
        (kapatIstendi)="arkaEsc.set(arkaEsc() + 1)">
        <button type="button" id="arka-dugme">Arka düğme</button>
      </div>
    }
    <app-confirm-modal />
  `,
})
class OnayHost {
  readonly arkaPencere = signal(false);
  readonly arkaEsc = signal(0);
}

describe('ConfirmModalComponent (klavye ve odak)', () => {
  let fixture: ComponentFixture<OnayHost>;
  let servis: ConfirmService;

  const oge = <T extends HTMLElement = HTMLElement>(secici: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(secici);
  /** Odaktaki öğeye tuş basar; olay varsayılanı engellendiyse true döner. */
  const tus = (key: string, shiftKey = false): boolean => {
    const olay = new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true });
    (document.activeElement ?? document.body).dispatchEvent(olay);
    return olay.defaultPrevented;
  };
  /** Değişiklik algılama + render sonrası kancalar (afterNextRender). */
  const ciz = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
  };

  function kur(arkaPencere = false): void {
    TestBed.configureTestingModule({ imports: [OnayHost] });
    servis = TestBed.inject(ConfirmService);
    fixture = TestBed.createComponent(OnayHost);
    fixture.componentInstance.arkaPencere.set(arkaPencere);
    fixture.detectChanges();
    (oge(arkaPencere ? '#arka-dugme' : '#acan') as HTMLElement).focus();
  }

  afterEach(() => {
    if (servis?.visible()) servis.cancel();
  });

  it('gerekçeli pencerede odak gerekçe alanına gelir; kapanınca açan öğeye döner', async () => {
    kur();
    const sonuc = servis.askWithReason({ message: 'Kaldırılsın mı?', reason: { label: 'Gerekçe' } });
    await ciz();

    expect(document.activeElement).toBe(oge('.confirm-reason textarea'));

    servis.reasonValue.set('Yanlış');
    oge<HTMLButtonElement>('.btn-confirm')!.click();
    await ciz();

    expect(await sonuc).toBe('Yanlış');
    expect(oge('.confirm-modal')).toBeNull();
    expect(document.activeElement).toBe(oge('#acan'));
  });

  it('gerekçe alanı başlangıç metniyle ve verilen karakter sınırıyla açılır (varsayılan 1000)', async () => {
    kur();
    servis.askWithReason({ message: 'Düzenle', reason: { label: 'Açıklama', value: 'Mühür eksik', maxLength: 500 } });
    await ciz();
    const alan = oge<HTMLTextAreaElement>('.confirm-reason textarea')!;
    expect(alan.value).toBe('Mühür eksik');
    expect(alan.maxLength).toBe(500);
    servis.cancel();
    await ciz();

    servis.askWithReason({ message: 'Sil', reason: { label: 'Gerekçe' } });
    await ciz();
    expect(oge<HTMLTextAreaElement>('.confirm-reason textarea')!.maxLength).toBe(1000);
    expect(oge<HTMLTextAreaElement>('.confirm-reason textarea')!.value).toBe('');
  });

  it('gerekçesiz pencerede odak Vazgeç düğmesine, Vazgeç yoksa onay düğmesine gelir', async () => {
    kur();
    servis.ask({ message: 'Silinsin mi?' });
    await ciz();
    expect(document.activeElement).toBe(oge('.btn-cancel'));
    servis.cancel();
    await ciz();

    servis.ask({ message: 'Bilgi', cancelText: '' });
    await ciz();
    expect(oge('.btn-cancel')).toBeNull();
    expect(document.activeElement).toBe(oge('.btn-confirm'));
  });

  it('Tab ve Shift+Tab pencerenin içinde döner; dışarıdaki odak pencereye çekilir', async () => {
    kur();
    servis.askWithReason({ message: 'Kaldırılsın mı?', reason: { label: 'Gerekçe' } });
    await ciz();
    const kapat = oge('.btn-close-confirm')!;
    const onay = oge('.btn-confirm')!;

    onay.focus();
    expect(tus('Tab')).toBeTrue();
    expect(document.activeElement).withContext('son öğeden ilk öğeye').toBe(kapat);

    expect(tus('Tab', true)).toBeTrue();
    expect(document.activeElement).withContext('ilk öğeden son öğeye').toBe(onay);

    oge('.confirm-reason textarea')!.focus();
    expect(tus('Tab')).withContext('aradaki geçiş tarayıcıya bırakılır').toBeFalse();

    oge('#acan')!.focus();
    expect(tus('Tab')).toBeTrue();
    expect(document.activeElement).withContext('arkadaki öğeden pencereye').toBe(kapat);
  });

  it('Esc vazgeçer ve pencereyi kapatır', async () => {
    kur();
    const sonuc = servis.ask({ message: 'Silinsin mi?' });
    await ciz();

    expect(tus('Escape')).toBeTrue();
    await ciz();

    expect(await sonuc).toBeFalse();
    expect(servis.visible()).toBeFalse();
    expect(oge('.confirm-modal')).toBeNull();
    expect(document.activeElement).toBe(oge('#acan'));
  });

  it('kapalıyken tuşlara karışmaz', () => {
    kur();
    expect(tus('Escape')).toBeFalse();
    expect(tus('Tab')).toBeFalse();
  });

  it('arkadaki pencerenin (appTanimPenceresi) üstünde: Esc yalnız onayı kapatır, Tab arka pencereye geçmez', async () => {
    kur(true);
    const sonuc = servis.askWithReason({ message: 'Kaldırılsın mı?', reason: { label: 'Gerekçe' } });
    await ciz();
    expect(document.activeElement).toBe(oge('.confirm-reason textarea'));

    oge('.btn-confirm')!.focus();
    tus('Tab');
    expect(oge('.confirm-modal')!.contains(document.activeElement)).toBeTrue();

    tus('Escape');
    await ciz();

    expect(await sonuc).toBeNull();
    expect(fixture.componentInstance.arkaEsc()).withContext('arka pencere kapatma istemedi').toBe(0);
    expect(document.activeElement).withContext('odak arka penceredeki açan öğeye döner').toBe(oge('#arka-dugme'));
  });

  it('kapanırken odak bilerek başka bir öğeye taşındıysa geri alınmaz', async () => {
    kur();
    servis.ask({ message: 'Devam?' });
    await ciz();
    const baska = document.createElement('button');
    document.body.appendChild(baska);
    try {
      servis.confirm();
      baska.focus();
      await ciz();
      expect(document.activeElement).toBe(baska);
    } finally {
      baska.remove();
    }
  });
});
