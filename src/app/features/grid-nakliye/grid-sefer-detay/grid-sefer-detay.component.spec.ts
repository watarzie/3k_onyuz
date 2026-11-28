import { HttpErrorResponse, HttpHeaders, HttpResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, flushMicrotasks } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { ProjeTipi } from '../../../core/constants/enums';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { ConfirmOptions, ConfirmService } from '../../../core/services/confirm.service';
import { GridSeferService } from '../../../core/services/grid-sefer.service';
import { PermissionService } from '../../../core/services/permission.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import {
  GridSeferDetayi,
  GridSeferDurum,
  GridSeferOzeti,
  GridSevkKaydi,
  GridSevkKaydiDurum,
  GridSevkPartiTuru,
} from '../../../shared/models/index';
import { GridSeferDuzenleComponent } from '../grid-sefer-duzenle/grid-sefer-duzenle.component';
import { GridSeferKayitBaglaComponent } from '../grid-sefer-kayit-bagla/grid-sefer-kayit-bagla.component';
import { GridSeferDetayComponent } from './grid-sefer-detay.component';

@Component({ selector: 'app-grid-sefer-duzenle', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '' })
class SahteSeferDuzenleComponent {
  readonly kayit = input<GridSeferOzeti | null>(null);
  readonly guncelSurum = input<number | null>(null);
  readonly kaydedildi = output<GridSeferDetayi>();
  readonly cakisma = output<void>();
  readonly kapandi = output<void>();
}

@Component({ selector: 'app-grid-sefer-kayit-bagla', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '' })
class SahteKayitBaglaComponent {
  readonly sefer = input.required<GridSeferDetayi>();
  readonly baglandi = output<GridSeferDetayi>();
  readonly cakisma = output<void>();
  readonly kapandi = output<void>();
}

const CEVIRI: Record<string, string> = {
  'GRID_SEFER.GIZLI_KALEM_NOTU': 'Gizli {n} kalem',
  'GRID_SEFER.REVIZYON': 'Rev. {n}',
  'GRID_SEFER.SONRADAN_EKLENDI': 'Sonradan eklendi',
};

/** Sunucu biçiminde (saat dilimsiz, yerel) tarih: şu andan `gun` gün önce. */
function gunOnce(gun: number): string {
  const t = new Date(Date.now() - gun * 24 * 60 * 60 * 1000);
  const iki = (n: number) => String(n).padStart(2, '0');
  return `${t.getFullYear()}-${iki(t.getMonth() + 1)}-${iki(t.getDate())}T${iki(t.getHours())}:${iki(t.getMinutes())}:00`;
}

function kayit(degerler: Partial<GridSevkKaydi> = {}): GridSevkKaydi {
  return {
    id: 1, projeId: 10, projeNo: 'P-100', projeTipiId: ProjeTipi.Normal, cekiSatiriId: 500, barkodNo: 'BRK-1',
    urunAciklama: 'Radyatör', sandikNo: '4', birim: 'Adet', partiNo: 1, partiTuru: GridSevkPartiTuru.IlkSevk, miktar: 6,
    teslimAlinanMiktar: 0, durum: GridSevkKaydiDurum.Yolda, sevkTarihi: '2026-11-27T10:00:00', sevkEden: 'Grid Personeli',
    irsaliyeSonrasiEklendi: false, sefereEklenmeTarihi: null, sefereEkleyen: null,
    ...degerler,
  };
}

