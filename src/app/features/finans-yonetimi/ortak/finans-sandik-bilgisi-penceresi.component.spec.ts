import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { FinansService } from '../../../core/services/finans.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { ApiResult } from '../../../shared/models/common.model';
import { FinansIsKaydi, FinansOzelIsSandikBilgisiRequest } from '../../../shared/models/finans.model';
import { FinansSandikBilgisiPenceresiComponent } from './finans-sandik-bilgisi-penceresi.component';

/** Odak dönüşü için: pencereyi bir düğmeyle açıp kapatan konak. */
@Component({
  standalone: true,
  imports: [FinansSandikBilgisiPenceresiComponent],
  template: `
    <button type="button" class="tetik" (click)="acik.set(true)">Aç</button>
    @if (acik()) {
      <app-finans-sandik-bilgisi-penceresi [isId]="50" [bilgi]="bilgi" (kapandi)="acik.set(false)" />
    }
  `,
})
class KonakComponent {
  readonly acik = signal(false);
  readonly bilgi: FinansOzelIsSandikBilgisiRequest =
    { boy: null, en: null, yukseklik: null, netKg: null, grossKg: null, aciklama: null };
}

describe('Finans sandık bilgisi / açıklama penceresi', () => {
  let api: jasmine.SpyObj<FinansService>;
  let toast: jasmine.SpyObj<ToastService>;
  const kayitli: FinansOzelIsSandikBilgisiRequest =
    { boy: 1200, en: 800, yukseklik: 900, netKg: 85, grossKg: 95, aciklama: 'Forklift ile' };
  const bos: FinansOzelIsSandikBilgisiRequest =
    { boy: null, en: null, yukseklik: null, netKg: null, grossKg: null, aciklama: null };

  beforeEach(() => {
    api = jasmine.createSpyObj<FinansService>('FinansService', ['ozelIsSandikBilgisiGuncelle']);
    api.ozelIsSandikBilgisiGuncelle.and.returnValue(of({ isSuccess: true, value: { id: 50 } as FinansIsKaydi }));
    toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'info', 'error']);
    TestBed.configureTestingModule({
      imports: [FinansSandikBilgisiPenceresiComponent, KonakComponent],
      providers: [{ provide: FinansService, useValue: api }, { provide: ToastService, useValue: toast }],
    });
    TestBed.inject(TranslationService).switchLanguage('tr');
  });

  function olustur(bilgi: FinansOzelIsSandikBilgisiRequest = kayitli) {
    const fixture = TestBed.createComponent(FinansSandikBilgisiPenceresiComponent);
    fixture.componentRef.setInput('isId', 50);
    fixture.componentRef.setInput('isAdi', 'Özel kasa');
    fixture.componentRef.setInput('altBaslik', 'PA-3 · GE');
    fixture.componentRef.setInput('bilgi', bilgi);
    fixture.detectChanges();
    const c = fixture.componentInstance;
    const sayac = { kaydedildi: 0, kapandi: 0, kayitDegisti: 0 };
    c.kaydedildi.subscribe(() => sayac.kaydedildi++);
    c.kapandi.subscribe(() => sayac.kapandi++);
    c.kayitDegisti.subscribe(() => sayac.kayitDegisti++);
    return { fixture, c, el: fixture.nativeElement as HTMLElement, sayac };
  }

  /** Tarayıcının çözemediği yazım ("1e"): modele null gelir, kutu validity.badInput taşır. */
  function bozukGiris(el: HTMLElement, secici: string): void {
    Object.defineProperty(el.querySelector(secici) as HTMLInputElement, 'validity', { value: { badInput: true } });
  }

  it('kayıtlı değerlerle dolu açılır; değişen değerler ve açıklama PUT ile gider, başarıda bildirim ve kaydedildi', async () => {
    const { fixture, c, el, sayac } = olustur();
    await fixture.whenStable();
    expect((el.querySelector('.sandik-bilgisi-boy') as HTMLInputElement).value).toBe('1200');
    expect((el.querySelector('.sandik-bilgisi-net-kg') as HTMLInputElement).value).toBe('85');
    expect((el.querySelector('.sandik-bilgisi-gross-kg') as HTMLInputElement).value).toBe('95');
    expect((el.querySelector('.sandik-bilgisi-aciklama') as HTMLTextAreaElement).value).toBe('Forklift ile');
    expect(el.querySelector('.tz-summary')?.textContent).toContain('Özel kasa');
    // Ölçüden m³ hesaplanıp gösterilmez; yalnız beş sayı alanı (ölçü, net ve brüt kg) ve açıklama vardır.
    expect(el.querySelector('.tz-form')?.textContent).not.toContain('m³');
    expect(el.querySelectorAll('.tz-form input').length).toBe(5);
    expect(el.querySelector('.sandik-bilgisi-kilo')).toBeNull();

    c.netKg.set(90);
    c.aciklama.set('  Vinçle yüklenir  ');
    (el.querySelector('.sandik-bilgisi-kaydet') as HTMLButtonElement).click();
    expect(api.ozelIsSandikBilgisiGuncelle).toHaveBeenCalledOnceWith(50,
      { boy: 1200, en: 800, yukseklik: 900, netKg: 90, grossKg: 95, aciklama: 'Vinçle yüklenir' });
    expect(toast.success).toHaveBeenCalledOnceWith('Sandık bilgisi ve açıklama güncellendi.');
    expect(sayac).toEqual({ kaydedildi: 1, kapandi: 0, kayitDegisti: 0 });
  });

  it('birim erişilebilir adda yer alır; kapat simgesi ekran okuyucudan gizlidir', () => {
    const { el } = olustur();
    expect(el.querySelector('.sandik-bilgisi-boy')?.getAttribute('aria-label')).toBe('Boy (mm)');
    expect(el.querySelector('.sandik-bilgisi-net-kg')?.getAttribute('aria-label')).toBe('Net kg');
    expect(el.querySelector('.sandik-bilgisi-gross-kg')?.getAttribute('aria-label')).toBe('Brüt kg');
    expect(el.querySelector('.tz-modal__close i')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('boş bırakılan alan 0 değil null gider (sunucuda temizlenir)', () => {
    const { c } = olustur();
    c.boy.set(null);
    c.en.set(null);
    c.yukseklik.set(null);
    c.netKg.set(null);
    c.grossKg.set(null);
    c.aciklama.set('   ');
    c.kaydet();
    expect(api.ozelIsSandikBilgisiGuncelle).toHaveBeenCalledOnceWith(50,
      { boy: null, en: null, yukseklik: null, netKg: null, grossKg: null, aciklama: null });
  });

  it('eksik ölçü, fazla ondalık veya geçersiz net/brüt kg istemcide durdurulur; sunucu mesajıyla aynı metin', () => {
    const { fixture, c, el } = olustur(bos);
    c.boy.set(1200);
    c.kaydet();
    fixture.detectChanges();
    expect(api.ozelIsSandikBilgisiGuncelle).not.toHaveBeenCalled();
    expect(el.querySelector('.sandik-bilgisi-hata')?.textContent?.trim()).toBe(
      "Sandık ölçüsü için boy, en ve yükseklik birlikte girilmeli ya da üçü de boş bırakılmalıdır; her biri 0'dan büyük, " +
      'en fazla 100.000 mm ve en çok 4 ondalık basamaklı olabilir.');

    c.en.set(800);
    c.yukseklik.set(900.12345);
    c.kaydet();
    expect(c.hata()).toContain('en çok 4 ondalık');
    c.yukseklik.set(900.1234);
    c.netKg.set(85.1234);
    c.kaydet();
    expect(c.hata()).toBe("Net ve brüt kg boş bırakılabilir; girilirse 0'dan büyük, en fazla 1.000.000 kg ve " +
      'en çok 3 ondalık basamaklı olmalıdır.');
    c.netKg.set(85);
    c.grossKg.set(0);
    c.kaydet();
    expect(c.hata()).toContain('Net ve brüt kg');
    expect(api.ozelIsSandikBilgisiGuncelle).not.toHaveBeenCalled();

    // Brüt nete eşit ya da küçük olsa da kabul edilir (brüt ≥ net denetimi yok).
    c.grossKg.set(84.123);
    c.kaydet();
    expect(api.ozelIsSandikBilgisiGuncelle).toHaveBeenCalledOnceWith(50,
      { boy: 1200, en: 800, yukseklik: 900.1234, netKg: 85, grossKg: 84.123, aciklama: null });
  });

  it('geçersiz sayı yazımı (badInput) kayıtlı değeri sessizce silmez: hata gösterilir, istek gitmez', () => {
    const { c, el } = olustur();
    // "1e" yazıldı: model null oldu, kutu badInput taşıyor.
    c.netKg.set(null);
    bozukGiris(el, '.sandik-bilgisi-net-kg');
    c.kaydet();
    expect(c.hata()).toContain('Net ve brüt kg');
    expect(api.ozelIsSandikBilgisiGuncelle).not.toHaveBeenCalled();

    const brut = olustur();
    brut.c.grossKg.set(null);
    bozukGiris(brut.el, '.sandik-bilgisi-gross-kg');
    brut.c.kaydet();
    expect(brut.c.hata()).toContain('Net ve brüt kg');
    expect(api.ozelIsSandikBilgisiGuncelle).not.toHaveBeenCalled();

    const ikinci = olustur();
    ikinci.c.boy.set(null);
    bozukGiris(ikinci.el, '.sandik-bilgisi-boy');
    ikinci.c.kaydet();
    expect(ikinci.c.hata()).toContain('boy, en ve yükseklik birlikte');
    expect(api.ozelIsSandikBilgisiGuncelle).not.toHaveBeenCalled();
  });

  it('404/409: hata pencerede kalır, ebeveyne kayıt değişti bildirilir (liste yenilensin); 400 bildirmez', () => {
    const { fixture, c, el, sayac } = olustur();
    api.ozelIsSandikBilgisiGuncelle.and.returnValue(of({
      isSuccess: false, statusCode: 409, error: 'İptal edilmiş özel işin sandık bilgisi ve açıklaması değiştirilemez.',
    } as ApiResult<FinansIsKaydi>));
    c.kaydet();
    fixture.detectChanges();
    expect(el.querySelector('.sandik-bilgisi-hata')?.textContent).toContain('İptal edilmiş');
    expect(sayac).toEqual({ kaydedildi: 0, kapandi: 0, kayitDegisti: 1 });

    api.ozelIsSandikBilgisiGuncelle.and.returnValue(of({
      isSuccess: false, statusCode: 404, error: 'Özel iş kaydı bulunamadı.',
    } as ApiResult<FinansIsKaydi>));
    c.kaydet();
    expect(c.hata()).toBe('Özel iş kaydı bulunamadı.');
    expect(sayac.kayitDegisti).toBe(2);

    api.ozelIsSandikBilgisiGuncelle.and.returnValue(of({
      isSuccess: false, statusCode: 400, error: 'Doğrulama hatası',
    } as ApiResult<FinansIsKaydi>));
    c.kaydet();
    expect(sayac.kayitDegisti).toBe(2);
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('202 gelirse uygulanmış gibi davranılmaz: başarı ve kaydedildi yok, pencere kapanır', () => {
    api.ozelIsSandikBilgisiGuncelle.and.returnValue(of({ isSuccess: true, statusCode: 202 } as ApiResult<FinansIsKaydi>));
    const { c, sayac } = olustur();
    c.kaydet();
    expect(toast.info).toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
    expect(sayac).toEqual({ kaydedildi: 0, kapandi: 1, kayitDegisti: 0 });
  });

  it('Vazgeç, arka plan ve belge düzeyinde Esc pencereyi kapatır', () => {
    const { el, sayac } = olustur();
    (el.querySelector('.tz-modal__footer .tz-btn') as HTMLButtonElement).click();
    (el.querySelector('.tz-modal-backdrop') as HTMLElement).click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(sayac.kapandi).toBe(3);
    expect(api.ozelIsSandikBilgisiGuncelle).not.toHaveBeenCalled();
  });

  it('açılınca odak Boy alanına gider; kapanınca odak pencereyi açan düğmeye döner', async () => {
    const fixture = TestBed.createComponent(KonakComponent);
    document.body.appendChild(fixture.nativeElement);
    try {
      fixture.detectChanges();
      const el = fixture.nativeElement as HTMLElement;
      const tetik = el.querySelector('.tetik') as HTMLButtonElement;
      tetik.focus();
      tetik.click();
      fixture.detectChanges();
      await fixture.whenStable();
      expect(document.activeElement).toBe(el.querySelector('.sandik-bilgisi-boy'));

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      fixture.detectChanges();
      expect(el.querySelector('app-finans-sandik-bilgisi-penceresi')).toBeNull();
      expect(document.activeElement).toBe(tetik);
    } finally {
      fixture.nativeElement.remove();
    }
  });
});
