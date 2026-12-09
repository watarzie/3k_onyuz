import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { SoforService } from '../../../core/services/sofor.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { SoforDto } from '../../../shared/models/index';
import { SoforDuzenleComponent } from './sofor-duzenle.component';

/** Sentetik, denetim hanelerine uyan sınama numaraları; gerçek kişilere ait değildir. */
const TC = '10000000146';
const BASKA_TC = '10000000078';

// Maskeli değer sunucunun biçimindedir: 9 yıldız + son 2 hane.
const SOFOR: SoforDto = {
  id: 4, adSoyad: 'Ayşe Örnek', tcKimlikNoMaskeli: '*********46', kimlikVar: true, aciklama: 'Gece vardiyası', aktif: true, version: 12,
};
const BASKA_SOFOR: SoforDto = {
  id: 5, adSoyad: 'Mehmet Deneme', tcKimlikNoMaskeli: '*********78', kimlikVar: true, aciklama: null, aktif: true, version: 30,
};

describe('SoforDuzenleComponent', () => {
  let api: jasmine.SpyObj<SoforService>;
  let toast: jasmine.SpyObj<ToastService>;
  let fixture: ComponentFixture<SoforDuzenleComponent>;
  let kaydedilenler: SoforDto[];
  let cakismaSayisi: number;
  let kapanmaSayisi: number;

  /** Pencereyi üst listenin açtığı gibi kurar: kayıt ve o kaydın listedeki (aynı) sürümü. */
  function kur(kayit: SoforDto | null): SoforDuzenleComponent {
    api = jasmine.createSpyObj<SoforService>('SoforService', ['ekle', 'guncelle']);
    toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error', 'info']);
    api.ekle.and.returnValue(of({ isSuccess: true, value: { ...SOFOR, id: 9 } }));
    api.guncelle.and.returnValue(of({ isSuccess: true, value: { ...SOFOR, version: 13 } }));
    TestBed.configureTestingModule({
      imports: [SoforDuzenleComponent],
      providers: [
        { provide: SoforService, useValue: api },
        { provide: ToastService, useValue: toast },
        { provide: TranslationService, useValue: { currentLang: signal('tr'), translate: (anahtar: string) => anahtar } },
      ],
    });
    fixture = TestBed.createComponent(SoforDuzenleComponent);
    fixture.componentRef.setInput('kayit', kayit);
    fixture.componentRef.setInput('listedekiSurum', kayit?.version ?? null);
    kaydedilenler = [];
    cakismaSayisi = 0;
    kapanmaSayisi = 0;
    const c = fixture.componentInstance;
    c.kaydedildi.subscribe((sofor) => kaydedilenler.push(sofor));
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
  const kaydetDugmesi = () => kok().querySelector<HTMLButtonElement>('[data-kaydet]')!;
  const kaydet = () => {
    kaydetDugmesi().click();
    fixture.detectChanges();
  };

  it('TC girişi sayısal klavye, 11 hane sınırı ve otomatik doldurma kapalı olarak çizilir', () => {
    kur(null);
    const tc = alan('tcKimlikNo');
    expect([tc.getAttribute('inputmode'), tc.getAttribute('maxlength'), tc.getAttribute('autocomplete'), tc.type])
      .toEqual(['numeric', '11', 'off', 'text']);
  });

  it('yeni şoförde ad soyad ve TC zorunludur; eksikken ya da TC geçersizken istek gitmez', () => {
    kur(null);
    kaydet();
    expect(Array.from(kok().querySelectorAll('.tp-alan-hatasi')).map((e) => e.textContent!.trim()))
      .toEqual(['ARAC_SOFOR.HATA_AD_SOYAD', 'ARAC_SOFOR.HATA_TC_ZORUNLU']);

    yaz('adSoyad', 'Ayşe Örnek');
    yaz('tcKimlikNo', '10000000147');
    kaydet();
    expect(Array.from(kok().querySelectorAll('.tp-alan-hatasi')).map((e) => e.textContent!.trim()))
      .toEqual(['ARAC_SOFOR.HATA_TC_GECERSIZ']);
    expect(api.ekle).not.toHaveBeenCalled();
    expect(kok().querySelector('[data-alan="aktif"]')).withContext('Aktif anahtarı yalnız düzenlemede').toBeNull();
  });

  it('yeni şoför ad soyad, TC ve açıklamayla POST edilir; bildirim metninde TC yer almaz', () => {
    kur(null);
    yaz('adSoyad', ' Ayşe Örnek ');
    yaz('tcKimlikNo', TC);
    kaydet();
    expect(api.ekle.calls.allArgs()).toEqual([[{ adSoyad: 'Ayşe Örnek', tcKimlikNo: TC, aciklama: null }]]);
    expect(toast.success).toHaveBeenCalledOnceWith('ARAC_SOFOR.SOFOR_EKLENDI');
    expect(kaydedilenler.map((s) => s.id)).toEqual([9]);
  });

  it('TC kutusuna yalnız rakam ve en çok 11 hane yazılabilir; yapıştırılan boşluk ve tire silinir', () => {
    const c = kur(null);
    yaz('tcKimlikNo', ' 100-000 00146xx99 ');
    expect([alan('tcKimlikNo').value, c.form().tcKimlikNo]).toEqual([TC, TC]);
  });

  it('düzenlemede TC kutusu boş açılır; yer tutucu maskeli değerdir ve "yeniden yazın" notu görünür', () => {
    kur(SOFOR);
    const tc = alan('tcKimlikNo');
    expect([tc.value, tc.getAttribute('placeholder')]).toEqual(['', '*********46']);
    expect(kok().querySelector('[data-tc-notu]')!.textContent).toContain('ARAC_SOFOR.TC_DEGISTIR_NOTU');
    expect([alan('adSoyad').value, alan<HTMLTextAreaElement>('aciklama').value, alan('aktif').checked])
      .toEqual(['Ayşe Örnek', 'Gece vardiyası', true]);
    expect(kok().textContent).withContext('pencerede 11 haneli açık numara bulunmaz').not.toMatch(/\d{11}/);
  });

  it('yer tutucu kimliğin varlığına göre seçilir: kimlik yoksa "Kimlik yok", kimlik var ama maske gelmediyse boş', () => {
    kur({ ...SOFOR, tcKimlikNoMaskeli: null, kimlikVar: false, aktif: false });
    expect(alan('tcKimlikNo').getAttribute('placeholder')).toBe('ARAC_SOFOR.KIMLIK_YOK');

    TestBed.resetTestingModule();
    kur({ ...SOFOR, tcKimlikNoMaskeli: null, kimlikVar: true });
    expect(alan('tcKimlikNo').hasAttribute('placeholder')).withContext('kimlik kayıtlıyken "Kimlik yok" yazılmaz').toBeFalse();

    TestBed.resetTestingModule();
    kur(null);
    expect(alan('tcKimlikNo').hasAttribute('placeholder')).toBeFalse();
  });

  it('düzenlemede TC boş bırakılırsa istekte tcKimlikNo alanı hiç yoktur; Aktif ve sürüm gönderilir', () => {
    kur(SOFOR);
    yaz('adSoyad', 'Ayşe Örnek Yılmaz');
    const aktif = alan('aktif');
    aktif.checked = false;
    aktif.dispatchEvent(new Event('change'));
    kaydet();
    const [id, govde] = api.guncelle.calls.mostRecent().args;
    expect(id).toBe(4);
    expect('tcKimlikNo' in govde).toBeFalse();
    expect(govde).toEqual({ adSoyad: 'Ayşe Örnek Yılmaz', aciklama: 'Gece vardiyası', aktif: false, version: 12 });
    expect(toast.success).toHaveBeenCalledOnceWith('ARAC_SOFOR.SOFOR_GUNCELLENDI');
    expect(kaydedilenler.map((s) => s.version)).toEqual([13]);
  });

  it('düzenlemede TC yeniden yazılırsa istekte gönderilir; geçersizse istek gitmez', () => {
    kur(SOFOR);
    yaz('tcKimlikNo', '1234');
    kaydet();
    expect(api.guncelle).not.toHaveBeenCalled();
    expect(kok().querySelector('.tp-alan-hatasi')!.textContent).toContain('ARAC_SOFOR.HATA_TC_GECERSIZ');

    yaz('tcKimlikNo', BASKA_TC);
    kaydet();
    expect(api.guncelle.calls.mostRecent().args[1]).toEqual({
      adSoyad: 'Ayşe Örnek', tcKimlikNo: BASKA_TC, aciklama: 'Gece vardiyası', aktif: true, version: 12,
    });
  });

  it('pencere açıldığı şoförü sabitler: kayit girdisi sonradan değişse de yazılan TC başka şoföre kaydedilmez', () => {
    kur(SOFOR);
    yaz('tcKimlikNo', BASKA_TC);
    fixture.componentRef.setInput('kayit', BASKA_SOFOR);
    fixture.componentRef.setInput('listedekiSurum', BASKA_SOFOR.version);
    fixture.detectChanges();
    expect([alan('adSoyad').value, alan('tcKimlikNo').getAttribute('placeholder')]).toEqual(['Ayşe Örnek', '*********46']);
    kaydet();
    const [id, govde] = api.guncelle.calls.mostRecent().args;
    expect([id, govde.version, govde.adSoyad, govde.tcKimlikNo]).toEqual([4, 12, 'Ayşe Örnek', BASKA_TC]);
  });

  it('409 (yeni şoför, aynı TC): mesaj pencerede gösterilir (numara yansıtılmışsa yıldızlanır); düzeltip yeniden kaydedilebilir', () => {
    kur(null);
    api.ekle.and.returnValue(of({
      isSuccess: false, statusCode: 409, error: `'${TC}' kimlik numarası başka bir şoförde kayıtlı. · Takip: abc-123`,
    }));
    yaz('adSoyad', 'Ayşe Örnek');
    yaz('tcKimlikNo', TC);
    kaydet();
    const kutu = kok().querySelector('.tp-hata')!;
    expect(kutu.getAttribute('role')).toBe('alert');
    expect(kutu.textContent).toContain("'***********' kimlik numarası başka bir şoförde kayıtlı. · Takip: abc-123");
    expect(kutu.textContent).not.toContain(TC);
    expect(kutu.querySelector('[data-yeniden-ac-notu]')).withContext('yeni kayıtta yeniden açma notu çıkmaz').toBeNull();
    expect([cakismaSayisi, kaydedilenler.length, kapanmaSayisi, kaydetDugmesi().disabled]).toEqual([1, 0, 0, false]);
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).withContext('hata pencerede gösterilir; ayrıca bildirim çıkmaz').not.toHaveBeenCalled();

    api.ekle.and.returnValue(of({ isSuccess: true, value: { ...SOFOR, id: 9 } }));
    yaz('tcKimlikNo', BASKA_TC);
    kaydet();
    expect(api.ekle).toHaveBeenCalledTimes(2);
    expect(kaydedilenler.length).toBe(1);
  });

  it('409, kayıt arada değişmiş (listedeki sürüm farklı): yeniden açma notu gösterilir ve Kaydet kapanır', () => {
    kur(SOFOR);
    api.guncelle.and.returnValue(of({ isSuccess: false, statusCode: 409, error: 'Kayıt başka biri tarafından değiştirildi.' }));
    kaydet();
    // Üst liste yenilendi: şoförün sürümü artık 13.
    fixture.componentRef.setInput('listedekiSurum', 13);
    fixture.detectChanges();
    const kutu = kok().querySelector('.tp-hata')!;
    expect(kutu.textContent).toContain('Kayıt başka biri tarafından değiştirildi.');
    expect(kutu.querySelector('[data-yeniden-ac-notu]')!.textContent).toContain('ARAC_SOFOR.CAKISMA_NOTU');
    expect([cakismaSayisi, kaydetDugmesi().disabled]).toEqual([1, true]);

    fixture.componentInstance.kaydet();
    expect(api.guncelle).withContext('eski sürümle yeniden gönderilmez').toHaveBeenCalledTimes(1);
  });

  it('409, aynı TC (düzenleme; şoförün sürümü değişmemiş): not çıkmaz, TC düzeltilip yeniden kaydedilebilir', () => {
    kur(SOFOR);
    api.guncelle.and.returnValue(of({ isSuccess: false, statusCode: 409, error: 'Bu kimlik numarası başka bir şoförde kayıtlı.' }));
    yaz('tcKimlikNo', BASKA_TC);
    kaydet();
    // Üst liste yenilendi: şoförün sürümü aynı (12).
    fixture.componentRef.setInput('listedekiSurum', 12);
    fixture.detectChanges();
    expect(kok().querySelector('.tp-hata')!.textContent).toContain('Bu kimlik numarası başka bir şoförde kayıtlı.');
    expect(kok().querySelector('[data-yeniden-ac-notu]')).toBeNull();
    expect(kaydetDugmesi().disabled).toBeFalse();

    api.guncelle.and.returnValue(of({ isSuccess: true, value: { ...SOFOR, version: 13 } }));
    yaz('tcKimlikNo', TC);
    kaydet();
    expect(api.guncelle.calls.mostRecent().args).toEqual([4, jasmine.objectContaining({ tcKimlikNo: TC, version: 12 })]);
    expect(kaydedilenler.map((s) => s.version)).toEqual([13]);
  });

  it('202 (onaya alındı) uygulanmış sayılmaz: başarı mesajı ve kayıt bildirimi yok, pencere kapanır', () => {
    kur(SOFOR);
    api.guncelle.and.returnValue(of({ isSuccess: true, statusCode: 202, value: { statusCode: 202 } as unknown as SoforDto }));
    kaydet();
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.info).toHaveBeenCalledOnceWith('ARAC_SOFOR.ONAYA_ALINDI');
    expect([kaydedilenler.length, kapanmaSayisi]).toEqual([0, 1]);
  });

  it('pencere kapanınca (Vazgeç, Esc, kayıt sonrası, bileşen kaldırılınca) yazılan TC formdan temizlenir', () => {
    let c = kur(null);
    yaz('adSoyad', 'Ayşe Örnek');
    yaz('tcKimlikNo', TC);
    kok().querySelector<HTMLButtonElement>('[data-vazgec]')!.click();
    expect([c.form().tcKimlikNo, kapanmaSayisi]).toEqual(['', 1]);

    yaz('tcKimlikNo', TC);
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect([c.form().tcKimlikNo, kapanmaSayisi]).withContext('Esc odak dışarıdayken de kapatır').toEqual(['', 2]);

    yaz('adSoyad', 'Ayşe Örnek');
    yaz('tcKimlikNo', TC);
    kaydet();
    expect([c.form().tcKimlikNo, kaydedilenler.length]).toEqual(['', 1]);

    TestBed.resetTestingModule();
    c = kur(SOFOR);
    yaz('tcKimlikNo', TC);
    fixture.destroy();
    expect(c.form().tcKimlikNo).toBe('');
  });

  it('pencere kaldırılınca odak onu açan düğmeye geri verilir', () => {
    const acan = document.createElement('button');
    document.body.appendChild(acan);
    try {
      acan.focus();
      kur(SOFOR);
      expect(document.activeElement).toBe(alan('adSoyad'));
      fixture.destroy();
      expect(document.activeElement).toBe(acan);
    } finally {
      acan.remove();
    }
  });

  it('TC tarayıcı deposuna ve konsola yazılmaz', () => {
    const depo = spyOn(Storage.prototype, 'setItem');
    const konsol = [spyOn(console, 'log'), spyOn(console, 'info'), spyOn(console, 'warn'), spyOn(console, 'error'), spyOn(console, 'debug')];
    kur(null);
    api.ekle.and.returnValue(of({ isSuccess: false, statusCode: 400, error: 'Doğrulama hatası.' }));
    yaz('adSoyad', 'Ayşe Örnek');
    yaz('tcKimlikNo', TC);
    kaydet();
    api.ekle.and.returnValue(of({ isSuccess: true, value: { ...SOFOR, id: 9 } }));
    kaydet();
    expect(api.ekle).toHaveBeenCalledTimes(2);
    const yazilanlar = [depo, ...konsol].flatMap((casus) => casus.calls.allArgs()).map((args) => JSON.stringify(args));
    expect(yazilanlar.filter((metin) => metin.includes(TC))).toEqual([]);
    expect(depo).not.toHaveBeenCalled();
  });

  describe('kimliği silinmiş şoförü aktif etme (TC zorunlu)', () => {
    const KIMLIKSIZ: SoforDto = { ...SOFOR, tcKimlikNoMaskeli: null, kimlikVar: false, aktif: false };
    const aktifYap = (acik: boolean) => {
      const anahtar = alan('aktif');
      anahtar.checked = acik;
      anahtar.dispatchEvent(new Event('change'));
      fixture.detectChanges();
    };
    const zorunluIsareti = () => alan('tcKimlikNo').closest('label')!.querySelector('span b');

    it('pasif kalırken TC boş bırakılabilir; istekte tcKimlikNo yoktur', () => {
      kur(KIMLIKSIZ);
      expect(zorunluIsareti()).toBeNull();
      kaydet();
      expect(api.guncelle).toHaveBeenCalledTimes(1);
      expect('tcKimlikNo' in api.guncelle.calls.mostRecent().args[1]).toBeFalse();
    });

    it('"Aktif" açılınca TC zorunlu olur; boşsa istemci uyarısı verilir ve istek gitmez', () => {
      kur(KIMLIKSIZ);
      aktifYap(true);
      expect(zorunluIsareti()).withContext('alan zorunlu işaretlenir').not.toBeNull();
      kaydet();
      expect(api.guncelle).not.toHaveBeenCalled();
      expect(Array.from(kok().querySelectorAll('.tp-alan-hatasi')).map((e) => e.textContent!.trim()))
        .toEqual(['ARAC_SOFOR.HATA_TC_AKTIF']);
    });

    it('TC yazılınca aktif etme isteği numarayla gönderilir', () => {
      kur(KIMLIKSIZ);
      aktifYap(true);
      yaz('tcKimlikNo', TC);
      kaydet();
      expect(api.guncelle.calls.mostRecent().args).toEqual([
        4, { adSoyad: 'Ayşe Örnek', tcKimlikNo: TC, aciklama: 'Gece vardiyası', aktif: true, version: 12 },
      ]);
    });

    it('sunucu 400 verirse (ör. kimliksiz aktif etme) mesaj pencerede gösterilir', () => {
      kur(KIMLIKSIZ);
      api.guncelle.and.returnValue(of({ isSuccess: false, statusCode: 400, error: 'Şoförü aktif etmek için TC kimlik numarası girilmelidir.' }));
      aktifYap(true);
      yaz('tcKimlikNo', TC);
      kaydet();
      expect(kok().querySelector('.tp-hata strong')?.textContent?.trim())
        .toBe('Şoförü aktif etmek için TC kimlik numarası girilmelidir.');
      expect(kaydedilenler).toEqual([]);
    });

    it('kimliği kayıtlı şoförde TC boşken aktif kalmak serbesttir', () => {
      kur(SOFOR);
      kaydet();
      expect(api.guncelle).toHaveBeenCalledTimes(1);
    });
  });
});