function detay(degerler: Partial<GridSeferDetayi> = {}): GridSeferDetayi {
  return {
    id: 45, seferNo: 'GS-2026-000045', durum: GridSeferDurum.Yukleniyor, aracId: 3, aracPlaka: '34 ABC 123', soforId: 7,
    soforAdSoyad: 'Ayşe <b>Örnek</b>', aciklama: null, olusturmaTarihi: '2026-11-27T08:00:00', cikisTarihi: null,
    projeSayisi: 2, kalemSayisi: 2, toplamMiktar: 9, teslimAlinanMiktar: 0, yoldaKalemSayisi: 2, version: 11,
    iptalGerekcesi: null, olusturan: 'Yönetici', cikaran: null, gizliKalemSayisi: 0, irsaliyeNo: null, irsaliyeTarihi: null,
    irsaliyeRevizyonNo: 0,
    kayitlar: [
      kayit(),
      kayit({ id: 2, partiNo: 2, durum: GridSevkKaydiDurum.GeriAlindi, miktar: 1 }),
      kayit({ id: 3, projeId: 20, projeNo: 'S-200', projeTipiId: ProjeTipi.Saha, miktar: 3 }),
    ],
    ...degerler,
  };
}

describe('GridSeferDetayComponent', () => {
  let api: jasmine.SpyObj<GridSeferService>;
  let confirm: jasmine.SpyObj<ConfirmService>;
  let toast: jasmine.SpyObj<ToastService>;
  let fixture: ComponentFixture<GridSeferDetayComponent>;
  let erisim: Set<string>;

  function kur(sefer: GridSeferDetayi, yazma = true): GridSeferDetayComponent {
    api = jasmine.createSpyObj<GridSeferService>('GridSeferService', [
      'detay', 'yolaCikti', 'iptal', 'irsaliye', 'seferRaporu', 'downloadErrorMessage',
    ]);
    confirm = jasmine.createSpyObj<ConfirmService>('ConfirmService', ['ask']);
    toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error', 'info']);
    api.detay.and.returnValue(of({ isSuccess: true, value: sefer }));
    confirm.ask.and.resolveTo(true);
    TestBed.configureTestingModule({
      imports: [GridSeferDetayComponent],
      providers: [
        provideRouter([]),
        { provide: GridSeferService, useValue: api },
        { provide: ConfirmService, useValue: confirm },
        { provide: ToastService, useValue: toast },
        {
          provide: PermissionService,
          useValue: {
            hasAccess: (kod: string) => erisim.has(kod),
            canWrite: (kod: string) => yazma && kod === YETKI.GRID_NAKLIYE.GRID_SEFERLERI,
            isReadOnly: () => !yazma,
          },
        },
        {
          provide: TranslationService,
          useValue: { currentLang: signal('tr'), translate: (a: string) => CEVIRI[a] ?? a },
        },
        {
          provide: ActivatedRoute,
          useValue: { paramMap: new BehaviorSubject(convertToParamMap({ id: '45' })), snapshot: { data: {} } },
        },
      ],
    });
    TestBed.overrideComponent(GridSeferDetayComponent, {
      remove: { imports: [GridSeferDuzenleComponent, GridSeferKayitBaglaComponent] },
      add: { imports: [SahteSeferDuzenleComponent, SahteKayitBaglaComponent] },
    });
    fixture = TestBed.createComponent(GridSeferDetayComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  const kok = () => fixture.nativeElement as HTMLElement;
  const dugme = (ad: string) => kok().querySelector<HTMLButtonElement>(`[data-${ad}]`);

  beforeEach(() => (erisim = new Set([YETKI.GRID_NAKLIYE.GRID_SEFERLERI, YETKI.SANDIK.GRID_MODULU])));

  it('detayı rota kimliğiyle yükler; başlıkta sefer no ve durum, bilgilerde plaka ve şoför düz metin görünür', () => {
    kur(detay());
    expect(api.detay).toHaveBeenCalledOnceWith(45);
    expect(kok().querySelector('h2')?.textContent).toContain('GS-2026-000045');
    expect(kok().querySelector('[data-sefer-durum]')?.textContent?.trim()).toBe('GRID_SEFER.DURUM_YUKLENIYOR');
    expect(kok().querySelector('[data-plaka]')?.textContent?.trim()).toBe('34 ABC 123');
    expect(kok().querySelector('[data-sofor]')?.textContent?.trim()).toBe('Ayşe <b>Örnek</b>');
  });

  it('kayıtlar proje proje gruplanır; Grid bağlantısı yalnız o tipin Grid R izni varsa verilir', () => {
    kur(detay());
    const gruplar = Array.from(kok().querySelectorAll('[data-proje-grubu]'));
    expect(gruplar.map((g) => g.querySelector('a')?.getAttribute('href') ?? g.querySelector('[data-proje-metin]')?.textContent?.trim()))
      .toEqual(['/grid/10', 'S-200']);
  });

  it('geri alınan kayıtlar varsayılan gizlidir; anahtar açılınca soluk gösterilir', () => {
    kur(detay());
    expect(kok().querySelectorAll('[data-kayit]').length).toBe(2);
    const anahtar = kok().querySelector<HTMLInputElement>('[data-geri-alinanlar]')!;
    expect(anahtar.closest('label')?.textContent).toContain('(1)');
    anahtar.checked = true;
    anahtar.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    const satirlar = Array.from(kok().querySelectorAll('[data-kayit]'));
    expect(satirlar.map((s) => s.classList.contains('gsd-satir--geri'))).toEqual([false, true, false]);
    expect(satirlar[1].querySelectorAll('td')[4].textContent?.trim())
      .withContext('geri alınan miktar "gitti" gibi okunmaz').toBe('GRID_SEFER.GERI_ALINAN_MIKTAR: 1 Adet');
    expect(satirlar[0].querySelectorAll('td')[4].textContent?.trim()).toBe('6 Adet');
  });

  it('gizli kalem varsa tablonun üstünde not çıkar; yoksa çıkmaz', () => {
    kur(detay({ gizliKalemSayisi: 3 }));
    expect(kok().querySelector('[data-gizli-kalem-notu]')?.textContent?.trim()).toBe('Gizli 3 kalem');
    TestBed.resetTestingModule();
    kur(detay());
    expect(kok().querySelector('[data-gizli-kalem-notu]')).toBeNull();
  });

  it('sandık no boşsa "—" gösterilir', () => {
    kur(detay({ kayitlar: [kayit({ sandikNo: '' })] }));
    expect(kok().querySelector('[data-kayit]')!.querySelectorAll('td')[2].textContent?.trim()).toBe('—');
  });

  it('W yoksa işlem düğmeleri görünmez', () => {
    kur(detay(), false);
    expect([dugme('duzenle'), dugme('iptal'), dugme('yola-cikti')]).toEqual([null, null, null]);
  });

  it('Yukleniyor seferde: Yola çıktı yoldaki kayıtla açık, İptal etkin kayıt varken kapalı', () => {
    kur(detay());
    expect([dugme('duzenle')!.disabled, dugme('yola-cikti')!.disabled, dugme('iptal')!.disabled]).toEqual([false, false, true]);
  });

  it('yoldaki kaydı olmayan seferde Yola çıktı kapalı; etkin kaydı yokken İptal açık', () => {
    kur(detay({ kayitlar: [kayit({ durum: GridSevkKaydiDurum.GeriAlindi })] }));
    expect([dugme('yola-cikti')!.disabled, dugme('iptal')!.disabled]).toEqual([true, false]);
  });

  it('Yolda ya da İptal seferde işlem düğmeleri yoktur', () => {
    kur(detay({ durum: GridSeferDurum.Yolda, cikisTarihi: '2026-11-27T11:00:00', cikaran: 'Grid Şefi' }));
    expect([dugme('duzenle'), dugme('iptal'), dugme('yola-cikti')]).toEqual([null, null, null]);
  });

  it('Yola çıktı onay penceresinden sonra sürümle gönderilir; yanıt detayı yeniler', fakeAsync(() => {
    const c = kur(detay());
    api.yolaCikti.and.returnValue(of({ isSuccess: true, value: detay({ durum: GridSeferDurum.Yolda, version: 12 }) }));
    dugme('yola-cikti')!.click();
    flushMicrotasks();
    const secenek = confirm.ask.calls.mostRecent().args[0] as ConfirmOptions;
    expect(secenek.message).toContain('GS-2026-000045');
    expect(api.yolaCikti).toHaveBeenCalledOnceWith(45, { version: 11, kalemSayisi: 2, toplamMiktar: 9 });
    expect(c.detay()?.durum).toBe(GridSeferDurum.Yolda);
    expect(toast.success).toHaveBeenCalledOnceWith('GRID_SEFER.YOLA_CIKTI_TAMAM');
  }));

  it('onay penceresinde vazgeçilirse istek gitmez', fakeAsync(() => {
    kur(detay());
    confirm.ask.and.resolveTo(false);
    dugme('yola-cikti')!.click();
    flushMicrotasks();
    expect(api.yolaCikti).not.toHaveBeenCalled();
  }));

  it('Yola çıktı 409 dönerse sunucu mesajı gösterilir ve detay yeniden yüklenir', fakeAsync(() => {
    kur(detay());
    api.yolaCikti.and.returnValue(of({ isSuccess: false, statusCode: 409, error: 'Sefer arada değişti.' }));
    dugme('yola-cikti')!.click();
    flushMicrotasks();
    expect(toast.error).toHaveBeenCalledOnceWith('Sefer arada değişti.');
    expect(api.detay).toHaveBeenCalledTimes(2);
  }));

  describe('iptal', () => {
    const bosSefer = () => detay({ kayitlar: [], kalemSayisi: 0, projeSayisi: 0, toplamMiktar: 0, yoldaKalemSayisi: 0 });
    const gerekceYaz = (metin: string) => {
      const kutu = kok().querySelector<HTMLTextAreaElement>('[data-iptal-gerekcesi-kutu]')!;
      kutu.value = metin;
      kutu.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };

    it('gerekçe 5 karakterden kısaysa istek gitmez ve uyarı gösterilir', () => {
      kur(bosSefer());
      dugme('iptal')!.click();
      fixture.detectChanges();
      gerekceYaz(' abc ');
      dugme('iptal-onayla')!.click();
      fixture.detectChanges();
      expect(api.iptal).not.toHaveBeenCalled();
      expect(kok().querySelector('[data-gerekce-hatasi]')).not.toBeNull();
      expect(kok().querySelector('[data-iptal-gerekcesi-kutu]')!.getAttribute('maxlength')).toBe('500');
    });

    it('geçerli gerekçe kırpılarak sürümle gönderilir; başarıda pencere kapanır', () => {
      const c = kur(bosSefer());
      api.iptal.and.returnValue(of({ isSuccess: true, value: { ...bosSefer(), durum: GridSeferDurum.Iptal, iptalGerekcesi: 'Araç arızalandı', version: 12 } }));
      dugme('iptal')!.click();
      fixture.detectChanges();
      gerekceYaz('  Araç arızalandı ');
      dugme('iptal-onayla')!.click();
      fixture.detectChanges();
      expect(api.iptal).toHaveBeenCalledOnceWith(45, 'Araç arızalandı', 11);
      expect(kok().querySelector('[data-iptal-penceresi]')).toBeNull();
      expect(c.detay()?.durum).toBe(GridSeferDurum.Iptal);
      expect(kok().querySelector('[data-iptal-gerekcesi]')?.textContent?.trim()).toBe('Araç arızalandı');
    });

    it('409 (arada kayıt eklendi) pencereyi kapatır, mesajı gösterir ve detayı yeniden yükler', () => {
      kur(bosSefer());
      api.iptal.and.returnValue(of({ isSuccess: false, statusCode: 409, error: 'Seferde etkin kayıt var.' }));
      dugme('iptal')!.click();
      fixture.detectChanges();
      gerekceYaz('Araç arızalandı');
      dugme('iptal-onayla')!.click();
      fixture.detectChanges();
      expect(toast.error).toHaveBeenCalledOnceWith('Seferde etkin kayıt var.');
      expect(kok().querySelector('[data-iptal-penceresi]')).toBeNull();
      expect(api.detay).toHaveBeenCalledTimes(2);
    });

    it('400 doğrulama hatası pencerede kalır', () => {
      kur(bosSefer());
      api.iptal.and.returnValue(of({ isSuccess: false, statusCode: 400, error: 'Gerekçe geçersiz.' }));
      dugme('iptal')!.click();
      fixture.detectChanges();
      gerekceYaz('Araç arızalandı');
      dugme('iptal-onayla')!.click();
      fixture.detectChanges();
      expect(kok().querySelector('[data-iptal-penceresi] .tp-hata')?.textContent?.trim()).toBe('Gerekçe geçersiz.');
    });
  });

  it('Düzenle penceresi seferin kendisi ve güncel sürümüyle açılır; kayıt dönünce detay yenilenir', () => {
    const c = kur(detay());
    dugme('duzenle')!.click();
    fixture.detectChanges();
    const pencere = fixture.debugElement.query((d) => d.componentInstance instanceof SahteSeferDuzenleComponent)
      .componentInstance as SahteSeferDuzenleComponent;
    expect([pencere.kayit()?.id, pencere.guncelSurum()]).toEqual([45, 11]);
    pencere.kaydedildi.emit(detay({ soforAdSoyad: 'Yeni Şoför', version: 12 }));
    fixture.detectChanges();
    expect(c.duzenlePencere()).toBeFalse();
    expect(kok().querySelector('[data-sofor]')?.textContent?.trim()).toBe('Yeni Şoför');
  });

  describe('irsaliye ve raporlar', () => {
    const yolda = (degerler: Partial<GridSeferDetayi> = {}) => detay({
      durum: GridSeferDurum.Yolda, cikisTarihi: gunOnce(1), cikaran: 'Grid Şefi', irsaliyeNo: 'IRS-2026-000012',
      irsaliyeTarihi: '2026-11-27T11:30:00', irsaliyeRevizyonNo: 2, ...degerler,
    });
    let indirilen: string[];

    beforeEach(() => {
      indirilen = [];
      spyOn(URL, 'createObjectURL').and.returnValue('blob:sefer');
      spyOn(URL, 'revokeObjectURL');
      spyOn(HTMLAnchorElement.prototype, 'click').and.callFake(function (this: HTMLAnchorElement) {
        indirilen.push(this.download);
      });
    });

    it('yola çıkmış seferde irsaliye no, tarih ve "Rev. N" gösterilir; ilk kesimde (Rev. 0) revizyon yazılmaz', () => {
      kur(yolda());
      expect(kok().querySelector('[data-irsaliye-no]')?.textContent?.trim()).toBe('IRS-2026-000012');
      expect(kok().querySelector('[data-revizyon]')?.textContent?.trim()).toBe('Rev. 2');
      expect(kok().querySelector('[data-irsaliye-tarihi]')?.textContent).toContain('27.11.2026 11:30');
      TestBed.resetTestingModule();
      kur(yolda({ irsaliyeRevizyonNo: 0 }));
      expect(kok().querySelector('[data-revizyon]')).toBeNull();
    });

    it('Yükleniyor seferde irsaliye henüz yoktur ("yola çıkınca verilir")', () => {
      kur(detay());
      expect(kok().querySelector('[data-irsaliye-no]')).toBeNull();
      expect(kok().querySelector('[data-irsaliye-yok]')?.textContent?.trim()).toBe('GRID_SEFER.IRSALIYE_YOK');
    });

    it('"İrsaliye (PDF)" yalnız Yolda seferde ve grid-sefer-irsaliye R ile görünür; W gerekmez', () => {
      erisim.add(YETKI.GRID_NAKLIYE.GRID_SEFER_IRSALIYE);
      kur(yolda(), false);
      expect(dugme('irsaliye-pdf')).withContext('Yolda + izin, W yok').not.toBeNull();
      TestBed.resetTestingModule();
      kur(detay());
      expect(dugme('irsaliye-pdf')).withContext('Yükleniyor').toBeNull();
      TestBed.resetTestingModule();
      kur(yolda({ durum: GridSeferDurum.Iptal }));
      expect(dugme('irsaliye-pdf')).withContext('İptal').toBeNull();
      TestBed.resetTestingModule();
      erisim.delete(YETKI.GRID_NAKLIYE.GRID_SEFER_IRSALIYE);
      kur(yolda());
      expect(dugme('irsaliye-pdf')).withContext('izin yok').toBeNull();
    });

    it('"Sefer raporu (PDF)" grid-seferleri R ile her durumda görünür; W gerekmez', () => {
      for (const sefer of [detay(), yolda(), yolda({ durum: GridSeferDurum.Iptal })]) {
        kur(sefer, false);
        expect(dugme('sefer-raporu')).withContext(`durum ${sefer.durum}`).not.toBeNull();
        TestBed.resetTestingModule();
      }
    });

    it('irsaliye seferin kimliğiyle istenir ve sunucunun dosya adıyla kaydedilir', () => {
      erisim.add(YETKI.GRID_NAKLIYE.GRID_SEFER_IRSALIYE);
      kur(yolda());
      api.irsaliye.and.returnValue(of(new HttpResponse({
        body: new Blob(['%PDF']),
        headers: new HttpHeaders({ 'Content-Disposition': 'attachment; filename="Irsaliye_IRS-2026-000012_20261128.pdf"' }),
      })));
      dugme('irsaliye-pdf')!.click();
      expect(api.irsaliye).toHaveBeenCalledOnceWith(45);
      expect(indirilen).toEqual(['Irsaliye_IRS-2026-000012_20261128.pdf']);
    });

    it('sefer raporu başlık yoksa varsayılan adla kaydedilir', () => {
      kur(detay());
      api.seferRaporu.and.returnValue(of(new HttpResponse({ body: new Blob(['%PDF']) })));
      dugme('sefer-raporu')!.click();
      expect(api.seferRaporu).toHaveBeenCalledOnceWith(45);
      expect(indirilen).toEqual(['Sefer_GS-2026-000045.pdf']);
    });

    it('irsaliye 429 dönerse bekleme mesajı gösterilir (sunucu mesajı öncelikli), detay yeniden yüklenmez', fakeAsync(() => {
      erisim.add(YETKI.GRID_NAKLIYE.GRID_SEFER_IRSALIYE);
      kur(yolda());
      api.irsaliye.and.returnValue(throwError(() => new HttpErrorResponse({ status: 429, error: new Blob(['{}']) })));
      api.downloadErrorMessage.and.callFake(async (_hata: unknown, varsayilan: string) => varsayilan);
      dugme('irsaliye-pdf')!.click();
      flushMicrotasks();
      expect(api.downloadErrorMessage.calls.mostRecent().args[1]).toBe('GRID_SEFER.INDIRME_SINIRI');
      expect(toast.error).toHaveBeenCalledOnceWith('GRID_SEFER.INDIRME_SINIRI');
      expect(api.detay).toHaveBeenCalledTimes(1);
      expect(fixture.componentInstance.indiriliyor()).toBeNull();
    }));

    it('irsaliye 409 dönerse sunucu mesajı gösterilir ve detay yeniden yüklenir', fakeAsync(() => {
      erisim.add(YETKI.GRID_NAKLIYE.GRID_SEFER_IRSALIYE);
      kur(yolda());
      api.irsaliye.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409 })));
      api.downloadErrorMessage.and.resolveTo('Sefer yolda değil.');
      dugme('irsaliye-pdf')!.click();
      flushMicrotasks();
      expect(api.downloadErrorMessage.calls.mostRecent().args[1]).toBe('GRID_SEFER.IRSALIYE_HATA');
      expect(toast.error).toHaveBeenCalledOnceWith('Sefer yolda değil.');
      expect(api.detay).toHaveBeenCalledTimes(2);
    }));

    it('indirme hata metnindeki 11 haneli diziler (TC) maskelenir', fakeAsync(() => {
      erisim.add(YETKI.GRID_NAKLIYE.GRID_SEFER_IRSALIYE);
      kur(yolda());
      api.irsaliye.and.returnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
      api.downloadErrorMessage.and.resolveTo('Şoför 12345678901 için belge üretilemedi.');
      dugme('irsaliye-pdf')!.click();
      flushMicrotasks();
      expect(toast.error).toHaveBeenCalledOnceWith('Şoför *********** için belge üretilemedi.');
    }));

    it('irsaliyeden sonra eklenen kayıt satırında tarih ve ekleyenle "Sonradan eklendi" rozeti çıkar', () => {
      kur(yolda({
        kayitlar: [
          kayit(),
          kayit({ id: 4, cekiSatiriId: 501, irsaliyeSonrasiEklendi: true, sefereEklenmeTarihi: '2026-11-28T14:05:00', sefereEkleyen: 'Ali Veli' }),
        ],
      }));
      const satirlar = Array.from(kok().querySelectorAll('[data-kayit]'));
      expect(satirlar.map((s) => s.querySelector('[data-sonradan-eklendi]')?.textContent?.trim() ?? null))
        .toEqual([null, 'Sonradan eklendi 28.11.2026 14:05 · Ali Veli']);
    });
  });

  describe('sevk kaydı bağla', () => {
    it('W ile Yükleniyor seferde ve çıkışı 30 gün içindeki Yolda seferde sunulur', () => {
      kur(detay());
      expect(dugme('kayit-bagla')).withContext('Yükleniyor').not.toBeNull();
      TestBed.resetTestingModule();
      kur(detay({ durum: GridSeferDurum.Yolda, cikisTarihi: gunOnce(29), irsaliyeNo: 'IRS-2026-000012' }));
      expect(dugme('kayit-bagla')).withContext('29 gün önce çıkmış').not.toBeNull();
    });

    it('W yoksa, 30 günü aşmış Yolda seferde ya da İptal seferde sunulmaz', () => {
      kur(detay(), false);
      expect(dugme('kayit-bagla')).withContext('W yok').toBeNull();
      TestBed.resetTestingModule();
      kur(detay({ durum: GridSeferDurum.Yolda, cikisTarihi: gunOnce(31), irsaliyeNo: 'IRS-2026-000012' }));
      expect(dugme('kayit-bagla')).withContext('31 gün önce çıkmış').toBeNull();
      TestBed.resetTestingModule();
      kur(detay({ durum: GridSeferDurum.Iptal, kayitlar: [] }));
      expect(dugme('kayit-bagla')).withContext('İptal').toBeNull();
    });

    function pencere(): SahteKayitBaglaComponent | null {
      return fixture.debugElement.query((d) => d.componentInstance instanceof SahteKayitBaglaComponent)
        ?.componentInstance as SahteKayitBaglaComponent ?? null;
    }

    it('pencere seferin güncel detayıyla açılır; bağlanınca kapanır ve detay sunucunun döndürdüğüyle yenilenir', () => {
      const c = kur(detay());
      dugme('kayit-bagla')!.click();
      fixture.detectChanges();
      expect([pencere()?.sefer().id, pencere()?.sefer().version]).toEqual([45, 11]);
      pencere()!.baglandi.emit(detay({ version: 12, kalemSayisi: 3 }));
      fixture.detectChanges();
      expect(pencere()).toBeNull();
      expect([c.detay()?.version, c.detay()?.kalemSayisi]).toEqual([12, 3]);
      expect(api.detay).toHaveBeenCalledTimes(1);
    });

    it('bağlama 409 verince pencere kapanır ve detay yeniden yüklenir', () => {
      kur(detay());
      dugme('kayit-bagla')!.click();
      fixture.detectChanges();
      pencere()!.cakisma.emit();
      fixture.detectChanges();
      expect(pencere()).toBeNull();
      expect(api.detay).toHaveBeenCalledTimes(2);
    });
  });

  it('404: "Sefer bulunamadı" gösterilir', () => {
    api = jasmine.createSpyObj<GridSeferService>('GridSeferService', ['detay']);
    kur(detay());
    api.detay.and.returnValue(of({ isSuccess: false, statusCode: 404, error: 'Bulunamadı' }));
    fixture.componentInstance.yukle();
    fixture.detectChanges();
    expect(kok().textContent).toContain('GRID_SEFER.BULUNAMADI');
  });
});
