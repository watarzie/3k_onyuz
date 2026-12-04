import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { UcKSandiklarComponent } from './uck-sandiklar.component';
import { SandikService } from '../../../core/services/sandik.service';
import { ProjeService } from '../../../core/services/proje.service';
import { LookupService } from '../../../core/services/lookup.service';
import { PdfService } from '../../../core/services/pdf.service';
import { PermissionService } from '../../../core/services/permission.service';
import { ConfirmService } from '../../../core/services/confirm.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { ProjeTipi, SandikDurum } from '../../../core/constants/enums';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import {
  ApiResult, SandikDto, SandikKaliteOnaySonucDto, SANDIK_KALITE_TOPLU_EN_FAZLA,
  hataSorunMetinleri, sandikKaliteOnayMetni, sandikKaliteOnayiBekliyorMu,
} from '../../../shared/models';

describe('3K sandık listesi: kalite onayı', () => {
  let sandikApi: jasmine.SpyObj<SandikService>;
  let confirm: jasmine.SpyObj<ConfirmService>;
  let toast: jasmine.SpyObj<ToastService>;
  let kaliteYazabilir: boolean;
  /** Sandık/sevk dahil bütün yazma izinleri (sağ üst işlem düğmeleriyle yerleşim denetimi için). */
  let tumYazma: boolean;
  let sandiklar: SandikDto[];

  const durumMetinleri: Record<number, string> = {
    [SandikDurum.Hazirlaniyor]: 'Hazırlanıyor',
    [SandikDurum.Hazir]: 'Kapandı',
    [SandikDurum.Sevkedildi]: 'Sevkedildi',
  };
  const sandik = (id: number, durumId: number, ek: Partial<SandikDto> = {}): SandikDto => ({
    id, sandikNo: String(id), durumId, durumMetni: durumMetinleri[durumId], depoLokasyonId: 1,
    depoLokasyonMetni: '3K', urunSayisi: 1, isManuelSandik: false, silinebilirMi: false, depodaSayilacakMi: true,
    kaliteOnayliMi: false, ...ek,
  });

  function kur(projeTipi = ProjeTipi.Normal, menuKod: string = YETKI.SANDIK.UCK_MODULU) {
    sandikApi = jasmine.createSpyObj<SandikService>('SandikService', [
      'getSandiklar', 'kaliteOnayla', 'topluKaliteOnayla', 'kaliteOnayiKaldir',
      'kaliteOnayGecmisi', 'getMalzemeler', 'malzemeAdlari',
    ]);
    // Kalite Kontrol penceresinin gömülü bölümleri (geçmiş, malzeme).
    sandikApi.kaliteOnayGecmisi.and.callFake((id: number) => of({
      isSuccess: true, value: { sandikId: id, sandikNo: String(id), gecerliOnayVar: false, kayitlar: [] },
    }));
    sandikApi.getMalzemeler.and.callFake((id: number) => of({
      isSuccess: true,
      value: {
        sandikId: id, projeId: 10, sandikNo: String(id), duzenlenebilir: false, duzenlenemezNedeni: null,
        kaliteOnayli: false, surum: 'S1', satirlar: [],
      },
    }));
    sandikApi.malzemeAdlari.and.returnValue(of({ isSuccess: true, value: [] }));
    sandikApi.getSandiklar.and.callFake(() => of({ isSuccess: true, value: sandiklar.map(s => ({ ...s })) }));
    sandikApi.kaliteOnayla.and.returnValue(of({ isSuccess: true, value: { onaylananSayisi: 1, zatenOnayliSayisi: 0 } }));
    sandikApi.topluKaliteOnayla.and.returnValue(
      of({ isSuccess: true, value: { onaylananSayisi: 2, zatenOnayliSayisi: 1 } })
    );
    sandikApi.kaliteOnayiKaldir.and.returnValue(of({ isSuccess: true, value: null }));
    confirm = jasmine.createSpyObj<ConfirmService>('ConfirmService', ['ask', 'askWithReason']);
    confirm.ask.and.resolveTo(true);
    confirm.askWithReason.and.resolveTo('Yanlış sandık onaylandı');
    toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error', 'info', 'warning']);

    TestBed.configureTestingModule({
      imports: [UcKSandiklarComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ projeId: '10' }), data: { menuKod, projeTipi } } },
        },
        { provide: SandikService, useValue: sandikApi },
        { provide: ProjeService, useValue: { getProjeDropdownListesi: () => of({ isSuccess: true, value: [] }) } },
        { provide: LookupService, useValue: { getLookups: () => of({}) } },
        { provide: PdfService, useValue: {} },
        {
          provide: PermissionService,
          useValue: {
            loaded: () => true,
            hasAccess: () => true,
            // Sandık/sevk/lokasyon/saha izni yok: seçim ve düğmeler yalnız kalite onayı izniyle gelir.
            canWrite: (kod: string) => tumYazma || (kod === YETKI.SANDIK.KALITE_ONAYI && kaliteYazabilir),
          },
        },
        { provide: ConfirmService, useValue: confirm },
        { provide: ToastService, useValue: toast },
      ],
    });
    TestBed.inject(TranslationService).switchLanguage('tr');
  }

  function render() {
    const fixture = TestBed.createComponent(UcKSandiklarComponent);
    fixture.detectChanges();
    return { fixture, c: fixture.componentInstance, el: fixture.nativeElement as HTMLElement };
  }

  function kart(el: HTMLElement, sandikNo: string): HTMLElement {
    const kartlar = Array.from(el.querySelectorAll<HTMLElement>('.sandik-card'));
    const bulunan = kartlar.find(k => k.querySelector('.sandik-no')?.textContent?.trim() === sandikNo);
    if (!bulunan) throw new Error(`Kart bulunamadı: ${sandikNo}`);
    return bulunan;
  }

  const tikla = () => new MouseEvent('click', { cancelable: true, bubbles: true });
  /** Metindeki boşlukları tekleştirir (şablon girintisi). */
  const metin = (e: Element | null) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim();
  /** Bekleyen promise zincirini (onay sorusu → çağrı) tamamlatır. */
  const bekle = () => new Promise<void>(r => setTimeout(r));

  beforeEach(() => {
    kaliteYazabilir = true;
    tumYazma = false;
    sandiklar = [
      sandik(1, SandikDurum.Hazirlaniyor),
      sandik(2, SandikDurum.Hazir),
      sandik(3, SandikDurum.Hazir, {
        kaliteOnayliMi: true, kaliteOnaylayanAdi: 'Ayşe Kalite', kaliteOnayTarihi: '2026-11-20T09:15:00',
      }),
      sandik(4, SandikDurum.Sevkedildi, {
        kaliteOnayliMi: true, kaliteOnaylayanAdi: 'Ayşe Kalite', kaliteOnayTarihi: '2026-11-18T16:40:00',
      }),
    ];
  });

  describe('yardımcılar', () => {
    it('onay bekleyen yalnız kapalı ve onaysız sandıktır', () => {
      expect(sandikKaliteOnayiBekliyorMu({ durumId: SandikDurum.Hazir, kaliteOnayliMi: false })).toBeTrue();
      expect(sandikKaliteOnayiBekliyorMu({ durumId: SandikDurum.Hazir, kaliteOnayliMi: true })).toBeFalse();
      expect(sandikKaliteOnayiBekliyorMu({ durumId: SandikDurum.Hazirlaniyor, kaliteOnayliMi: false })).toBeFalse();
      expect(sandikKaliteOnayiBekliyorMu({ durumId: SandikDurum.Sevkedildi, kaliteOnayliMi: false })).toBeFalse();
    });

    it('rozet ipucu onaylayanı ve tarihi verir, bilinmeyen parçayı yazmaz', () => {
      expect(sandikKaliteOnayMetni({ kaliteOnaylayanAdi: 'Ali Veli', kaliteOnayTarihi: '2026-10-24T14:32:00' }))
        .toBe('Kalite onayı: Ali Veli · 24.10.2026 14:32');
      expect(sandikKaliteOnayMetni({ kaliteOnaylayanAdi: null, kaliteOnayTarihi: '2026-10-24T14:32:00' }))
        .toBe('Kalite onayı: 24.10.2026 14:32');
      expect(sandikKaliteOnayMetni({})).toBe('Kalite onayı');
    });

    it('hata yanıtındaki issues metinlerini güvenle ayıklar', () => {
      expect(hataSorunMetinleri({ isSuccess: false, issues: ['1', '8', 3, ' '] })).toEqual(['1', '8']);
      expect(hataSorunMetinleri({ isSuccess: false, issues: { alan: ['x'] } })).toEqual([]);
      expect(hataSorunMetinleri({ isSuccess: false })).toEqual([]);
      expect(hataSorunMetinleri(null)).toEqual([]);
    });
  });

  describe('kart', () => {
    beforeEach(() => kur());

    /** Kartın "Kalite Kontrol" girişiyle pencereyi açar. */
    function pencereyiAc(fixture: ReturnType<typeof render>['fixture'], el: HTMLElement, sandikNo: string) {
      kart(el, sandikNo).querySelector<HTMLButtonElement>('.card-kalite-kontrol')!.click();
      fixture.detectChanges();
      return el.querySelector<HTMLElement>('app-sandik-kalite-kontrol-penceresi')!;
    }

    it('onaylı kartta (sevkli dahil) köşede rozet, ipucu ve erişilebilir ad; eski "Kalite onaylı" hapı yok', () => {
      const { el } = render();

      const kose = kart(el, '3').querySelector<HTMLElement>('.card-kalite-rozeti')!;
      expect(kose.title).toBe('Kalite onayı: Ayşe Kalite · 20.11.2026 09:15');
      const rozet = kose.querySelector<HTMLElement>('app-kalite-rozeti')!;
      expect(rozet.classList).not.toContain('kalite-rozeti--buyuk');
      expect(rozet.classList).not.toContain('kalite-rozeti--damga');
      expect(rozet.querySelector('svg')!.getAttribute('aria-label')).toBe('Kalite onayı: Ayşe Kalite · 20.11.2026 09:15');
      expect(kart(el, '3').classList).toContain('has-kalite-rozeti');
      expect(kart(el, '4').querySelector('.card-kalite-rozeti app-kalite-rozeti')).not.toBeNull();
      expect(kart(el, '1').querySelector('.card-kalite-rozeti')).toBeNull();
      expect(kart(el, '2').querySelector('.card-kalite-rozeti')).toBeNull();
      expect(el.querySelector('.card-kalite-rozet, .card-kalite')).toBeNull();
    });

    it('rozet köşede; rozetli kartın sağ üst işlem düğmesi rozetin altında kalmaz (sola alınır)', () => {
      sandiklar[2] = { ...sandiklar[2], silinebilirMi: true };
      tumYazma = true;
      const { el } = render();
      const k = kart(el, '3');
      const rozet = k.querySelector<HTMLElement>('.card-kalite-rozeti')!;
      const sil = k.querySelector<HTMLElement>('.card-top-actions')!;
      expect(getComputedStyle(rozet).position).toBe('absolute');
      expect(getComputedStyle(sil).position).toBe('absolute');
      const r = rozet.getBoundingClientRect();
      const d = sil.getBoundingClientRect();
      const kesisiyor = d.left < r.right && d.right > r.left && d.top < r.bottom && d.bottom > r.top;
      expect(kesisiyor).toBeFalse();
      expect(r.right).toBeGreaterThan(k.getBoundingClientRect().right);
      expect(r.top).toBeLessThan(k.getBoundingClientRect().top);
    });

    it('izinle tek "Kalite Kontrol" girişi; onay bekleyende vurgulu; eski onay/kaldır/geçmiş düğmeleri yok', () => {
      const { el } = render();

      for (const no of ['1', '2', '3', '4']) {
        const giris = kart(el, no).querySelector<HTMLButtonElement>('.card-kalite-satir .card-kalite-kontrol');
        expect(giris).withContext(`sandık ${no}`).not.toBeNull();
        expect(giris!.getAttribute('aria-haspopup')).toBe('dialog');
        expect(metin(giris)).toBe('Kalite Kontrol');
      }
      expect(kart(el, '2').querySelector('.card-kalite-kontrol')!.classList).toContain('is-vurgulu');
      for (const no of ['1', '3', '4']) {
        expect(kart(el, no).querySelector('.card-kalite-kontrol')!.classList).withContext(no).not.toContain('is-vurgulu');
      }
      expect(el.querySelector('.card-kalite-btn, .card-kalite-kaldir, .card-kalite-gecmis')).toBeNull();
      expect(el.querySelector('.us-toplu-kalite-onayla')).not.toBeNull();
      expect(metin(el.querySelector('.us-kalite-sayim .stat-value'))).toBe('2');
    });

    it('kilitli kapalı onaysız kartta (sahaya aktarılmış) giriş vurgusuz; pencerede onay düğmesi yok', () => {
      sandiklar.push(sandik(5, SandikDurum.Hazir, { sahayaAktarildiMi: true }));
      const { fixture, el } = render();

      expect(kart(el, '5').querySelector('.card-kalite-kontrol')!.classList).not.toContain('is-vurgulu');
      const pencere = pencereyiAc(fixture, el, '5');
      expect(pencere.querySelector('.kk-onayla')).toBeNull();
    });

    it('kilitli kapalı onaysız sandık "Onay bekleyen" sayısına ve süzgecine girmez', () => {
      sandiklar.push(sandik(5, SandikDurum.Hazir, { sahayaAktarildiMi: true }));
      const { fixture } = render();
      const bilesen = fixture.componentInstance;
      const kilitli = bilesen.sandiklar().find(s => s.id === 5)!;
      const onaylanabilirler = bilesen.sandiklar().filter(s => bilesen.isKaliteOnaylanabilir(s)).map(s => s.id);

      expect(bilesen.isKaliteOnaylanabilir(kilitli)).toBeFalse();
      expect(onaylanabilirler).not.toContain(5);
      expect(bilesen.kaliteBekleyenCount()).toBe(onaylanabilirler.length);
    });

    it('giriş sandık sayfasına gitmeden pencereyi açar; onay pencerede, liste yenilenir, rozet kapanınca mühürle gelir',
      () => {
        const { fixture, el } = render();
        const router = TestBed.inject(Router);
        const git = spyOn(router, 'navigateByUrl').and.resolveTo(true);
        const tik = tikla();
        kart(el, '2').querySelector<HTMLButtonElement>('.card-kalite-kontrol')!.dispatchEvent(tik);
        fixture.detectChanges();

        expect(tik.defaultPrevented).toBeTrue();
        const pencere = el.querySelector<HTMLElement>('app-sandik-kalite-kontrol-penceresi')!;
        expect(metin(pencere.querySelector('#kalite-kontrol-aciklama'))).toBe('Sandık 2');
        expect(confirm.ask).not.toHaveBeenCalled();

        sandiklar[1] = { ...sandiklar[1], kaliteOnayliMi: true, kaliteOnaylayanAdi: 'Ayşe Kalite',
          kaliteOnayTarihi: '2026-12-05T10:00:00' };
        sandikApi.getSandiklar.calls.reset();
        pencere.querySelector<HTMLButtonElement>('.kk-onayla')!.click();
        fixture.detectChanges();

        expect(confirm.ask).not.toHaveBeenCalled();
        expect(sandikApi.kaliteOnayla).toHaveBeenCalledOnceWith(2);
        expect(toast.success).toHaveBeenCalledOnceWith('Sandık "2" kalite onaylandı.');
        expect(sandikApi.getSandiklar).toHaveBeenCalledTimes(1);
        expect(pencere.querySelector('.kk-karar app-kalite-rozeti')!.classList).toContain('kalite-rozeti--damga');
        expect(metin(pencere.querySelector('.kk-onaylayan'))).toBe('Ayşe Kalite');
        // Pencere açıkken arkadaki kartın rozeti gizli; kapanınca mühürle gelir. Diğer onaylı kartlar mühürsüz.
        expect(kart(el, '2').querySelector('.card-kalite-rozeti')).toBeNull();

        pencere.querySelector<HTMLButtonElement>('.kk-kapat')!.click();
        fixture.detectChanges();
        expect(el.querySelector('app-sandik-kalite-kontrol-penceresi')).toBeNull();
        expect(kart(el, '2').querySelector('app-kalite-rozeti')!.classList).toContain('kalite-rozeti--damga');
        expect(kart(el, '3').querySelector('app-kalite-rozeti')!.classList).not.toContain('kalite-rozeti--damga');
        expect(git).not.toHaveBeenCalled();
      });

    it('kart rozetinin mühürü bir kez oynar: animasyon bitince ya da pencere yeniden açılınca tekrar oynamaz', () => {
      const { fixture, el, c } = render();
      sandiklar[1] = { ...sandiklar[1], kaliteOnayliMi: true, kaliteOnaylayanAdi: 'Ayşe Kalite' };
      const onaylaVeKapat = () => {
        pencereyiAc(fixture, el, '2').querySelector<HTMLButtonElement>('.kk-onayla')!.click();
        fixture.detectChanges();
        el.querySelector<HTMLButtonElement>('app-sandik-kalite-kontrol-penceresi .kk-kapat')!.click();
        fixture.detectChanges();
      };
      const rozet = () => kart(el, '2').querySelector<HTMLElement>('app-kalite-rozeti')!;

      // Animasyon (son parça ::after dalgası) bitince damga kalkar; süzgeç ya da pencere yeniden çizse de oynamaz.
      onaylaVeKapat();
      expect(rozet().classList).toContain('kalite-rozeti--damga');
      rozet().dispatchEvent(new AnimationEvent('animationend', { animationName: 'x', pseudoElement: '::after' }));
      fixture.detectChanges();
      expect(c.damgaliSandikIds().has(2)).toBeFalse();
      expect(rozet().classList).not.toContain('kalite-rozeti--damga');

      c.toggleKaliteSuzgeci('bekleyen');
      fixture.detectChanges();
      c.toggleKaliteSuzgeci('bekleyen');
      fixture.detectChanges();
      expect(rozet().classList).not.toContain('kalite-rozeti--damga');

      pencereyiAc(fixture, el, '2');
      el.querySelector<HTMLButtonElement>('app-sandik-kalite-kontrol-penceresi .kk-kapat')!.click();
      fixture.detectChanges();
      expect(rozet().classList).not.toContain('kalite-rozeti--damga');
    });

    it('mühür animasyonu bitmeden (ör. azaltılmış hareket) pencere yeniden açılırsa damga kalkar', () => {
      const { fixture, el, c } = render();
      sandiklar[1] = { ...sandiklar[1], kaliteOnayliMi: true, kaliteOnaylayanAdi: 'Ayşe Kalite' };
      pencereyiAc(fixture, el, '2').querySelector<HTMLButtonElement>('.kk-onayla')!.click();
      fixture.detectChanges();
      el.querySelector<HTMLButtonElement>('app-sandik-kalite-kontrol-penceresi .kk-kapat')!.click();
      fixture.detectChanges();
      expect(c.damgaliSandikIds().has(2)).toBeTrue();

      pencereyiAc(fixture, el, '2');
      expect(c.damgaliSandikIds().has(2)).toBeFalse();
      el.querySelector<HTMLButtonElement>('app-sandik-kalite-kontrol-penceresi .kk-kapat')!.click();
      fixture.detectChanges();
      expect(kart(el, '2').querySelector('app-kalite-rozeti')!.classList).not.toContain('kalite-rozeti--damga');
    });

    it('202: pencerede rozet yok, liste yenilenmez, kartta rozet çıkmaz', () => {
      sandikApi.kaliteOnayla.and.returnValue(of({ isSuccess: true, statusCode: 202, value: undefined }));
      const { fixture, el } = render();
      const pencere = pencereyiAc(fixture, el, '2');
      sandikApi.getSandiklar.calls.reset();

      pencere.querySelector<HTMLButtonElement>('.kk-onayla')!.click();
      fixture.detectChanges();

      expect(toast.info).toHaveBeenCalledOnceWith('Sandık "2" kalite onayı talebi yetkili onayına gönderildi.');
      expect(toast.success).not.toHaveBeenCalled();
      expect(sandikApi.getSandiklar).not.toHaveBeenCalled();
      expect(pencere.querySelector('app-kalite-rozeti')).toBeNull();
      pencere.querySelector<HTMLButtonElement>('.kk-kapat')!.click();
      fixture.detectChanges();
      expect(kart(el, '2').querySelector('.card-kalite-rozeti')).toBeNull();
    });

    it('ret: sunucu mesajı ve güncel durum (liste yenilenir)', () => {
      sandikApi.kaliteOnayla.and.returnValue(of({ isSuccess: false, statusCode: 409, error: 'Kayıt değişti.' }));
      const { fixture, el } = render();
      const pencere = pencereyiAc(fixture, el, '2');
      sandikApi.getSandiklar.calls.reset();

      pencere.querySelector<HTMLButtonElement>('.kk-onayla')!.click();
      fixture.detectChanges();

      expect(toast.error).toHaveBeenCalledOnceWith('Kayıt değişti.');
      expect(sandikApi.getSandiklar).toHaveBeenCalledTimes(1);
    });

    it('sevkli (kilitli) onaylı sandığın onayı pencereden gerekçeyle kaldırılır ve liste yenilenir', async () => {
      const { fixture, el } = render();
      const pencere = pencereyiAc(fixture, el, '4');
      expect(pencere.querySelector('.kk-onayla')).toBeNull();
      sandikApi.getSandiklar.calls.reset();

      pencere.querySelector<HTMLButtonElement>('.kk-kaldir')!.click();
      await bekle();

      expect(confirm.askWithReason).toHaveBeenCalledTimes(1);
      expect(sandikApi.kaliteOnayiKaldir).toHaveBeenCalledOnceWith(4, 'Yanlış sandık onaylandı');
      expect(toast.success).toHaveBeenCalled();
      expect(sandikApi.getSandiklar).toHaveBeenCalledTimes(1);
    });

    it('izin yoksa giriş yalnız görüntüleme (vurgusuz), onay düğmeleri ve seçim yok, rozet yine görünür', () => {
      kaliteYazabilir = false;
      const { fixture, el } = render();

      expect(kart(el, '2').querySelector('.card-kalite-kontrol')!.classList).not.toContain('is-vurgulu');
      expect(el.querySelector('.us-toplu-kalite-onayla')).toBeNull();
      expect(el.querySelector('.sandik-card input[type=checkbox], .sandik-grid input[type=checkbox]')).toBeNull();
      expect(kart(el, '3').querySelector('.card-kalite-rozeti app-kalite-rozeti')).not.toBeNull();
      const pencere = pencereyiAc(fixture, el, '3');
      expect(pencere.querySelector('.kk-onayla, .kk-kaldir')).toBeNull();
    });
  });

  describe('süzgeç', () => {
    beforeEach(() => kur());

    it('"Kalite onaylı" ve "Onay bekleyen" birbirini dışlar, ikinci basış kaldırır', () => {
      const { c } = render();

      c.toggleKaliteSuzgeci('onayli');
      expect(c.filtered().map(s => s.id)).toEqual([3, 4]);

      c.toggleKaliteSuzgeci('bekleyen');
      expect(c.filtered().map(s => s.id)).toEqual([2]);

      c.toggleKaliteSuzgeci('bekleyen');
      expect(c.filtered().map(s => s.id)).toEqual([1, 2, 3, 4]);
    });

    it('arama ve lokasyon süzgeciyle birlikte çalışır', () => {
      sandiklar[3] = { ...sandiklar[3], depoLokasyonMetni: 'Saha' };
      const { c } = render();

      c.toggleLokasyon('3K');
      c.toggleKaliteSuzgeci('onayli');
      expect(c.filtered().map(s => s.id)).toEqual([3]);

      c.onSearch({ target: { value: '4' } } as unknown as Event);
      expect(c.filtered()).toEqual([]);
    });

    it('düğmeler sayıları gösterir ve etkin süzgeci işaretler', () => {
      const { fixture, el } = render();
      const onayli = el.querySelector<HTMLButtonElement>('.us-suzgec-kalite-onayli')!;
      const bekleyen = el.querySelector<HTMLButtonElement>('.us-suzgec-onay-bekleyen')!;
      expect(metin(onayli)).toBe('Kalite onaylı (2)');
      expect(metin(bekleyen)).toBe('Onay bekleyen (1)');

      onayli.click();
      fixture.detectChanges();

      expect(onayli.classList).toContain('active');
      expect(bekleyen.classList).not.toContain('active');
      expect(el.querySelectorAll('.sandik-card').length).toBe(2);
    });
  });

  describe('toplu onay', () => {
    beforeEach(() => kur());

    it('seçimde kapalı olmayan sandık varsa çağrı yapmadan hangileri olduğunu söyler', async () => {
      const { c } = render();
      c.toggleSelection(1);
      c.toggleSelection(2);

      await c.seciliSandiklariKaliteOnayla();

      expect(toast.warning).toHaveBeenCalledOnceWith(
        'Kalite onayı yalnız kapalı sandığa verilir. Kapalı olmayan seçili sandıklar: 1. Bu sandıkları seçimden çıkarın.'
      );
      expect(confirm.ask).not.toHaveBeenCalled();
      expect(sandikApi.topluKaliteOnayla).not.toHaveBeenCalled();
    });

    it('yalnız kapalılar seçiliyse onay sorusundan sonra çağırır, sonucu bildirir, seçimi temizler', async () => {
      sandiklar.push(sandik(5, SandikDurum.Hazir));
      const { c } = render();
      c.toggleSelection(2);
      c.toggleSelection(3);
      c.toggleSelection(5);
      sandikApi.getSandiklar.calls.reset();

      await c.seciliSandiklariKaliteOnayla();

      expect(confirm.ask).toHaveBeenCalledTimes(1);
      expect(sandikApi.topluKaliteOnayla).toHaveBeenCalledOnceWith(10, [2, 3, 5]);
      expect(toast.success).toHaveBeenCalledWith('2 sandık onaylandı, 1 zaten onaylıydı.');
      expect(c.selectedSandikIds().size).toBe(0);
      expect(sandikApi.getSandiklar).toHaveBeenCalledTimes(1);
    });

    it('sunucu issues ile reddederse numaraları mesaja ekler, seçimi korur ve listeyi yeniler', async () => {
      sandikApi.topluKaliteOnayla.and.returnValue(of({
        isSuccess: false, statusCode: 400, error: 'Kapalı olmayan sandık var.', issues: ['2', '10'],
      } as ApiResult<SandikKaliteOnaySonucDto>));
      const { c } = render();
      c.toggleSelection(2);
      sandikApi.getSandiklar.calls.reset();

      await c.seciliSandiklariKaliteOnayla();

      expect(toast.error).toHaveBeenCalledOnceWith('Kapalı olmayan sandık var. Sandıklar: 2, 10.');
      expect(toast.success).not.toHaveBeenCalled();
      expect(c.selectedSandikIds().has(2)).toBeTrue();
      expect(sandikApi.getSandiklar).toHaveBeenCalledTimes(1);
    });

    it('issues yoksa yalnız sunucu mesajını gösterir', async () => {
      sandikApi.topluKaliteOnayla.and.returnValue(of({ isSuccess: false, statusCode: 403, error: 'Yetkiniz yok.' }));
      const { c } = render();
      c.toggleSelection(2);

      await c.seciliSandiklariKaliteOnayla();

      expect(toast.error).toHaveBeenCalledOnceWith('Yetkiniz yok.');
    });

    it('202 dönerse başarı mesajı vermez, seçimi temizlemez ve listeyi yenilemez', async () => {
      sandikApi.topluKaliteOnayla.and.returnValue(of({ isSuccess: true, statusCode: 202, value: undefined }));
      const { c } = render();
      c.toggleSelection(2);
      sandikApi.getSandiklar.calls.reset();

      await c.seciliSandiklariKaliteOnayla();

      expect(toast.info).toHaveBeenCalledOnceWith('Toplu kalite onayı talebi yetkili onayına gönderildi.');
      expect(toast.success).not.toHaveBeenCalled();
      expect(c.selectedSandikIds().has(2)).toBeTrue();
      expect(sandikApi.getSandiklar).not.toHaveBeenCalled();
    });

    it(`${SANDIK_KALITE_TOPLU_EN_FAZLA} sandıktan fazlası seçiliyse çağrı yapmadan uyarır`, async () => {
      sandiklar = Array.from({ length: SANDIK_KALITE_TOPLU_EN_FAZLA + 1 }, (_, i) => sandik(i + 1, SandikDurum.Hazir));
      const { c } = render();
      c.toggleAll();
      expect(c.selectedSandikIds().size).toBe(SANDIK_KALITE_TOPLU_EN_FAZLA + 1);

      await c.seciliSandiklariKaliteOnayla();

      expect(toast.warning).toHaveBeenCalledOnceWith(
        `Tek işlemde en fazla ${SANDIK_KALITE_TOPLU_EN_FAZLA} sandık onaylanabilir; ` +
        `${SANDIK_KALITE_TOPLU_EN_FAZLA + 1} sandık seçili. Seçimi daraltın.`
      );
      expect(confirm.ask).not.toHaveBeenCalled();
      expect(sandikApi.topluKaliteOnayla).not.toHaveBeenCalled();
    });

    it(`tam ${SANDIK_KALITE_TOPLU_EN_FAZLA} sandığı gönderir`, async () => {
      sandiklar = Array.from({ length: SANDIK_KALITE_TOPLU_EN_FAZLA }, (_, i) => sandik(i + 1, SandikDurum.Hazir));
      const { c } = render();
      c.toggleAll();

      await c.seciliSandiklariKaliteOnayla();

      expect(sandikApi.topluKaliteOnayla).toHaveBeenCalledTimes(1);
      expect(sandikApi.topluKaliteOnayla.calls.mostRecent().args[1].length).toBe(SANDIK_KALITE_TOPLU_EN_FAZLA);
    });
  });

  describe('rota bağlamları', () => {
    for (const [ad, tip, menuKod] of [
      ['saha', ProjeTipi.Saha, YETKI.SAHA.UCK_MODULU],
      ['yedek', ProjeTipi.Yedek, YETKI.YEDEK.UCK_MODULU],
    ] as const) {
      it(`${ad} bağlamında da aynı kalite izniyle giriş, rozet ve toplu onayı gösterir`, () => {
        kur(tip, menuKod);
        const { el } = render();

        expect(kart(el, '2').querySelector('.card-kalite-kontrol')!.classList).toContain('is-vurgulu');
        expect(kart(el, '3').querySelector('.card-kalite-rozeti app-kalite-rozeti')).not.toBeNull();
        expect(el.querySelector('.us-toplu-kalite-onayla')).not.toBeNull();
      });
    }
  });
});
