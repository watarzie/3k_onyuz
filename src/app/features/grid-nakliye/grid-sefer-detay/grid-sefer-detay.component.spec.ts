import { HttpErrorResponse, HttpHeaders, HttpResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, flushMicrotasks } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { ProjeTipi } from '../../../core/constants/enums';
import { YETKI } from '../../../core/constants/yetki-kodlari';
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
import { GridSeferDetayComponent } from './grid-sefer-detay.component';

@Component({ selector: 'app-grid-sefer-duzenle', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '' })
class SahteSeferDuzenleComponent {
  readonly kayit = input.required<GridSeferOzeti>();
  readonly guncelSurum = input<number | null>(null);
  readonly kaydedildi = output<GridSeferDetayi>();
  readonly cakisma = output<void>();
  readonly kapandi = output<void>();
}

const CEVIRI: Record<string, string> = {
  'GRID_SEFER.GIZLI_KALEM_NOTU': 'Gizli {n} kalem',
  'GRID_SEFER.REVIZYON': 'Rev. {n}',
  'GRID_SEFER.SONRADAN_EKLENDI': 'Sonradan eklendi',
  'GRID_SEFER.REV_EKLENDI': "Rev. {n}'de eklendi",
  'GRID_SEFER.EXCEL_TUMU': 'Tüm kalemler',
  'GRID_SEFER.EXCEL_REV_EKLERI': 'Rev. {n} ekleri',
};

function kayit(degerler: Partial<GridSevkKaydi> = {}): GridSevkKaydi {
  return {
    id: 1, projeId: 10, projeNo: 'P-100', projeTipiId: ProjeTipi.Normal, cekiSatiriId: 500, barkodNo: 'BRK-1',
    urunAciklama: 'Radyatör', sandikNo: '4', birim: 'Adet', partiNo: 1, partiTuru: GridSevkPartiTuru.IlkSevk, miktar: 6,
    teslimAlinanMiktar: 0, durum: GridSevkKaydiDurum.Yolda, sevkTarihi: '2026-11-27T10:00:00', sevkEden: 'Grid Personeli',
    irsaliyeSonrasiEklendi: false, sefereEklenmeTarihi: null, sefereEkleyen: null, eklendigiRevizyonNo: 0,
    ...degerler,
  };
}

