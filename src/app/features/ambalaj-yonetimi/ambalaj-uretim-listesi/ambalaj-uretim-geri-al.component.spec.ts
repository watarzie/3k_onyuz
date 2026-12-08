import { TestBed, fakeAsync, flushMicrotasks } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AmbalajUretimListesiComponent } from './ambalaj-uretim-listesi.component';
import { AmbalajService } from '../../../core/services/ambalaj.service';
import { AmbalajYasamDongusuService } from '../../../core/services/ambalaj-yasam-dongusu.service';
import { ProjeService } from '../../../core/services/proje.service';
import { PermissionService } from '../../../core/services/permission.service';
import { ToastService } from '../../../core/services/toast.service';
import { ConfirmService } from '../../../core/services/confirm.service';
import { TranslationService } from '../../../core/services/translation.service';
import { AmbalajProjeOzetDto, AmbalajUretimPlanDto } from '../../../shared/models';
import { AMBALAJ_YETKI } from '../../../core/constants/yetki-kodlari';

describe('Ambalaj Üretimi geri al (A7) ve tamamlanan ölçüleri sandıktan güncelle (A8)', () => {
  let api: jasmine.SpyObj<AmbalajService>;
  let yasamDongusu: jasmine.SpyObj<AmbalajYasamDongusuService>;
  let confirm: jasmine.SpyObj<ConfirmService>;
  let toast: jasmine.SpyObj<ToastService>;
  const allowed = new Set<string>();
  const proje = {
    projeId: 7, projeNo: 'PA727-03', fbNo: 'FB-1', musteri: 'GE', projeTipiId: 1, projeTipiMetni: 'Normal',
    toplamSandikAdedi: 3, olculuSandikSayisi: 3, eksikOlculuSandikSayisi: 0, eksikOlculuSandiklar: [], toplamHacimM3: 4,
    uretimeAlinanSandikAdedi: 3, ilaveSandikSayisi: 0, icSandikSayisi: 0, uretimHacimM3: 4, projeSandiklariDurumId: 2,
    ilaveSandiklarDurumId: 1, icSandiklarDurumId: 1, projeSandikSayisi: 3, projeSandiklariHacimM3: 4,
    ilaveSandiklarHacimM3: 0, icSandiklarHacimM3: 0, gerekliSandikAdedi: 3, tamamlananSandikAdedi: 1,
    genelUretimDurumu: 2,
  } as AmbalajProjeOzetDto;
  const sayfa = (items: AmbalajProjeOzetDto[]) => ({
    items, pageNumber: 1, pageSize: 15, totalCount: items.length, totalPages: 1,
    filteredSummary: { projeSayisi: items.length, toplamSandikAdedi: 3, toplamHacimM3: 4, eksikOlculuProjeSayisi: 0 },
  });

  beforeEach(() => {
    allowed.clear();
    [AMBALAJ_YETKI.SekmeUretim, AMBALAJ_YETKI.SekmeOzelSandik, AMBALAJ_YETKI.KritikIslem].forEach((x) => allowed.add(x));
    api = jasmine.createSpyObj('AmbalajService', [
      'getProjeler', 'projeUretimDurumu', 'projeUretiminiGeriAl', 'tamamlananOlculeriGuncelle',
      'getIcSandikSablonlari', 'getTalepEdenKullanicilar', 'getPlan',
    ]);
    api.getProjeler.and.returnValue(of({ isSuccess: true, value: sayfa([proje]) }));
    api.projeUretiminiGeriAl.and.returnValue(of({ isSuccess: true, value: { projeId: 7, degisenKayit: 2, projeDurumu: 1 } }));
    api.tamamlananOlculeriGuncelle.and.returnValue(of({ isSuccess: true, value: {
      projeId: 7, incelenenKayit: 3, guncellenenKayit: 2, guncellenenSandikNolari: ['3', '5'], finanstaElleMiktarliSandikNolari: [],
      mesaj: 'sunucu',
    } }));
    api.getIcSandikSablonlari.and.returnValue(of({ isSuccess: true, value: [] }));
    api.getTalepEdenKullanicilar.and.returnValue(of({ isSuccess: true, value: [] }));
    yasamDongusu = jasmine.createSpyObj('AmbalajYasamDongusuService', ['formlar', 'rapor', 'durum']);
    yasamDongusu.formlar.and.returnValue(of({ isSuccess: true, value: [] }));
    yasamDongusu.durum.and.returnValue(of({ isSuccess: true, value: {} }));
    confirm = jasmine.createSpyObj('ConfirmService', ['ask', 'askWithReason']);
    confirm.askWithReason.and.returnValue(Promise.resolve(null));
    toast = jasmine.createSpyObj('ToastService', ['success', 'error', 'info', 'warning']);
    TestBed.configureTestingModule({
      imports: [AmbalajUretimListesiComponent],
      providers: [
        provideRouter([]),
        { provide: AmbalajService, useValue: api },
        { provide: AmbalajYasamDongusuService, useValue: yasamDongusu },
        { provide: ProjeService, useValue: { getProjeDropdownListesi: () => of({ isSuccess: true, value: [] }) } },
        { provide: ConfirmService, useValue: confirm },
        { provide: PermissionService, useValue: { loaded: () => true, hasAccess: (k: string) => allowed.has(k), canWrite: (k: string) => allowed.has(k) } },
        { provide: ToastService, useValue: toast },
      ],
    });
    TestBed.inject(TranslationService).switchLanguage('tr');
  });

  function setup() {
    const fixture = TestBed.createComponent(AmbalajUretimListesiComponent);
    fixture.detectChanges();
    return { fixture, c: fixture.componentInstance, el: fixture.nativeElement as HTMLElement };
  }

  /** Satırın İşlemler menüsünü açar ve metne göre işlem düğmesini döndürür. */
  function islem(fixture: ReturnType<typeof setup>['fixture'], el: HTMLElement, metin: string) {
    if (!el.querySelector('app-islemler-menusu .islemler-panel.acik')) {
      (el.querySelector('app-islemler-menusu .islemler-tetik') as HTMLButtonElement | null)?.click();
      fixture.detectChanges();
    }
    return Array.from(el.querySelectorAll<HTMLButtonElement>('app-islemler-menusu .islemler-panel.acik button')).find(
      (b) => b.textContent?.includes(metin),
    );
  }

  describe('proje bazında Üretimi geri al', () => {
    it('Normal sekmede üretimdeki projede görünür; kritik işlem W yoksa ya da üretimde değilse görünmez', () => {
      const tam = setup();
      expect(islem(tam.fixture, tam.el, 'Üretimi geri al')).toBeDefined();
      expect(tam.c.projeUretimiGeriAlinabilir({ ...proje, genelUretimDurumu: 1 })).toBeFalse();
      tam.c.aktifKuyrukDegistir('tamamlanan');
      expect(tam.c.projeUretimiGeriAlinabilir(proje)).toBeFalse();

      allowed.delete(AMBALAJ_YETKI.KritikIslem);
      const kritiksiz = setup();
      expect(kritiksiz.c.projeUretimiGeriAlinabilir(proje)).toBeFalse();
      expect(islem(kritiksiz.fixture, kritiksiz.el, 'Üretimi geri al')).toBeUndefined();
    });

    it('gerekçesiz gönderilmez; gerekçeyle POST eder, listeyi yeniler ve pencereyi kapatır', () => {
      const { fixture, c, el } = setup();
      islem(fixture, el, 'Üretimi geri al')!.click();
      fixture.detectChanges();
      const pencere = el.querySelector('.uretim-geri-al-modal')!;
      expect(pencere.textContent).toContain('Özel sandıklar bu işleme katılmaz');
      expect((pencere.querySelector('.uretim-geri-al-onay') as HTMLButtonElement).disabled).toBeTrue();

      c.projeUretiminiGeriAl();
      expect(api.projeUretiminiGeriAl).not.toHaveBeenCalled();
      expect(toast.warning).toHaveBeenCalled();

      api.getProjeler.calls.reset();
      c.uretimGeriAlGerekcesi = '  Yanlış forma alındı ';
      c.projeUretiminiGeriAl();
      expect(api.projeUretiminiGeriAl).toHaveBeenCalledWith(7, 'Yanlış forma alındı');
      expect(toast.success).toHaveBeenCalledWith(jasmine.stringContaining('2 sandığın üretimi geri alındı'));
      expect(c.uretimiGeriAlinacakProje()).toBeNull();
      expect(api.getProjeler).toHaveBeenCalled();
    });

    it('409 engellerini pencerede tamamlama engel listesi kalıbıyla gösterir; liste yenilenmez', () => {
      api.projeUretiminiGeriAl.and.returnValue(of({
        isSuccess: false, statusCode: 409, error: 'Üretim geri alınamıyor. · Takip: abc-123',
        issues: [
          { kayitId: 11, kaynakSandikId: 41, sandikNo: '1', grupMetni: 'Normal', ozelSandik: false, neden: 'Tamamlandi' as const, mesaj: '1 (Normal): üretimi tamamlanmış' },
          { kayitId: 12, kaynakSandikId: 42, sandikNo: '2', grupMetni: 'Normal', ozelSandik: false, neden: 'PoGecmisi' as const, mesaj: '2 (Normal): PO geçmişi var' },
        ],
      }));
      const { fixture, c, el } = setup();
      c.projeUretimiGeriAlmaFormunuAc(proje);
      c.uretimGeriAlGerekcesi = 'Gerekçe';
      api.getProjeler.calls.reset();
      c.projeUretiminiGeriAl();
      fixture.detectChanges();

      expect(toast.error).toHaveBeenCalledWith('Üretim geri alınamıyor. · Takip: abc-123');
      expect(c.uretimiGeriAlinacakProje()).not.toBeNull();
      const engeller = el.querySelectorAll('.uretim-geri-al-modal .completion-blockers li');
      expect(engeller.length).toBe(2);
      expect(engeller[0].textContent).toContain('1 (Normal): üretimi tamamlanmış');
      expect(engeller[0].textContent).toContain('Üretimi tamamlanmış');
      expect(engeller[1].textContent).toContain('PO/fatura geçmişi var');
      expect(api.getProjeler).not.toHaveBeenCalled();
    });

    it('202 onaya alındıysa başarı mesajı ve liste yenileme yoktur', () => {
      api.projeUretiminiGeriAl.and.returnValue(of({ isSuccess: true, statusCode: 202 }));
      const { c } = setup();
      c.projeUretimiGeriAlmaFormunuAc(proje);
      c.uretimGeriAlGerekcesi = 'Gerekçe';
      api.getProjeler.calls.reset();
      c.projeUretiminiGeriAl();
      expect(toast.success).not.toHaveBeenCalled();
      expect(toast.info).toHaveBeenCalled();
      expect(api.getProjeler).not.toHaveBeenCalled();
    });
  });

  describe('tamamlanan ölçüleri sandıktan güncelle', () => {
    function tamamlananSekme() {
      const kurulum = setup();
      kurulum.c.aktifKuyrukDegistir('tamamlanan');
      kurulum.fixture.detectChanges();
      return kurulum;
    }

    it('yalnız Üretimi Tamamlanan sekmesinde ve kritik işlem W ile görünür', () => {
      const normal = setup();
      expect(islem(normal.fixture, normal.el, 'Ölçüleri sandıktan güncelle')).toBeUndefined();
      const tam = tamamlananSekme();
      expect(islem(tam.fixture, tam.el, 'Ölçüleri sandıktan güncelle')).toBeDefined();

      allowed.delete(AMBALAJ_YETKI.KritikIslem);
      const kritiksiz = tamamlananSekme();
      expect(kritiksiz.c.tamamlananOlculerGuncellenebilir()).toBeFalse();
      expect(islem(kritiksiz.fixture, kritiksiz.el, 'Ölçüleri sandıktan güncelle')).toBeUndefined();
    });

    it('gerekçesiz gönderilmez; gerekçeyle PUT eder ve güncellenen sandık numaralarını bildirir', () => {
      const { fixture, c, el } = tamamlananSekme();
      islem(fixture, el, 'Ölçüleri sandıktan güncelle')!.click();
      fixture.detectChanges();
      expect(el.querySelector('.olcu-guncelle-modal')!.textContent).toContain('birim fiyat değişmez');

      c.tamamlananOlculeriGuncelle();
      expect(api.tamamlananOlculeriGuncelle).not.toHaveBeenCalled();
      expect(toast.warning).toHaveBeenCalled();

      api.getProjeler.calls.reset();
      c.olcuGuncellemeGerekcesi = 'Boy hatalı girilmiş';
      c.tamamlananOlculeriGuncelle();
      expect(api.tamamlananOlculeriGuncelle).toHaveBeenCalledWith(7, 'Boy hatalı girilmiş');
      expect(toast.success).toHaveBeenCalledWith(jasmine.stringContaining('3, 5'));
      expect(c.olculeriGuncellenecekProje()).toBeNull();
      expect(api.getProjeler).toHaveBeenCalled();
    });

    it('"Değişiklik yok" yanıtı bilgi olarak gösterilir, liste yenilenmez', () => {
      api.tamamlananOlculeriGuncelle.and.returnValue(of({ isSuccess: true, value: {
        projeId: 7, incelenenKayit: 3, guncellenenKayit: 0, guncellenenSandikNolari: [], finanstaElleMiktarliSandikNolari: [],
        mesaj: 'Değişiklik yok: …',
      } }));
      const { c } = tamamlananSekme();
      c.olcuGuncellemeFormunuAc(proje);
      c.olcuGuncellemeGerekcesi = 'Kontrol';
      api.getProjeler.calls.reset();
      c.tamamlananOlculeriGuncelle();
      expect(toast.info).toHaveBeenCalledWith(jasmine.stringContaining('Değişiklik yok'));
      expect(toast.success).not.toHaveBeenCalled();
      expect(api.getProjeler).not.toHaveBeenCalled();
      expect(c.olculeriGuncellenecekProje()).toBeNull();
    });

    it("Finans'ta elle miktarlı sandık varsa başarı yerine uyarı gösterir; liste yine yenilenir", () => {
      api.tamamlananOlculeriGuncelle.and.returnValue(of({ isSuccess: true, value: {
        projeId: 7, incelenenKayit: 3, guncellenenKayit: 2, guncellenenSandikNolari: ['3', '5'],
        finanstaElleMiktarliSandikNolari: ['5'], mesaj: 'sunucu',
      } }));
      const { c } = tamamlananSekme();
      c.olcuGuncellemeFormunuAc(proje);
      c.olcuGuncellemeGerekcesi = 'Boy hatalı girilmiş';
      api.getProjeler.calls.reset();
      c.tamamlananOlculeriGuncelle();
      expect(toast.success).not.toHaveBeenCalled();
      expect(toast.warning).toHaveBeenCalledOnceWith(
        "2 sandığın ölçüsü güncellendi; 5 numaralı sandıkların Finans'ta miktarı elle girildiği için m³ "
          + "Finans'ta güncellenmedi, gerekiyorsa Finans'ta düzeltin.",
      );
      expect(c.olculeriGuncellenecekProje()).toBeNull();
      expect(api.getProjeler).toHaveBeenCalled();
    });

    it('202 onaya alındıysa başarı/uyarı mesajı ve liste yenileme yoktur; pencere kapanır', () => {
      api.tamamlananOlculeriGuncelle.and.returnValue(of({ isSuccess: true, statusCode: 202 }));
      const { c } = tamamlananSekme();
      c.olcuGuncellemeFormunuAc(proje);
      c.olcuGuncellemeGerekcesi = 'Kontrol';
      api.getProjeler.calls.reset();
      c.tamamlananOlculeriGuncelle();
      expect(toast.success).not.toHaveBeenCalled();
      expect(toast.warning).not.toHaveBeenCalled();
      expect(toast.info).toHaveBeenCalled();
      expect(api.getProjeler).not.toHaveBeenCalled();
      expect(c.olculeriGuncellenecekProje()).toBeNull();
    });

    it('409 reddinde sunucu mesajı gösterilir, pencere açık kalır', () => {
      api.tamamlananOlculeriGuncelle.and.returnValue(of({
        isSuccess: false, statusCode: 409, error: '3 numaralı sandığın PO/fatura geçmişi var. Düzeltmeyi Finans\'ta yapın. · Takip: x-1',
      }));
      const { c } = tamamlananSekme();
      c.olcuGuncellemeFormunuAc(proje);
      c.olcuGuncellemeGerekcesi = 'Kontrol';
      c.tamamlananOlculeriGuncelle();
      expect(toast.error).toHaveBeenCalledWith(jasmine.stringContaining('Finans\'ta yapın'));
      expect(c.olculeriGuncellenecekProje()).not.toBeNull();
    });
  });

  describe('plan çekmecesinde kayıt bazında Üretimi geri al', () => {
    const kalem = {
      id: 11, kaynakSandikId: 41, tur: 1 as const, turMetni: 'Proje Sandığı', uretimeAlindi: true, sandikNo: '1<A>', ad: 'Ana',
      sandikTipi: 'Ahşap Kapalı' as const, adet: 1, boy: 2000, en: 1200, yukseklik: 1800, hacimM3: 1, ambalajaDahilMi: true,
      ambalajKarariOneriliyor: false, uretimDurumu: 2 as const, olcuHazir: true,
    };
    const plan: AmbalajUretimPlanDto = {
      projeId: 7, projeNo: 'PA727-03', musteri: 'GE', projeTipiId: 1, projeTipiMetni: 'Normal', projeSandiklariDurumId: 2,
      ilaveSandiklarDurumId: 1, icSandiklarDurumId: 1, seciliSandikAdedi: 1, seciliHacimM3: 1,
      kalemler: [kalem, { ...kalem, id: 12, kaynakSandikId: 42, sandikNo: '2', uretimDurumu: 3 }],
    };

    function cekmece() {
      api.getPlan.and.returnValue(of({ isSuccess: true, value: structuredClone(plan) }));
      const kurulum = setup();
      kurulum.c.planAc(proje);
      kurulum.fixture.detectChanges();
      return kurulum;
    }

    it('yalnız üretimdeki satırda görünür (tamamlanmışta yok); gerekçeyle durum 1 gönderir', fakeAsync(() => {
      const { fixture, el } = cekmece();
      const dugmeler = el.querySelectorAll<HTMLButtonElement>('.plan-drawer .row-revert-production');
      expect(dugmeler.length).toBe(1);
      expect(dugmeler[0].closest('tr')!.textContent).toContain('Ana');

      confirm.askWithReason.and.returnValue(Promise.resolve('Yanlış forma alındı'));
      dugmeler[0].click();
      flushMicrotasks();
      fixture.detectChanges();
      // Sandık numarası onay metnine düz metin olarak (HTML kaçışlı) eklenir.
      expect(confirm.askWithReason.calls.mostRecent().args[0].message).toContain('<strong>1&lt;A&gt;</strong>');
      expect(yasamDongusu.durum).toHaveBeenCalledWith(11, 1, 'Yanlış forma alındı');
      expect(api.getPlan).toHaveBeenCalledTimes(2);
    }));

    it('kritik işlem W yoksa düğme görünmez', () => {
      allowed.delete(AMBALAJ_YETKI.KritikIslem);
      const { el } = cekmece();
      expect(el.querySelector('.plan-drawer .row-revert-production')).toBeNull();
    });
  });
});
