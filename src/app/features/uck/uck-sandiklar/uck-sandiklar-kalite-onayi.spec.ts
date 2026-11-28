import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of, Subject } from 'rxjs';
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
  ApiResult, SandikDto, SandikKaliteOnaySonucDto, SANDIK_KALITE_GEREKCE_EN_FAZLA, SANDIK_KALITE_TOPLU_EN_FAZLA,
  hataSorunMetinleri, sandikKaliteOnayMetni, sandikKaliteOnayiBekliyorMu,
} from '../../../shared/models';

describe('3K sandık listesi: kalite onayı', () => {
  let sandikApi: jasmine.SpyObj<SandikService>;
  let confirm: jasmine.SpyObj<ConfirmService>;
  let toast: jasmine.SpyObj<ToastService>;
  let kaliteYazabilir: boolean;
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
    ]);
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
            canWrite: (kod: string) => kod === YETKI.SANDIK.KALITE_ONAYI && kaliteYazabilir,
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

    it('onaylı kartta (sevkli dahil) rozet ve ipucu görünür', () => {
      const { el } = render();

      const rozet = kart(el, '3').querySelector<HTMLElement>('.card-kalite-rozet')!;
      expect(rozet.title).toBe('Kalite onayı: Ayşe Kalite · 20.11.2026 09:15');
      expect(rozet.hasAttribute('aria-label')).toBeFalse();
      expect(metin(rozet.querySelector('.visually-hidden'))).toBe('(Kalite onayı: Ayşe Kalite · 20.11.2026 09:15)');
      expect(metin(rozet)).toBe('Kalite onaylı (Kalite onayı: Ayşe Kalite · 20.11.2026 09:15)');
      expect(kart(el, '4').querySelector('.card-kalite-rozet')).not.toBeNull();
      expect(kart(el, '1').querySelector('.card-kalite')).toBeNull();
    });

    it('izinle kapalı ve onaysız kartta "Kalite Onayla", onaylı kartta "kaldır" düğmesi gösterir', () => {
      const { el } = render();

      expect(kart(el, '2').querySelector('.card-kalite-btn')).not.toBeNull();
      expect(kart(el, '1').querySelector('.card-kalite-btn')).toBeNull();
      expect(kart(el, '3').querySelector('.card-kalite-btn')).toBeNull();
      expect(kart(el, '3').querySelector('.card-kalite-kaldir')).not.toBeNull();
      expect(kart(el, '4').querySelector('.card-kalite-kaldir')).not.toBeNull();
      expect(el.querySelector('.us-toplu-kalite-onayla')).not.toBeNull();
      expect(metin(el.querySelector('.us-kalite-sayim .stat-value'))).toBe('2');
    });

    it('kilitli kartta (sahaya aktarılmış, kapalı, onaysız) tekil onay düğmesi yok; sevkli onaylıda kaldır kalır', () => {
      sandiklar.push(sandik(5, SandikDurum.Hazir, { sahayaAktarildiMi: true }));
      const { el } = render();

      expect(kart(el, '5').querySelector('.card-kalite')).toBeNull();
      expect(kart(el, '4').querySelector('.card-kalite-kaldir')).not.toBeNull();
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

    it('karttaki gerçek düğme tıklaması sandık sayfasına gitmez', async () => {
      const { fixture, el } = render();
      const router = TestBed.inject(Router);
      const git = spyOn(router, 'navigateByUrl').and.resolveTo(true);

      kart(el, '2').querySelector<HTMLButtonElement>('.card-kalite-btn')!.click();
      await bekle();
      fixture.detectChanges();
      kart(el, '3').querySelector<HTMLButtonElement>('.card-kalite-kaldir')!.click();
      await bekle();

      expect(sandikApi.kaliteOnayla).toHaveBeenCalledOnceWith(2);
      expect(sandikApi.kaliteOnayiKaldir).toHaveBeenCalledOnceWith(3, 'Yanlış sandık onaylandı');
      expect(git).not.toHaveBeenCalled();
    });

    it('aynı anda iki sandık ayrı ayrı işlenir, ikisi de çalışıyor görünür', async () => {
      const cevap2 = new Subject<ApiResult<SandikKaliteOnaySonucDto>>();
      const cevap5 = new Subject<ApiResult<SandikKaliteOnaySonucDto>>();
      sandiklar.push(sandik(5, SandikDurum.Hazir));
      sandikApi.kaliteOnayla.and.callFake((id: number) => (id === 2 ? cevap2 : cevap5));
      const { c } = render();
      const s2 = c.sandiklar().find(s => s.id === 2)!;
      const s5 = c.sandiklar().find(s => s.id === 5)!;

      await c.kaliteOnayla(tikla(), s2);
      await c.kaliteOnayla(tikla(), s5);
      expect(c.isKaliteSaving(s2)).toBeTrue();
      expect(c.isKaliteSaving(s5)).toBeTrue();

      cevap2.next({ isSuccess: true, value: { onaylananSayisi: 1, zatenOnayliSayisi: 0 } });
      expect(c.isKaliteSaving(s2)).toBeFalse();
      expect(c.isKaliteSaving(s5)).toBeTrue();
      expect(sandikApi.kaliteOnayla).toHaveBeenCalledTimes(2);
    });

    it('izin yoksa düğme ve seçim yok, rozet yine görünür', () => {
      kaliteYazabilir = false;
      const { el } = render();

      expect(el.querySelector('.card-kalite-btn')).toBeNull();
      expect(el.querySelector('.card-kalite-kaldir')).toBeNull();
      expect(el.querySelector('.us-toplu-kalite-onayla')).toBeNull();
      expect(el.querySelector('.sandik-card input[type=checkbox], .sandik-grid input[type=checkbox]')).toBeNull();
      expect(kart(el, '3').querySelector('.card-kalite-rozet')).not.toBeNull();
    });

    it('onaylama kart bağlantısına düşmez, onay sorusundan sonra çağırır ve listeyi yeniler', async () => {
      const { c } = render();
      const olay = tikla();
      spyOn(olay, 'stopPropagation').and.callThrough();
      sandikApi.getSandiklar.calls.reset();

      await c.kaliteOnayla(olay, c.sandiklar().find(s => s.id === 2)!);

      expect(olay.defaultPrevented).toBeTrue();
      expect(olay.stopPropagation).toHaveBeenCalled();
      expect(confirm.ask).toHaveBeenCalledTimes(1);
      expect(sandikApi.kaliteOnayla).toHaveBeenCalledOnceWith(2);
      expect(toast.success).toHaveBeenCalled();
      expect(sandikApi.getSandiklar).toHaveBeenCalledTimes(1);
      expect(c.kaliteSavingIds().size).toBe(0);
    });

    it('onay sorusundan vazgeçilirse çağrı yapmaz', async () => {
      confirm.ask.and.resolveTo(false);
      const { c } = render();

      await c.kaliteOnayla(tikla(), c.sandiklar().find(s => s.id === 2)!);

      expect(sandikApi.kaliteOnayla).not.toHaveBeenCalled();
    });

    it('400 reddinde sunucu mesajını gösterir ve güncel durumu yeniden yükler', async () => {
      sandikApi.kaliteOnayla.and.returnValue(
        of({ isSuccess: false, statusCode: 400, error: 'Sandık kapalı değil. · Takip: abc-123' })
      );
      const { c } = render();
      sandikApi.getSandiklar.calls.reset();

      await c.kaliteOnayla(tikla(), c.sandiklar().find(s => s.id === 2)!);

      expect(toast.error).toHaveBeenCalledOnceWith('Sandık kapalı değil. · Takip: abc-123');
      expect(toast.success).not.toHaveBeenCalled();
      expect(sandikApi.getSandiklar).toHaveBeenCalledTimes(1);
    });

    it('409 (eşzamanlı değişiklik) reddinde de listeyi yeniler', async () => {
      sandikApi.kaliteOnayla.and.returnValue(of({ isSuccess: false, statusCode: 409, error: 'Kayıt değişti.' }));
      const { c } = render();
      sandikApi.getSandiklar.calls.reset();

      await c.kaliteOnayla(tikla(), c.sandiklar().find(s => s.id === 2)!);

      expect(toast.error).toHaveBeenCalledOnceWith('Kayıt değişti.');
      expect(sandikApi.getSandiklar).toHaveBeenCalledTimes(1);
      expect(c.kaliteSavingIds().size).toBe(0);
    });

    it('kaldırma reddinde (geçerli onay yok) mesaj verir ve listeyi yeniler', async () => {
      sandikApi.kaliteOnayiKaldir.and.returnValue(
        of({ isSuccess: false, statusCode: 400, error: 'Geçerli kalite onayı yok.' })
      );
      const { c } = render();
      sandikApi.getSandiklar.calls.reset();

      await c.kaliteOnayiKaldir(tikla(), c.sandiklar().find(s => s.id === 3)!);

      expect(toast.error).toHaveBeenCalledOnceWith('Geçerli kalite onayı yok.');
      expect(sandikApi.getSandiklar).toHaveBeenCalledTimes(1);
    });

    it('gerekçe sunucu sınırını aşarsa çağrı yapmaz', async () => {
      confirm.askWithReason.and.resolveTo('x'.repeat(SANDIK_KALITE_GEREKCE_EN_FAZLA + 1));
      const { c } = render();

      await c.kaliteOnayiKaldir(tikla(), c.sandiklar().find(s => s.id === 3)!);

      expect(sandikApi.kaliteOnayiKaldir).not.toHaveBeenCalled();
      expect(toast.error).toHaveBeenCalledOnceWith(
        `Gerekçe en fazla ${SANDIK_KALITE_GEREKCE_EN_FAZLA} karakter olabilir.`
      );
    });

    it('çalışırken aynı sandık için ikinci istek atmaz', async () => {
      const { c } = render();
      const s2 = c.sandiklar().find(s => s.id === 2)!;
      c.kaliteSavingIds.set(new Set([2]));

      await c.kaliteOnayla(tikla(), s2);

      expect(confirm.ask).not.toHaveBeenCalled();
      expect(sandikApi.kaliteOnayla).not.toHaveBeenCalled();
    });

    it('onayı kaldırmak gerekçe ister: boş gerekçede çağrı yapmaz', async () => {
      confirm.askWithReason.and.resolveTo('');
      const { c } = render();

      await c.kaliteOnayiKaldir(tikla(), c.sandiklar().find(s => s.id === 3)!);

      expect(confirm.askWithReason).toHaveBeenCalledTimes(1);
      expect(sandikApi.kaliteOnayiKaldir).not.toHaveBeenCalled();
      expect(toast.error).toHaveBeenCalledWith('Kalite onayını kaldırmak için gerekçe girilmelidir.');
    });

    it('vazgeçilen kaldırmada uyarı vermez ve çağrı yapmaz', async () => {
      confirm.askWithReason.and.resolveTo(null);
      const { c } = render();

      await c.kaliteOnayiKaldir(tikla(), c.sandiklar().find(s => s.id === 3)!);

      expect(sandikApi.kaliteOnayiKaldir).not.toHaveBeenCalled();
      expect(toast.error).not.toHaveBeenCalled();
    });

    it('gerekçeyle onayı kaldırır ve listeyi yeniler; onay mesajında kullanıcı metni kaçışlanır', async () => {
      sandiklar[2] = { ...sandiklar[2], sandikNo: '<b>3</b>' };
      const { c } = render();
      sandikApi.getSandiklar.calls.reset();

      await c.kaliteOnayiKaldir(tikla(), c.sandiklar().find(s => s.id === 3)!);

      expect(confirm.askWithReason.calls.mostRecent().args[0].message).toContain('&lt;b&gt;3&lt;/b&gt;');
      expect(sandikApi.kaliteOnayiKaldir).toHaveBeenCalledOnceWith(3, 'Yanlış sandık onaylandı');
      expect(toast.success).toHaveBeenCalled();
      expect(sandikApi.getSandiklar).toHaveBeenCalledTimes(1);
    });

    it('202 dönerse başarı mesajı vermez ve listeyi yenilemez', async () => {
      sandikApi.kaliteOnayla.and.returnValue(of({ isSuccess: true, statusCode: 202, value: undefined }));
      const { c } = render();
      sandikApi.getSandiklar.calls.reset();

      await c.kaliteOnayla(tikla(), c.sandiklar().find(s => s.id === 2)!);

      expect(toast.success).not.toHaveBeenCalled();
      expect(toast.info).toHaveBeenCalled();
      expect(sandikApi.getSandiklar).not.toHaveBeenCalled();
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
      it(`${ad} bağlamında da aynı kalite izniyle düğmeleri gösterir`, () => {
        kur(tip, menuKod);
        const { el } = render();

        expect(kart(el, '2').querySelector('.card-kalite-btn')).not.toBeNull();
        expect(kart(el, '3').querySelector('.card-kalite-rozet')).not.toBeNull();
        expect(el.querySelector('.us-toplu-kalite-onayla')).not.toBeNull();
      });
    }
  });
});