/** Grid Sahası'nda irsaliye oluşturulunca açılan sefer: doğrudan Yolda ve irsaliye numaralı. */
function detay(degerler: Partial<GridSeferDetayi> = {}): GridSeferDetayi {
  return {
    id: 45, seferNo: 'GS-2026-000045', durum: GridSeferDurum.Yolda, aracId: 3, aracPlaka: '34 ABC 123', soforId: 7,
    soforAdSoyad: 'Ayşe <b>Örnek</b>', aciklama: null, olusturmaTarihi: '2026-11-27T08:00:00', cikisTarihi: '2026-11-27T08:00:00',
    projeSayisi: 2, kalemSayisi: 2, toplamMiktar: 9, teslimAlinanMiktar: 0, yoldaKalemSayisi: 2, version: 11,
    iptalGerekcesi: null, olusturan: 'Yönetici', cikaran: 'Yönetici', gizliKalemSayisi: 0, irsaliyeNo: 'IRS-2026-000012',
    irsaliyeTarihi: '2026-11-27T08:00:00', irsaliyeRevizyonNo: 0, ekRevizyonlari: [],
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
  let toast: jasmine.SpyObj<ToastService>;
  let fixture: ComponentFixture<GridSeferDetayComponent>;
  let erisim: Set<string>;

  function kur(sefer: GridSeferDetayi, yazma = true): GridSeferDetayComponent {
    api = jasmine.createSpyObj<GridSeferService>('GridSeferService', [
      'detay', 'iptal', 'irsaliye', 'irsaliyeExcel', 'seferRaporu', 'downloadErrorMessage',
    ]);
    toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error', 'info']);
    api.detay.and.returnValue(of({ isSuccess: true, value: sefer }));
    TestBed.configureTestingModule({
      imports: [GridSeferDetayComponent],
      providers: [
        provideRouter([]),
        { provide: GridSeferService, useValue: api },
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
      remove: { imports: [GridSeferDuzenleComponent] },
      add: { imports: [SahteSeferDuzenleComponent] },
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
    expect(kok().querySelector('[data-sefer-durum]')?.textContent?.trim()).toBe('GRID_SEFER.DURUM_YOLDA');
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

  it('kaldırılan işlemler yoktur: Yola çıktı ve Sevk kaydı bağla', () => {
    kur(detay());
    expect([dugme('yola-cikti'), dugme('kayit-bagla')]).toEqual([null, null]);
    expect(kok().querySelector('app-grid-sefer-kayit-bagla')).toBeNull();
  });

  it('W yoksa Düzenle ve İptal görünmez', () => {
    kur(detay(), false);
    expect([dugme('duzenle'), dugme('iptal')]).toEqual([null, null]);
  });

  it('Yolda seferde Düzenle açık; etkin kayıt varken İptal kapalı ve koşul ipucu taşır', () => {
    kur(detay());
    expect([dugme('duzenle')!.disabled, dugme('iptal')!.disabled]).toEqual([false, true]);
    expect(dugme('iptal')!.title).toBe('GRID_SEFER.IPTAL_KOSULU');
  });

  it('etkin kaydı yokken İptal açık; görünmeyen (gizli) etkin kalem varsa kapalı', () => {
    kur(detay({ kayitlar: [kayit({ durum: GridSevkKaydiDurum.GeriAlindi })] }));
    expect(dugme('iptal')!.disabled).toBeFalse();
    TestBed.resetTestingModule();
    kur(detay({ kayitlar: [], gizliKalemSayisi: 2 }));
    expect(dugme('iptal')!.disabled).toBeTrue();
  });

  it('İptal edilmiş seferde Düzenle ve İptal yoktur', () => {
    kur(detay({ durum: GridSeferDurum.Iptal, kayitlar: [] }));
    expect([dugme('duzenle'), dugme('iptal')]).toEqual([null, null]);
  });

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

    it('202 (onaya alındı): bilgi verilir, pencere kapanır; detay ve başarı mesajı değişmez', () => {
      const c = kur(bosSefer());
      api.iptal.and.returnValue(of({ isSuccess: true, statusCode: 202, value: { statusCode: 202 } as unknown as GridSeferDetayi }));
      dugme('iptal')!.click();
      fixture.detectChanges();
      gerekceYaz('Araç arızalandı');
      dugme('iptal-onayla')!.click();
      fixture.detectChanges();
      expect(toast.info).toHaveBeenCalledOnceWith('GRID_SEFER.ONAYA_ALINDI');
      expect(toast.success).not.toHaveBeenCalled();
      expect(c.detay()?.durum).toBe(GridSeferDurum.Yolda);
      expect(kok().querySelector('[data-iptal-penceresi]')).toBeNull();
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

  it('Düzenle penceresi seferin kendisi ve güncel sürümüyle açılır; kayıt dönünce detay (yeni revizyon) yenilenir', () => {
    const c = kur(detay());
    dugme('duzenle')!.click();
    fixture.detectChanges();
    const pencere = fixture.debugElement.query((d) => d.componentInstance instanceof SahteSeferDuzenleComponent)
      .componentInstance as SahteSeferDuzenleComponent;
    expect([pencere.kayit().id, pencere.guncelSurum()]).toEqual([45, 11]);
    pencere.kaydedildi.emit(detay({ soforAdSoyad: 'Yeni Şoför', version: 12, irsaliyeRevizyonNo: 1 }));
    fixture.detectChanges();
    expect(c.duzenlePencere()).toBeFalse();
    expect(kok().querySelector('[data-sofor]')?.textContent?.trim()).toBe('Yeni Şoför');
    expect(kok().querySelector('[data-revizyon]')?.textContent?.trim()).toBe('Rev. 1');
  });

  describe('irsaliye ve raporlar', () => {
    let indirilen: string[];

    beforeEach(() => {
      indirilen = [];
      spyOn(URL, 'createObjectURL').and.returnValue('blob:sefer');
      spyOn(URL, 'revokeObjectURL');
      spyOn(HTMLAnchorElement.prototype, 'click').and.callFake(function (this: HTMLAnchorElement) {
        indirilen.push(this.download);
      });
    });

    it('irsaliye no, tarih ve "Rev. N" gösterilir; ilk kesimde (Rev. 0) revizyon yazılmaz', () => {
      kur(detay({ irsaliyeRevizyonNo: 2 }));
      expect(kok().querySelector('[data-irsaliye-no]')?.textContent?.trim()).toBe('IRS-2026-000012');
      expect(kok().querySelector('[data-revizyon]')?.textContent?.trim()).toBe('Rev. 2');
      expect(kok().querySelector('[data-irsaliye-tarihi]')?.textContent).toContain('27.11.2026 08:00');
      TestBed.resetTestingModule();
      kur(detay());
      expect(kok().querySelector('[data-revizyon]')).toBeNull();
    });

    it('eski Yükleniyor seferde irsaliye yoktur; Excel ve PDF sunulmaz', () => {
      erisim.add(YETKI.GRID_NAKLIYE.GRID_SEFER_IRSALIYE);
      kur(detay({ durum: GridSeferDurum.Yukleniyor, irsaliyeNo: null, irsaliyeTarihi: null, cikisTarihi: null }));
      expect(kok().querySelector('[data-irsaliye-yok]')?.textContent?.trim()).toBe('GRID_SEFER.IRSALIYE_YOK');
      expect([dugme('irsaliye-excel'), dugme('irsaliye-pdf')]).toEqual([null, null]);
    });

    it('"İrsaliye Excel" grid-seferleri R ile Yolda seferde görünür (W gerekmez); ilk kesimde kapsam seçimi yok', () => {
      kur(detay(), false);
      expect(dugme('irsaliye-excel')).not.toBeNull();
      expect(kok().querySelector('[data-excel-revizyon]')).toBeNull();
      TestBed.resetTestingModule();
      erisim.delete(YETKI.GRID_NAKLIYE.GRID_SEFERLERI);
      kur(detay());
      expect(dugme('irsaliye-excel')).withContext('R yok').toBeNull();
      TestBed.resetTestingModule();
      erisim.add(YETKI.GRID_NAKLIYE.GRID_SEFERLERI);
      kur(detay({ durum: GridSeferDurum.Iptal }));
      expect(dugme('irsaliye-excel')).withContext('İptal').toBeNull();
    });

    it('Excel tüm kalemler için revizyonsuz, "Rev. N ekleri" (yalnız ek kalemli revizyonlar) seçilince o revizyonla istenir', () => {
      kur(detay({ irsaliyeRevizyonNo: 3, ekRevizyonlari: [1, 2] }));
      const secim = kok().querySelector<HTMLSelectElement>('[data-excel-revizyon]')!;
      expect(Array.from(secim.options).map((o) => o.textContent?.trim())).toEqual(['Tüm kalemler', 'Rev. 1 ekleri', 'Rev. 2 ekleri']);
      api.irsaliyeExcel.and.returnValue(of(new HttpResponse({ body: new Blob(['x']) })));
      dugme('irsaliye-excel')!.click();
      expect(api.irsaliyeExcel.calls.mostRecent().args).toEqual([45, null]);
      expect(indirilen).toEqual(['Irsaliye_Kalemleri_IRS-2026-000012.xlsx']);

      secim.value = '2';
      secim.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      dugme('irsaliye-excel')!.click();
      expect(api.irsaliyeExcel.calls.mostRecent().args).toEqual([45, 2]);
      expect(indirilen[1]).toBe('Irsaliye_Kalemleri_IRS-2026-000012_Rev2.xlsx');
    });

    it('Excel sunucunun Content-Disposition adıyla kaydedilir', () => {
      kur(detay());
      api.irsaliyeExcel.and.returnValue(of(new HttpResponse({
        body: new Blob(['x']),
        headers: new HttpHeaders({ 'Content-Disposition': 'attachment; filename="Irsaliye_Kalemleri_IRS-2026-000012_20261203.xlsx"' }),
      })));
      dugme('irsaliye-excel')!.click();
      expect(indirilen).toEqual(['Irsaliye_Kalemleri_IRS-2026-000012_20261203.xlsx']);
    });

    it('"İrsaliye (PDF)" yalnız Yolda seferde ve grid-sefer-irsaliye R ile görünür; W gerekmez', () => {
      erisim.add(YETKI.GRID_NAKLIYE.GRID_SEFER_IRSALIYE);
      kur(detay(), false);
      expect(dugme('irsaliye-pdf')).withContext('Yolda + izin, W yok').not.toBeNull();
      TestBed.resetTestingModule();
      kur(detay({ durum: GridSeferDurum.Iptal }));
      expect(dugme('irsaliye-pdf')).withContext('İptal').toBeNull();
      TestBed.resetTestingModule();
      erisim.delete(YETKI.GRID_NAKLIYE.GRID_SEFER_IRSALIYE);
      kur(detay());
      expect(dugme('irsaliye-pdf')).withContext('izin yok').toBeNull();
    });

    it('"Sefer raporu (PDF)" grid-seferleri R ile her durumda görünür; W gerekmez', () => {
      for (const sefer of [detay(), detay({ durum: GridSeferDurum.Iptal })]) {
        kur(sefer, false);
        expect(dugme('sefer-raporu')).withContext(`durum ${sefer.durum}`).not.toBeNull();
        TestBed.resetTestingModule();
      }
    });

    it('irsaliye seferin kimliğiyle istenir ve sunucunun dosya adıyla kaydedilir', () => {
      erisim.add(YETKI.GRID_NAKLIYE.GRID_SEFER_IRSALIYE);
      kur(detay());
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
      kur(detay());
      api.irsaliye.and.returnValue(throwError(() => new HttpErrorResponse({ status: 429, error: new Blob(['{}']) })));
      api.downloadErrorMessage.and.callFake(async (_hata: unknown, varsayilan: string) => varsayilan);
      dugme('irsaliye-pdf')!.click();
      flushMicrotasks();
      expect(api.downloadErrorMessage.calls.mostRecent().args[1]).toBe('GRID_SEFER.INDIRME_SINIRI');
      expect(toast.error).toHaveBeenCalledOnceWith('GRID_SEFER.INDIRME_SINIRI');
      expect(api.detay).toHaveBeenCalledTimes(1);
      expect(fixture.componentInstance.indiriliyor()).toBeNull();
    }));

    it('yetkisiz tipte kalem varken "Tüm kalemler" kapalı ve ipuçlu; son ek revizyonu önceden seçilir', () => {
      kur(detay({ gizliKalemSayisi: 2, irsaliyeRevizyonNo: 2, ekRevizyonlari: [1, 2] }));
      const tumu = kok().querySelector<HTMLOptionElement>('[data-excel-revizyon] option[value=""]')!;
      expect([tumu.disabled, tumu.title]).toEqual([true, 'GRID_SEFER.EXCEL_TUMU_GIZLI']);
      expect(fixture.componentInstance.excelRevizyonu()).toBe(2);
      expect(dugme('irsaliye-excel')!.disabled).toBeFalse();
      TestBed.resetTestingModule();
      kur(detay({ gizliKalemSayisi: 1 }));
      expect([dugme('irsaliye-excel')!.disabled, dugme('irsaliye-excel')!.title]).toEqual([true, 'GRID_SEFER.EXCEL_TUMU_GIZLI']);
    });

    it('revizyon var ama ek kalemli revizyon yoksa kapsam seçimi çıkmaz', () => {
      kur(detay({ irsaliyeRevizyonNo: 2, ekRevizyonlari: [] }));
      expect(kok().querySelector('[data-excel-revizyon]')).toBeNull();
      expect(dugme('irsaliye-excel')).not.toBeNull();
    });

    it('ek Excel\'i 404 dönerse sunucu mesajı gösterilir, detay yeniden yüklenmez', fakeAsync(() => {
      kur(detay({ irsaliyeRevizyonNo: 1, ekRevizyonlari: [1] }));
      const secim = kok().querySelector<HTMLSelectElement>('[data-excel-revizyon]')!;
      secim.value = '1';
      secim.dispatchEvent(new Event('change'));
      api.irsaliyeExcel.and.returnValue(throwError(() => new HttpErrorResponse({ status: 404 })));
      api.downloadErrorMessage.and.resolveTo('Bu revizyonda eklenen kalem yok.');
      dugme('irsaliye-excel')!.click();
      flushMicrotasks();
      expect(api.irsaliyeExcel.calls.mostRecent().args).toEqual([45, 1]);
      expect(toast.error).toHaveBeenCalledOnceWith('Bu revizyonda eklenen kalem yok.');
      expect(api.detay).toHaveBeenCalledTimes(1);
    }));

    it('Excel 409 dönerse sunucu mesajı gösterilir ve detay yeniden yüklenir', fakeAsync(() => {
      kur(detay());
      api.irsaliyeExcel.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409 })));
      api.downloadErrorMessage.and.resolveTo('Sefer yolda değil.');
      dugme('irsaliye-excel')!.click();
      flushMicrotasks();
      expect(api.downloadErrorMessage.calls.mostRecent().args[1]).toBe('GRID_SEFER.EXCEL_HATA');
      expect(toast.error).toHaveBeenCalledOnceWith('Sefer yolda değil.');
      expect(api.detay).toHaveBeenCalledTimes(2);
    }));

    it('indirme hata metnindeki 11 haneli diziler (TC) maskelenir', fakeAsync(() => {
      erisim.add(YETKI.GRID_NAKLIYE.GRID_SEFER_IRSALIYE);
      kur(detay());
      api.irsaliye.and.returnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
      api.downloadErrorMessage.and.resolveTo('Şoför 12345678901 için belge üretilemedi.');
      dugme('irsaliye-pdf')!.click();
      flushMicrotasks();
      expect(toast.error).toHaveBeenCalledOnceWith('Şoför *********** için belge üretilemedi.');
    }));

    it('sonradan eklenen kayıtta "Rev. N\'de eklendi", revizyonu bilinmeyen eski kayıtta "Sonradan eklendi" yazar', () => {
      kur(detay({
        irsaliyeRevizyonNo: 2,
        ekRevizyonlari: [2],
        kayitlar: [
          kayit(),
          kayit({
            id: 4, cekiSatiriId: 501, irsaliyeSonrasiEklendi: true, sefereEklenmeTarihi: '2026-11-28T14:05:00',
            sefereEkleyen: 'Ali Veli', eklendigiRevizyonNo: 2,
          }),
          kayit({ id: 5, cekiSatiriId: 502, irsaliyeSonrasiEklendi: true, sefereEklenmeTarihi: null, eklendigiRevizyonNo: null }),
        ],
      }));
      const satirlar = Array.from(kok().querySelectorAll('[data-kayit]'));
      expect(satirlar.map((s) => s.querySelector('[data-sonradan-eklendi]')?.textContent?.trim() ?? null))
        .toEqual([null, "Rev. 2'de eklendi 28.11.2026 14:05 · Ali Veli", 'Sonradan eklendi']);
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
