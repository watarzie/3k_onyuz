import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject, of } from 'rxjs';
import { AracService } from '../../../core/services/arac.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { ApiResult, AracDto, AracTipi } from '../../../shared/models/index';
import { AracDuzenleComponent } from './arac-duzenle.component';

const ARAC: AracDto = {
  id: 7, plaka: '34ABC123', plakaGosterim: '34 ABC 123', aracTipi: AracTipi.Cekici, markaModel: 'Jenerik TIR', azamiYukKg: 27000,
  aciklama: null, aktif: true, version: 41,
};
const BASKA_ARAC: AracDto = {
  id: 8, plaka: '06XYZ99', plakaGosterim: '06 XYZ 99', aracTipi: AracTipi.Kamyonet, markaModel: null, azamiYukKg: null,
  aciklama: null, aktif: true, version: 5,
};

describe('AracDuzenleComponent', () => {
  let api: jasmine.SpyObj<AracService>;
  let toast: jasmine.SpyObj<ToastService>;
  let fixture: ComponentFixture<AracDuzenleComponent>;
  let kaydedilenler: AracDto[];
  let cakismaSayisi: number;
  let kapanmaSayisi: number;

  /** Pencereyi üst listenin açtığı gibi kurar: kayıt ve o kaydın listedeki (aynı) sürümü. */
  function kur(kayit: AracDto | null): AracDuzenleComponent {
    api = jasmine.createSpyObj<AracService>('AracService', ['ekle', 'guncelle']);
    toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error', 'info']);
    api.ekle.and.returnValue(of({ isSuccess: true, value: { ...ARAC, id: 9 } }));
    api.guncelle.and.returnValue(of({ isSuccess: true, value: { ...ARAC, version: 42 } }));
    TestBed.configureTestingModule({
      imports: [AracDuzenleComponent],
      providers: [
        { provide: AracService, useValue: api },
        { provide: ToastService, useValue: toast },
        { provide: TranslationService, useValue: { currentLang: signal('tr'), translate: (anahtar: string) => anahtar } },
      ],
    });
    fixture = TestBed.createComponent(AracDuzenleComponent);
    fixture.componentRef.setInput('kayit', kayit);
    fixture.componentRef.setInput('listedekiSurum', kayit?.version ?? null);
    kaydedilenler = [];
    cakismaSayisi = 0;
    kapanmaSayisi = 0;
    const c = fixture.componentInstance;
    c.kaydedildi.subscribe((arac) => kaydedilenler.push(arac));
    c.cakisma.subscribe(() => cakismaSayisi++);
    c.kapandi.subscribe(() => kapanmaSayisi++);
    fixture.detectChanges();
    return c;
  }

  const kok = () => fixture.nativeElement as HTMLElement;
  const alan = <T extends HTMLElement = HTMLInputElement>(ad: string) => kok().querySelector<T>(`[data-alan="${ad}"]`)!;
  const yaz = (ad: string, deger: string) => {
    const kutu = alan<HTMLInputElement | HTMLTextAreaElement>(ad);
    kutu.value = deger;
    kutu.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  const tipSec = (deger: string) => {
    const secim = alan<HTMLSelectElement>('aracTipi');
    secim.value = deger;
    secim.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };
  const kaydetDugmesi = () => kok().querySelector<HTMLButtonElement>('[data-kaydet]')!;
  const kaydet = () => {
    kaydetDugmesi().click();
    fixture.detectChanges();
  };
  const alanHatalari = () => Array.from(kok().querySelectorAll('.tp-alan-hatasi')).map((e) => e.textContent!.trim());

  it('yeni araçta form boş açılır, Aktif anahtarı yoktur ve alan sınırları girişlere yazılır', () => {
    kur(null);
    expect([alan('plaka').value, alan<HTMLSelectElement>('aracTipi').value, alan('markaModel').value, alan('azamiYukKg').value])
      .toEqual(['', '', '', '']);
    expect(kok().querySelector('[data-alan="aktif"]')).toBeNull();
    expect([alan('plaka').getAttribute('maxlength'), alan('markaModel').getAttribute('maxlength'), alan('aciklama').getAttribute('maxlength')])
      .toEqual(['30', '100', '500']);
    expect(kok().querySelector('#arac-duzenle-baslik')!.textContent).toContain('ARAC_SOFOR.ARAC_EKLE_BASLIK');
    expect(document.activeElement).withContext('odak ilk alana gelir').toBe(alan('plaka'));
  });

  it('araç tipi seçenekleri enum sayılarıyla ve çeviri anahtarlarıyla gelir; enum adı gösterilmez', () => {
    kur(null);
    const secenekler = Array.from(alan<HTMLSelectElement>('aracTipi').options).map((o) => [o.value, o.textContent!.trim()]);
    expect(secenekler).toEqual([
      ['', 'ARAC_SOFOR.TIP_SECIN'], ['1', 'ARAC_SOFOR.TIP_KAMYON'], ['2', 'ARAC_SOFOR.TIP_KAMYONET'],
      ['3', 'ARAC_SOFOR.TIP_CEKICI'], ['4', 'ARAC_SOFOR.TIP_DIGER'],
    ]);
  });

  it('eksik formda istek gitmez; alan hataları ve genel uyarı gösterilir', () => {
    kur(null);
    yaz('azamiYukKg', '0');
    kaydet();
    expect(api.ekle).not.toHaveBeenCalled();
    expect(alanHatalari()).toEqual(['ARAC_SOFOR.HATA_PLAKA_ZORUNLU', 'ARAC_SOFOR.HATA_TIP_ZORUNLU', 'ARAC_SOFOR.HATA_AZAMI_YUK']);
    expect(kok().querySelector('.tp-hata')!.textContent).toContain('ARAC_SOFOR.HATA_FORM');
    expect(alan('plaka').getAttribute('aria-invalid')).toBe('true');
  });

  it('plaka harf ve rakam dışı karakter içeriyorsa istek gitmez; ı/İ/i ve boşluk-tire kabul edilir', () => {
    kur(null);
    tipSec('1');
    for (const plaka of ['34.ABC.123', '06 ç 4']) {
      yaz('plaka', plaka);
      kaydet();
      expect(alanHatalari()).withContext(plaka).toEqual(['ARAC_SOFOR.HATA_PLAKA_GECERSIZ']);
    }
    expect(api.ekle).not.toHaveBeenCalled();

    yaz('plaka', '34 abı-123');
    kaydet();
    expect(api.ekle.calls.mostRecent().args[0].plaka).withContext('plaka yazıldığı hâliyle gider; sunucu normalize eder').toBe('34 abı-123');
  });

  it('azami yük "27.000" belirsizdir: istek gitmez ve binlik ayırıcı uyarısı çıkar (sessizce 27 kaydedilmez)', () => {
    kur(null);
    yaz('plaka', '34 ABC 123');
    tipSec('3');
    yaz('azamiYukKg', '27.000');
    kaydet();
    expect(api.ekle).not.toHaveBeenCalled();
    expect(alanHatalari()).toEqual(['ARAC_SOFOR.HATA_AZAMI_YUK_BINLIK']);

    for (const metin of ['1000001', '12,34567']) {
      yaz('azamiYukKg', metin);
      kaydet();
      expect(alanHatalari()).withContext(metin).toEqual(['ARAC_SOFOR.HATA_AZAMI_YUK']);
    }
    expect(api.ekle).not.toHaveBeenCalled();

    yaz('azamiYukKg', '27,5');
    kaydet();
    expect(api.ekle.calls.mostRecent().args[0].azamiYukKg).toBe(27.5);
  });

  it('yeni araç ekleme gövdesiyle POST edilir; başarıda bildirim çıkar ve sunucunun kaydı üst ekrana verilir', () => {
    kur(null);
    yaz('plaka', ' 34 abc 123 ');
    tipSec('3');
    yaz('markaModel', 'Jenerik TIR');
    yaz('azamiYukKg', '27000,5');
    yaz('aciklama', '');
    kaydet();
    expect(api.ekle.calls.allArgs()).toEqual([[
      { plaka: '34 abc 123', aracTipi: AracTipi.Cekici, markaModel: 'Jenerik TIR', azamiYukKg: 27000.5, aciklama: null },
    ]]);
    expect(api.guncelle).not.toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledOnceWith('ARAC_SOFOR.ARAC_EKLENDI');
    expect(kaydedilenler.map((a) => a.id)).toEqual([9]);
  });

  it('düzenlemede form kayıtla dolu açılır; güncelleme Aktif anahtarını ve kaydın sürümünü gönderir', () => {
    kur(ARAC);
    expect([alan('plaka').value, alan<HTMLSelectElement>('aracTipi').value, alan('markaModel').value, alan('azamiYukKg').value])
      .toEqual(['34 ABC 123', '3', 'Jenerik TIR', '27000']);
    const aktif = alan('aktif');
    expect(aktif.checked).toBeTrue();
    aktif.checked = false;
    aktif.dispatchEvent(new Event('change'));
    yaz('azamiYukKg', '');
    kaydet();
    expect(api.guncelle.calls.allArgs()).toEqual([[
      7, { plaka: '34 ABC 123', aracTipi: AracTipi.Cekici, markaModel: 'Jenerik TIR', azamiYukKg: null, aciklama: null, aktif: false, version: 41 },
    ]]);
    expect(toast.success).toHaveBeenCalledOnceWith('ARAC_SOFOR.ARAC_GUNCELLENDI');
    expect(kaydedilenler.map((a) => a.version)).toEqual([42]);
  });

  it('düzenlemede değiştirilmeyen kayıt aynı değerlerle gider: tabloda "27.000" görünen yük 27000 olarak kaydedilir', () => {
    kur({ ...ARAC, azamiYukKg: 1250.5 });
    expect(alan('azamiYukKg').value).toBe('1250,5');
    kaydet();
    expect(api.guncelle.calls.mostRecent().args[1].azamiYukKg).toBe(1250.5);
  });

  it('pencere açıldığı kaydı sabitler: kayit girdisi sonradan değişse de form başka kaydın üzerine yazılmaz', () => {
    kur(ARAC);
    yaz('markaModel', 'Elle değişti');
    fixture.componentRef.setInput('kayit', BASKA_ARAC);
    fixture.componentRef.setInput('listedekiSurum', BASKA_ARAC.version);
    fixture.detectChanges();
    expect([alan('plaka').value, alan('markaModel').value]).withContext('form yeniden doldurulmaz').toEqual(['34 ABC 123', 'Elle değişti']);
    kaydet();
    const [id, govde] = api.guncelle.calls.mostRecent().args;
    expect([id, govde.version, govde.plaka]).toEqual([7, 41, '34 ABC 123']);
    expect(api.ekle).not.toHaveBeenCalled();
  });

  it('409, kayıt arada değişmiş (listedeki sürüm farklı): mesaj ve yeniden açma notu gösterilir, Kaydet kapanır', () => {
    kur(ARAC);
    api.guncelle.and.returnValue(of({ isSuccess: false, statusCode: 409, error: 'Kayıt başka biri tarafından değiştirildi. · Takip: abc-123' }));
    kaydet();
    // Üst liste yenilendi: kaydın sürümü artık 42.
    fixture.componentRef.setInput('listedekiSurum', 42);
    fixture.detectChanges();
    const kutu = kok().querySelector('.tp-hata')!;
    expect(kutu.getAttribute('role')).toBe('alert');
    expect(kutu.textContent).toContain('Kayıt başka biri tarafından değiştirildi. · Takip: abc-123');
    expect(kutu.querySelector('[data-yeniden-ac-notu]')!.textContent).toContain('ARAC_SOFOR.CAKISMA_NOTU');
    expect([cakismaSayisi, kaydedilenler.length, kapanmaSayisi]).toEqual([1, 0, 0]);
    expect(toast.success).not.toHaveBeenCalled();
    expect(kaydetDugmesi().disabled).toBeTrue();

    fixture.componentInstance.kaydet();
    expect(api.guncelle).withContext('eski sürümle yeniden gönderilmez').toHaveBeenCalledTimes(1);

    // Kayıt yenilenen listede hiç yoksa (silinmiş, süzgeç dışına çıkmış) da eski sayılır.
    fixture.componentRef.setInput('listedekiSurum', null);
    fixture.detectChanges();
    expect(kaydetDugmesi().disabled).toBeTrue();
  });

  it('409, aynı plaka (kaydın sürümü değişmemiş): not çıkmaz, kullanıcı plakayı düzeltip yeniden kaydedebilir', () => {
    kur(ARAC);
    api.guncelle.and.returnValue(of({ isSuccess: false, statusCode: 409, error: 'Bu plaka başka bir araçta tanımlı.' }));
    yaz('plaka', '06 XYZ 99');
    kaydet();
    // Üst liste yenilendi: kaydın sürümü aynı (41).
    fixture.componentRef.setInput('listedekiSurum', 41);
    fixture.detectChanges();
    expect(kok().querySelector('.tp-hata')!.textContent).toContain('Bu plaka başka bir araçta tanımlı.');
    expect(kok().querySelector('[data-yeniden-ac-notu]')).toBeNull();
    expect(kaydetDugmesi().disabled).toBeFalse();
    expect(cakismaSayisi).toBe(1);

    api.guncelle.and.returnValue(of({ isSuccess: true, value: { ...ARAC, plakaGosterim: '06 XYZ 98', version: 42 } }));
    yaz('plaka', '06 XYZ 98');
    kaydet();
    expect(api.guncelle.calls.mostRecent().args).toEqual([7, jasmine.objectContaining({ plaka: '06 XYZ 98', version: 41 })]);
    expect(kaydedilenler.map((a) => a.version)).toEqual([42]);
  });

  it('409 (yeni araç, aynı plaka): mesaj gösterilir ve liste yenilensin diye bildirilir; yeniden kaydedilebilir', () => {
    kur(null);
    api.ekle.and.returnValue(of({ isSuccess: false, statusCode: 409, error: 'Bu plaka zaten tanımlı.' }));
    yaz('plaka', '34 ABC 123');
    tipSec('1');
    kaydet();
    const kutu = kok().querySelector('.tp-hata')!;
    expect(kutu.textContent).toContain('Bu plaka zaten tanımlı.');
    expect(kutu.querySelector('[data-yeniden-ac-notu]')).toBeNull();
    expect([cakismaSayisi, kaydedilenler.length, kaydetDugmesi().disabled]).toEqual([1, 0, false]);

    yaz('plaka', '34 ABC 124');
    kaydet();
    expect(api.ekle).toHaveBeenCalledTimes(2);
  });

  it('400: sunucu mesajı ve sorun maddeleri gösterilir; çakışma bildirilmez', () => {
    kur(null);
    api.ekle.and.returnValue(of({
      isSuccess: false, statusCode: 400, error: 'Doğrulama hatası.', issues: ['Plaka en çok 30 karakter olabilir.'],
    } as ApiResult<AracDto>));
    yaz('plaka', '34 ABC 123');
    tipSec('1');
    kaydet();
    expect(kok().querySelector('.tp-hata')!.textContent).toContain('Doğrulama hatası.');
    expect(Array.from(kok().querySelectorAll('.tp-hata li')).map((li) => li.textContent)).toEqual(['Plaka en çok 30 karakter olabilir.']);
    expect(cakismaSayisi).toBe(0);
  });

  it('202 (onaya alındı) uygulanmış sayılmaz: başarı mesajı ve kayıt bildirimi yok, pencere kapanır', () => {
    kur(ARAC);
    api.guncelle.and.returnValue(of({ isSuccess: true, statusCode: 202, value: { statusCode: 202 } as unknown as AracDto }));
    kaydet();
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.info).toHaveBeenCalledOnceWith('ARAC_SOFOR.ONAYA_ALINDI');
    expect([kaydedilenler.length, kapanmaSayisi]).toEqual([0, 1]);
  });

  it('kayıt sürerken ikinci istek gitmez ve pencere kapanmaz; Vazgeç kayıt yokken kapatır', () => {
    const c = kur(ARAC);
    const yanit = new Subject<ApiResult<AracDto>>();
    api.guncelle.and.returnValue(yanit);
    kaydet();
    kaydet();
    c.kapat();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(api.guncelle).toHaveBeenCalledTimes(1);
    expect(kapanmaSayisi).toBe(0);
    yanit.next({ isSuccess: false, statusCode: 500, error: 'Beklenmeyen bir hata oluştu.' });
    yanit.complete();
    fixture.detectChanges();

    kok().querySelector<HTMLButtonElement>('[data-vazgec]')!.click();
    expect(kapanmaSayisi).toBe(1);
  });

  it('Esc, odak nerede olursa olsun pencereyi kapatır', () => {
    kur(ARAC);
    (document.activeElement as HTMLElement).blur();
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(kapanmaSayisi).toBe(1);
  });

  it('Tab pencere içinde döner; pencere kaldırılınca odak onu açan düğmeye geri verilir', () => {
    const acan = document.createElement('button');
    document.body.appendChild(acan);
    try {
      acan.focus();
      kur(ARAC);
      expect(document.activeElement).toBe(alan('plaka'));

      kaydetDugmesi().focus();
      const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
      kaydetDugmesi().dispatchEvent(tab);
      expect(tab.defaultPrevented).withContext('son düğmeden sonra arkaya geçilmez').toBeTrue();
      expect(document.activeElement).toBe(kok().querySelector('.tz-modal__close'));

      fixture.destroy();
      expect(document.activeElement).toBe(acan);
    } finally {
      acan.remove();
    }
  });
});
