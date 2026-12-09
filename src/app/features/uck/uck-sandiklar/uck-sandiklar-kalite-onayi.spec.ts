import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { Subject, of } from 'rxjs';
import { UcKSandiklarComponent } from './uck-sandiklar.component';
import { SandikService } from '../../../core/services/sandik.service';
import { ProjeService } from '../../../core/services/proje.service';
import { LookupService } from '../../../core/services/lookup.service';
import { PdfService } from '../../../core/services/pdf.service';
import { PermissionService } from '../../../core/services/permission.service';
import { ConfirmService } from '../../../core/services/confirm.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import {
  ProjeTipi, SandikDurum, SandikKaliteDurumu, SandikKaliteMaddeSonucu,
} from '../../../core/constants/enums';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { GridService } from '../../../core/services/grid.service';
import {
  ApiResult, SandikDto, SandikKaliteKontrolDto, SandikKaliteOnaySonucDto, SANDIK_KALITE_TOPLU_EN_FAZLA,
  hataSorunMetinleri, sandikKaliteOnayMetni, sandikKaliteOnayiBekliyorMu,
} from '../../../shared/models';

/**
 * Sunucunun kalite kontrol hâli: `uygunlar` Uygun, `uygunsuzlar` Uygun değil (sıra = kimlik); beşi Uygun ise onay
 * geçerli. Kalite durumu Kapandı sandığa göre.
 */
function kontrol(sandikId: number, uygunlar: number[], uygunsuzlar: number[] = []): SandikKaliteKontrolDto {
  const gecerliOnayVar = uygunlar.length === 5;
  const sonuc = (no: number) => uygunlar.includes(no) ? SandikKaliteMaddeSonucu.Uygun
    : uygunsuzlar.includes(no) ? SandikKaliteMaddeSonucu.UygunDegil : null;
  return {
    sandikId, sandikNo: String(sandikId), gecerliOnayVar,
    kaliteDurumu: gecerliOnayVar ? SandikKaliteDurumu.Onaylandi
      : uygunsuzlar.length ? SandikKaliteDurumu.DuzeltmeBekliyor : SandikKaliteDurumu.OnayBekliyor,
    uygunSayisi: uygunlar.length, uygunsuzSayisi: uygunsuzlar.length, toplamMadde: 5,
    maddeler: [1, 2, 3, 4, 5].map(no => ({
      tanimId: no, sira: no, baslik: `Madde ${no}`, aciklama: `Madde ${no} açıklaması.`, sonuc: sonuc(no),
      uygunsuzlukAciklamasi: sonuc(no) === SandikKaliteMaddeSonucu.UygunDegil ? 'Mühür eksik' : null,
      isaretleyenAdi: sonuc(no) ? 'Ayşe Kalite' : null,
      isaretTarihi: sonuc(no) ? '2026-12-05T10:00:00' : null,
    })),
  };
}
/** İlk n madde. */
const ilk = (n: number) => [1, 2, 3, 4, 5].slice(0, n);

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
    kaliteOnayliMi: false, kaliteMaddeToplam: 5, ...ek,
  });

  function kur(projeTipi = ProjeTipi.Normal, menuKod: string = YETKI.SANDIK.UCK_MODULU) {
    sandikApi = jasmine.createSpyObj<SandikService>('SandikService', [
      'getSandiklar', 'topluKaliteOnayla', 'kaliteKontrol', 'kaliteMaddesiIsaretle', 'kaliteOnayGecmisi',
    ]);
    // Kalite Kontrol penceresi: maddeler sandığın kart verisinden (onaylıysa beşi), geçmiş boş.
    sandikApi.kaliteKontrol.and.callFake((id: number) => {
      const s = sandiklar.find(x => x.id === id)!;
      return of({ isSuccess: true, value: kontrol(id, ilk(s.kaliteOnayliMi ? 5 : s.kaliteMaddeSayisi ?? 0)) });
    });
    sandikApi.kaliteMaddesiIsaretle.and.callFake(dto => {
      const s = sandiklar.find(x => x.id === dto.sandikId)!;
      const once = ilk(s.kaliteOnayliMi ? 5 : s.kaliteMaddeSayisi ?? 0).filter(n => n !== dto.maddeTanimId);
      const uygunlar = dto.sonuc === SandikKaliteMaddeSonucu.Uygun ? [...once, dto.maddeTanimId] : once;
      const uygunsuzlar = dto.sonuc === SandikKaliteMaddeSonucu.UygunDegil ? [dto.maddeTanimId] : [];
      return of({ isSuccess: true, value: kontrol(dto.sandikId, uygunlar, uygunsuzlar) });
    });
    sandikApi.kaliteOnayGecmisi.and.callFake((id: number) => of({
      isSuccess: true, value: { sandikId: id, sandikNo: String(id), gecerliOnayVar: false, kayitlar: [] },
    }));
    sandikApi.getSandiklar.and.callFake(() => of({ isSuccess: true, value: sandiklar.map(s => ({ ...s })) }));
    sandikApi.topluKaliteOnayla.and.returnValue(
      of({ isSuccess: true, value: { onaylananSayisi: 2, zatenOnayliSayisi: 1 } })
    );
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
        // 3K bağlamında Grid uçları çağrılmaz; bileşen GridService'i inject() ile alır.
        { provide: GridService, useValue: {} },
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
  /** Kartın kalite kutusu ("Kontrol edildi" / "Kalite kontrol bekliyor"); yoksa null. */
  const kutu = (el: HTMLElement, sandikNo: string) => kart(el, sandikNo).querySelector<HTMLElement>('[data-kalite-kutu]');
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
      kart(el, sandikNo).querySelector<HTMLButtonElement>('[data-kalite-kontrol]')!.click();
      fixture.detectChanges();
      return el.querySelector<HTMLElement>('app-sandik-kalite-kontrol-penceresi')!;
    }

    it('onaylı kartta (sevkli dahil) köşe rozeti yok; yeşil "Kontrol edildi" kutusu, onaylayan ve tarih ipucunda', () => {
      const { el } = render();

      const onayli = kutu(el, '3')!;
      expect(onayli.classList).toContain('is-onayli');
      expect(metin(onayli)).toBe('Kontrol edildi');
      expect(onayli.title).toBe('Kalite onayı: Ayşe Kalite · 20.11.2026 09:15 · Kalite kontrolü: kontrol maddeleri ve onay geçmişi');
      expect(onayli.querySelector('i.ri-checkbox-circle-line')!.getAttribute('aria-hidden')).toBe('true');
      expect(onayli.classList).not.toContain('is-damga');
      expect(metin(kutu(el, '4'))).withContext('sevkli onaylı').toBe('Kontrol edildi');
      const bekleyen = kutu(el, '2')!;
      expect(bekleyen.classList).not.toContain('is-onayli');
      expect(metin(bekleyen)).toBe('Kalite kontrol bekliyor');
      expect(bekleyen.querySelector('i.ri-time-line')!.getAttribute('aria-hidden')).toBe('true');
      expect(el.querySelector('.card-kalite-rozeti, .sandik-card app-kalite-rozeti, .sandik-card.has-kalite-rozeti'))
        .toBeNull();
      expect(el.querySelector('.card-kalite-rozet, .card-kalite')).toBeNull();
    });

    it('sevk edilmiş onaysız sandıkta "Kalite kontrol bekliyor" kutusu yok (sevkte yalnız onaylı görünür)', () => {
      sandiklar = [...sandiklar, sandik(5, SandikDurum.Sevkedildi, { kaliteOnayliMi: false, kaliteMaddeSayisi: 2,
        kaliteMaddeToplam: 5 })];
      const { el } = render();
      expect(kutu(el, '5')).toBeNull();
      expect(metin(kutu(el, '4'))).toBe('Kontrol edildi');
    });

    it('onaylı kartın sağ üst işlem düğmesi yerinde kalır (köşe rozeti için kaydırılmaz)', () => {
      sandiklar[2] = { ...sandiklar[2], silinebilirMi: true };
      tumYazma = true;
      const { el } = render();
      const sil = kart(el, '3').querySelector<HTMLElement>('.card-top-actions')!;
      expect(getComputedStyle(sil).position).not.toBe('absolute');
    });

    it('izinle her kartta tek kalite kutusu (düğme); onay bekleyende vurgulu; eski onay/kaldır/geçmiş düğmeleri yok', () => {
      const { el } = render();

      const beklenen: Record<string, string> = {
        '1': 'Kalite kontrol bekliyor', '2': 'Kalite kontrol bekliyor', '3': 'Kontrol edildi', '4': 'Kontrol edildi',
      };
      for (const no of ['1', '2', '3', '4']) {
        const giris = kart(el, no).querySelector<HTMLButtonElement>('button[data-kalite-kutu][data-kalite-kontrol]');
        expect(giris).withContext(`sandık ${no}`).not.toBeNull();
        expect(giris!.getAttribute('aria-haspopup')).toBe('dialog');
        expect(metin(giris)).toBe(beklenen[no]);
        expect(kart(el, no).querySelectorAll('[data-kalite-kutu]').length).toBe(1);
      }
      expect(kart(el, '2').querySelector('[data-kalite-kontrol]')!.classList).toContain('is-vurgulu');
      for (const no of ['1', '3', '4']) {
        expect(kart(el, no).querySelector('[data-kalite-kontrol]')!.classList).withContext(no).not.toContain('is-vurgulu');
      }
      expect(el.querySelector('.card-kalite-btn, .card-kalite-kaldir, .card-kalite-gecmis')).toBeNull();
      expect(el.querySelector('.us-toplu-kalite-onayla')).not.toBeNull();
      expect(metin(el.querySelector('.us-kalite-sayim .stat-value'))).toBe('2');
    });

    it('kilitli kapalı onaysız kartta (sahaya aktarılmış) giriş vurgusuz; pencerede yeni sonuç verilemez', () => {
      sandiklar.push(sandik(5, SandikDurum.Hazir, { sahayaAktarildiMi: true, kaliteMaddeSayisi: 1 }));
      const { fixture, el } = render();

      expect(kart(el, '5').querySelector('[data-kalite-kontrol]')!.classList).not.toContain('is-vurgulu');
      const pencere = pencereyiAc(fixture, el, '5');
      const kapalilar = Array.from(pencere.querySelectorAll<HTMLButtonElement>('.kk-madde .kk-sonuc__secenek'))
        .map(k => k.disabled);
      expect(kapalilar.every(Boolean)).toBeTrue();
      expect(pencere.querySelector<HTMLButtonElement>('#kk-madde-1-kaldir')!.disabled).toBeFalse();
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

    it('onaysız kartta işaretli madde varsa kutuda "x/5 madde uygun" (ipucunda da); onaylıda ve 0 maddede yok', () => {
      sandiklar[0] = { ...sandiklar[0], kaliteMaddeSayisi: 2 };
      sandiklar[1] = { ...sandiklar[1], kaliteMaddeSayisi: 4 };
      sandiklar[2] = { ...sandiklar[2], kaliteMaddeSayisi: 5 };
      sandiklar[3] = { ...sandiklar[3], kaliteMaddeSayisi: 0 };
      const { el } = render();

      const madde = kart(el, '1').querySelector<HTMLElement>('[data-kalite-kutu] .kk-alt [data-kalite-madde]')!;
      expect(madde).not.toBeNull();
      expect(metin(madde)).toBe('2/5 madde uygun');
      expect(kutu(el, '1')!.title).toBe('Kalite kontrol: 2/5 madde uygun · Kalite kontrolü: kontrol maddeleri ve onay geçmişi');
      expect(metin(kart(el, '2').querySelector('[data-kalite-madde]'))).toBe('4/5 madde uygun');
      // Onaylı kartta "Kontrol edildi" kalır, "x/5" yok.
      expect(kart(el, '3').querySelector('[data-kalite-madde]')).toBeNull();
      expect(metin(kutu(el, '3'))).toBe('Kontrol edildi');
      expect(kart(el, '4').querySelector('[data-kalite-madde]')).toBeNull();
      expect(el.querySelector('.card-kalite-madde, .card-kalite-rozeti')).toBeNull();
    });

    it('Uygun değil maddeli kapalı kartın kutusu "Düzeltme bekliyor" yazar; onay bekleyen sayısına ve süzgecine girer', () => {
      sandiklar[1] = {
        ...sandiklar[1], kaliteMaddeSayisi: 3, kaliteUygunsuzSayisi: 2, kaliteDurumu: SandikKaliteDurumu.DuzeltmeBekliyor,
      };
      const { el, c } = render();

      const duzeltme = kart(el, '2').querySelector<HTMLElement>('[data-kalite-kutu] .kk-alt [data-kalite-duzeltme]')!;
      expect(duzeltme).not.toBeNull();
      expect(metin(duzeltme)).toBe('Düzeltme bekliyor');
      expect(kutu(el, '2')!.title).toBe('Kalite kontrol: 2 madde uygun değil; sandık düzeltme bekliyor · ' +
        'Kalite kontrol: 3/5 madde uygun · Kalite kontrolü: kontrol maddeleri ve onay geçmişi');
      // İkinci satır Uygun sayısını ve düzeltmeyi birlikte gösterir; onaycı için kutu vurgulu kalır.
      expect(metin(kutu(el, '2')!.querySelector('.kk-alt'))).toBe('3/5 madde uygun · Düzeltme bekliyor');
      expect(kutu(el, '2')!.classList).toContain('is-vurgulu');
      expect(kart(el, '1').querySelector('[data-kalite-duzeltme]')).toBeNull();
      expect(kart(el, '3').querySelector('[data-kalite-duzeltme]')).toBeNull();

      expect(c.kaliteBekleyenCount()).toBe(1);
      c.toggleKaliteSuzgeci('bekleyen');
      expect(c.filtered().map(s => s.id)).toEqual([2]);
      expect(el.querySelector('.us-suzgec-onay-bekleyen')!.getAttribute('title')).toContain('düzeltme bekleyenler dahil');
    });

    it('pencerede Uygun değil verilince kartta "Düzeltme bekliyor" yerinde çıkar; düzeltilince kalkar', async () => {
      confirm.askWithReason.and.resolveTo('Mühür eksik');
      sandiklar[1] = { ...sandiklar[1], kaliteMaddeSayisi: 2 };
      const { fixture, el } = render();
      const pencere = pencereyiAc(fixture, el, '2');
      sandikApi.getSandiklar.calls.reset();

      pencere.querySelector<HTMLButtonElement>('#kk-madde-4-uygun-degil')!.click();
      await bekle();
      fixture.detectChanges();

      expect(sandikApi.kaliteMaddesiIsaretle).toHaveBeenCalledOnceWith({
        sandikId: 2, maddeTanimId: 4, sonuc: SandikKaliteMaddeSonucu.UygunDegil, uygunsuzlukAciklamasi: 'Mühür eksik',
      });
      expect(sandikApi.getSandiklar).not.toHaveBeenCalled();
      expect(metin(kart(el, '2').querySelector('[data-kalite-duzeltme]'))).toBe('Düzeltme bekliyor');
      expect(kutu(el, '2')!.title).toContain('Kalite kontrol: 1 madde uygun değil; sandık düzeltme bekliyor');
      expect(metin(kart(el, '2').querySelector('[data-kalite-madde]'))).toBe('2/5 madde uygun');

      pencere.querySelector<HTMLButtonElement>('#kk-madde-4-uygun')!.click();
      fixture.detectChanges();
      expect(kart(el, '2').querySelector('[data-kalite-duzeltme]')).toBeNull();
      expect(sandikApi.getSandiklar).not.toHaveBeenCalled();
    });

    it('madde paydası aktif madde sayısıdır (x/N); toplam bilinmiyorsa (0) madde satırı yok', () => {
      sandiklar[0] = { ...sandiklar[0], kaliteMaddeSayisi: 3, kaliteMaddeToplam: 7 };
      sandiklar[1] = { ...sandiklar[1], kaliteMaddeSayisi: 2, kaliteMaddeToplam: 0 };
      const { el } = render();
      expect(metin(kart(el, '1').querySelector('[data-kalite-madde]'))).toBe('3/7 madde uygun');
      expect(kutu(el, '1')!.title).toContain('Kalite kontrol: 3/7 madde uygun');
      expect(kart(el, '2').querySelector('[data-kalite-madde]')).toBeNull();
      expect(kart(el, '2').querySelector('.kk-alt')).toBeNull();
    });

    it('pencerede madde listesi değişince (kontrol yok) liste yenilenir ve paydalar güncellenir', () => {
      const { fixture, c, el } = render();
      sandiklar[0] = { ...sandiklar[0], kaliteMaddeSayisi: 2, kaliteMaddeToplam: 6 };
      sandikApi.getSandiklar.calls.reset();
      c.kaliteKontrolGuncellendi({ sandikId: 2, onaylandi: false, kontrol: null });
      fixture.detectChanges();
      expect(sandikApi.getSandiklar).toHaveBeenCalledTimes(1);
      expect(metin(kart(el, '1').querySelector('[data-kalite-madde]'))).toBe('2/6 madde uygun');
    });

    it('kutu sandık sayfasına gitmeden pencereyi açar; beşinci madde onay verir, liste yenilenir, yeşil kutu bir kez gelir',
      () => {
        sandiklar[1] = { ...sandiklar[1], kaliteMaddeSayisi: 4 };
        const { fixture, el } = render();
        const router = TestBed.inject(Router);
        const git = spyOn(router, 'navigateByUrl').and.resolveTo(true);
        const tik = tikla();
        kart(el, '2').querySelector<HTMLButtonElement>('[data-kalite-kontrol]')!.dispatchEvent(tik);
        fixture.detectChanges();

        expect(tik.defaultPrevented).toBeTrue();
        const pencere = el.querySelector<HTMLElement>('app-sandik-kalite-kontrol-penceresi')!;
        expect(metin(pencere.querySelector('#kalite-kontrol-aciklama'))).toBe('Sandık 2');
        expect(sandikApi.kaliteKontrol).toHaveBeenCalledOnceWith(2);
        expect(pencere.querySelector('.kk-onayla, .kk-kaldir, app-sandik-malzemeleri')).toBeNull();

        sandikApi.getSandiklar.calls.reset();
        // Sunucunun işaretten sonraki hâli: liste yenilenince kart onaylı gelir.
        sandiklar[1] = { ...sandiklar[1], kaliteOnayliMi: true, kaliteMaddeSayisi: 5, kaliteOnaylayanAdi: 'Ayşe Kalite',
          kaliteOnayTarihi: '2026-12-05T10:00:00' };
        pencere.querySelector<HTMLButtonElement>('#kk-madde-5-uygun')!.click();
        fixture.detectChanges();

        expect(confirm.ask).not.toHaveBeenCalled();
        expect(sandikApi.kaliteMaddesiIsaretle).toHaveBeenCalledOnceWith({ sandikId: 2, maddeTanimId: 5, sonuc: SandikKaliteMaddeSonucu.Uygun });
        expect(toast.success).toHaveBeenCalledOnceWith('Sandık "2" kalite onaylandı.');
        expect(sandikApi.getSandiklar).toHaveBeenCalledTimes(1);
        expect(pencere.querySelector('.kk-karar app-kalite-rozeti')!.classList).toContain('kalite-rozeti--damga');
        // Pencere açıkken arkadaki kartın kutusu onaylı ama animasyonsuz; kapanınca giriş animasyonuyla gelir. Diğer
        // onaylı kartlar animasyonsuz.
        expect(kutu(el, '2')!.classList).toContain('is-onayli');
        expect(kutu(el, '2')!.classList).not.toContain('is-damga');

        pencere.querySelector<HTMLButtonElement>('.kk-kapat')!.click();
        fixture.detectChanges();
        expect(el.querySelector('app-sandik-kalite-kontrol-penceresi')).toBeNull();
        expect(kutu(el, '2')!.classList).toContain('is-damga');
        expect(metin(kutu(el, '2'))).toBe('Kontrol edildi');
        expect(kart(el, '2').querySelector('[data-kalite-madde]')).toBeNull();
        expect(kutu(el, '3')!.classList).not.toContain('is-damga');
        expect(git).not.toHaveBeenCalled();
      });

    it('ara madde işaretlenince liste yeniden çekilmez; animasyon yok, kartta "x/5" yerinde güncellenir', () => {
      const { fixture, el } = render();
      const pencere = pencereyiAc(fixture, el, '2');
      sandikApi.getSandiklar.calls.reset();

      pencere.querySelector<HTMLButtonElement>('#kk-madde-1-uygun')!.click();
      fixture.detectChanges();

      expect(sandikApi.getSandiklar).not.toHaveBeenCalled();
      expect(toast.success).not.toHaveBeenCalled();
      expect(fixture.componentInstance.damgaliSandikIds().has(2)).toBeFalse();
      expect(metin(kart(el, '2').querySelector('[data-kalite-madde]'))).toBe('1/5 madde uygun');

      // Sonuç kaldırılınca da yerinde: 0 maddede madde satırı gider, kutu "bekliyor" kalır.
      pencere.querySelector<HTMLButtonElement>('#kk-madde-1-kaldir')!.click();
      fixture.detectChanges();
      expect(sandikApi.getSandiklar).not.toHaveBeenCalled();
      expect(kart(el, '2').querySelector('[data-kalite-madde]')).toBeNull();
      expect(metin(kutu(el, '2'))).toBe('Kalite kontrol bekliyor');
    });

    it('liste yenilemesinde bayat yanıt yazılmaz: yalnız son isteğin yanıtı karta gelir', () => {
      const { fixture, c, el } = render();
      const ilkYanit = new Subject<ApiResult<SandikDto[]>>();
      const sonYanit = new Subject<ApiResult<SandikDto[]>>();
      sandikApi.getSandiklar.and.returnValues(ilkYanit, sonYanit);

      c.refreshSandiklar();
      c.refreshSandiklar();
      sonYanit.next({ isSuccess: true, value: [{ ...sandiklar[1], kaliteMaddeSayisi: 3 }] });
      ilkYanit.next({ isSuccess: true, value: [{ ...sandiklar[1], kaliteMaddeSayisi: 1 }] });
      fixture.detectChanges();

      expect(metin(kart(el, '2').querySelector('[data-kalite-madde]'))).toBe('3/5 madde uygun');
    });

    /** Kartın 4/5 hâlinden pencerede beşinci maddeyi işaretler ve pencereyi kapatır. */
    function besinciMaddeyleOnaylaVeKapat(fixture: ReturnType<typeof render>['fixture'], el: HTMLElement) {
      sandiklar[1] = { ...sandiklar[1], kaliteOnayliMi: false, kaliteMaddeSayisi: 4 };
      const pencere = pencereyiAc(fixture, el, '2');
      sandiklar[1] = { ...sandiklar[1], kaliteOnayliMi: true, kaliteMaddeSayisi: 5, kaliteOnaylayanAdi: 'Ayşe Kalite' };
      pencere.querySelector<HTMLButtonElement>('#kk-madde-5-uygun')!.click();
      fixture.detectChanges();
      el.querySelector<HTMLButtonElement>('app-sandik-kalite-kontrol-penceresi .kk-kapat')!.click();
      fixture.detectChanges();
    }

    it('yeşil kutunun giriş animasyonu bir kez oynar: animasyon bitince ya da pencere yeniden açılınca tekrar oynamaz', () => {
      sandiklar[1] = { ...sandiklar[1], kaliteMaddeSayisi: 4 };
      const { fixture, el, c } = render();
      const yesil = () => kutu(el, '2')!;

      // İçteki simgenin animasyonu (kabarcıklanır) sayılmaz; kutunun kendi animasyonu bitince damga kalkar. Süzgeç ya da
      // pencere yeniden çizse de oynamaz.
      besinciMaddeyleOnaylaVeKapat(fixture, el);
      expect(yesil().classList).toContain('is-damga');
      yesil().querySelector('.kk-ikon')!.dispatchEvent(new AnimationEvent('animationend', { animationName: 'x', bubbles: true }));
      fixture.detectChanges();
      expect(c.damgaliSandikIds().has(2)).toBeTrue();
      yesil().dispatchEvent(new AnimationEvent('animationend', { animationName: 'x' }));
      fixture.detectChanges();
      expect(c.damgaliSandikIds().has(2)).toBeFalse();
      expect(yesil().classList).not.toContain('is-damga');

      c.toggleKaliteSuzgeci('bekleyen');
      fixture.detectChanges();
      c.toggleKaliteSuzgeci('bekleyen');
      fixture.detectChanges();
      expect(yesil().classList).not.toContain('is-damga');

      pencereyiAc(fixture, el, '2');
      el.querySelector<HTMLButtonElement>('app-sandik-kalite-kontrol-penceresi .kk-kapat')!.click();
      fixture.detectChanges();
      expect(yesil().classList).not.toContain('is-damga');
    });

    it('giriş animasyonu bitmeden (ör. azaltılmış hareket) pencere yeniden açılırsa damga kalkar', () => {
      sandiklar[1] = { ...sandiklar[1], kaliteMaddeSayisi: 4 };
      const { fixture, el, c } = render();
      besinciMaddeyleOnaylaVeKapat(fixture, el);
      expect(c.damgaliSandikIds().has(2)).toBeTrue();

      pencereyiAc(fixture, el, '2');
      expect(c.damgaliSandikIds().has(2)).toBeFalse();
      el.querySelector<HTMLButtonElement>('app-sandik-kalite-kontrol-penceresi .kk-kapat')!.click();
      fixture.detectChanges();
      expect(kutu(el, '2')!.classList).not.toContain('is-damga');
    });

    it('202: pencerede rozet yok, liste yenilenmez, kart "Kontrol edildi" olmaz', () => {
      sandiklar[1] = { ...sandiklar[1], kaliteMaddeSayisi: 4 };
      sandikApi.kaliteMaddesiIsaretle.and.returnValue(of({ isSuccess: true, statusCode: 202, value: undefined }));
      const { fixture, el } = render();
      const pencere = pencereyiAc(fixture, el, '2');
      sandikApi.getSandiklar.calls.reset();

      pencere.querySelector<HTMLButtonElement>('#kk-madde-5-uygun')!.click();
      fixture.detectChanges();

      expect(toast.info).toHaveBeenCalledOnceWith('Sandık "2" kontrol maddesi değişikliği yetkili onayına gönderildi.');
      expect(toast.success).not.toHaveBeenCalled();
      expect(sandikApi.getSandiklar).not.toHaveBeenCalled();
      expect(pencere.querySelector('app-kalite-rozeti')).toBeNull();
      expect(pencere.querySelector('#kk-madde-5-uygun')!.getAttribute('aria-pressed')).toBe('false');
      pencere.querySelector<HTMLButtonElement>('.kk-kapat')!.click();
      fixture.detectChanges();
      expect(kutu(el, '2')!.classList).not.toContain('is-onayli');
      expect(metin(kutu(el, '2')!.querySelector('.kk-baslik'))).toBe('Kalite kontrol bekliyor');
    });

    it('ret: sunucu mesajı ve güncel durum (liste yenilenir)', () => {
      sandikApi.kaliteMaddesiIsaretle.and.returnValue(of({ isSuccess: false, statusCode: 409, error: 'Kayıt değişti.' }));
      const { fixture, el } = render();
      const pencere = pencereyiAc(fixture, el, '2');
      sandikApi.getSandiklar.calls.reset();

      pencere.querySelector<HTMLButtonElement>('#kk-madde-1-uygun')!.click();
      fixture.detectChanges();

      expect(toast.error).toHaveBeenCalledOnceWith('Kayıt değişti.');
      expect(sandikApi.getSandiklar).toHaveBeenCalledTimes(1);
    });

    it('sevkli (kilitli) onaylı sandıkta madde sonucu kaldırılınca gerekçe sorulur, onay kalkar, liste yenilenir',
      async () => {
        const { fixture, el } = render();
        const pencere = pencereyiAc(fixture, el, '4');
        sandikApi.getSandiklar.calls.reset();

        pencere.querySelector<HTMLButtonElement>('#kk-madde-3-kaldir')!.click();
        await bekle();

        expect(confirm.askWithReason).toHaveBeenCalledTimes(1);
        expect(sandikApi.kaliteMaddesiIsaretle).toHaveBeenCalledOnceWith({
          sandikId: 4, maddeTanimId: 3, sonuc: null, gerekce: 'Yanlış sandık onaylandı',
        });
        expect(toast.success).toHaveBeenCalledOnceWith('Sandık "4" kalite onayı kaldırıldı.');
        expect(sandikApi.getSandiklar).toHaveBeenCalledTimes(1);
      });

    it('izin yoksa kutu yalnız görüntüleme (vurgusuz), seçim yok, kutular görünür; pencerede seçenekler salt okunur', () => {
      kaliteYazabilir = false;
      sandiklar[0] = { ...sandiklar[0], kaliteMaddeSayisi: 3 };
      const { fixture, el } = render();

      expect(kart(el, '2').querySelector('[data-kalite-kontrol]')!.classList).not.toContain('is-vurgulu');
      expect(el.querySelector('.us-toplu-kalite-onayla')).toBeNull();
      expect(el.querySelector('.sandik-card input[type=checkbox], .sandik-grid input[type=checkbox]')).toBeNull();
      expect(metin(kutu(el, '3'))).toBe('Kontrol edildi');
      expect(kart(el, '1').querySelector('[data-kalite-madde]')).not.toBeNull();
      const pencere = pencereyiAc(fixture, el, '3');
      const uygunlar = Array.from(pencere.querySelectorAll<HTMLButtonElement>('.kk-madde [data-sonuc="uygun"]'));
      expect(uygunlar.length).toBe(5);
      expect(uygunlar.every(k => k.disabled && k.getAttribute('aria-pressed') === 'true')).toBeTrue();
      expect(Array.from(pencere.querySelectorAll<HTMLButtonElement>('.kk-sonuc__kaldir')).every(k => k.disabled))
        .toBeTrue();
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

    it('seçimde düzeltme bekleyen sandık varsa onay sorusundan önce numaraları doğal sırayla söyler ve durur',
      async () => {
        const duzeltme = { kaliteDurumu: SandikKaliteDurumu.DuzeltmeBekliyor, kaliteUygunsuzSayisi: 1 };
        sandiklar.push(sandik(10, SandikDurum.Hazir, duzeltme), sandik(9, SandikDurum.Hazir));
        sandiklar[1] = { ...sandiklar[1], ...duzeltme };
        const { c } = render();
        c.toggleSelection(10);
        c.toggleSelection(9);
        c.toggleSelection(2);

        await c.seciliSandiklariKaliteOnayla();

        expect(toast.warning).toHaveBeenCalledOnceWith(
          'Uygun olmayan kontrol maddesi olan sandık onaylanamaz. Düzeltme bekleyen seçili sandıklar: 2, 10. ' +
          'Önce maddeleri düzeltin ya da bu sandıkları seçimden çıkarın.'
        );
        expect(confirm.ask).not.toHaveBeenCalled();
        expect(sandikApi.topluKaliteOnayla).not.toHaveBeenCalled();
        expect(c.selectedSandikIds().size).withContext('seçim korunur').toBe(3);
      });

    it('düzeltme uyarısı İngilizce sözlükten gelir', async () => {
      TestBed.inject(TranslationService).switchLanguage('en');
      sandiklar[1] = { ...sandiklar[1], kaliteDurumu: SandikKaliteDurumu.DuzeltmeBekliyor };
      const { c } = render();
      c.toggleSelection(2);

      await c.seciliSandiklariKaliteOnayla();

      expect(toast.warning).toHaveBeenCalledOnceWith(
        'A crate with a nonconforming control item cannot be approved. Selected crates awaiting correction: 2. ' +
        'Correct the items first or remove these crates from the selection.'
      );
      TestBed.inject(TranslationService).switchLanguage('tr');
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
      it(`${ad} bağlamında da aynı kalite izniyle kalite kutusunu ve toplu onayı gösterir`, () => {
        sandiklar[0] = { ...sandiklar[0], kaliteMaddeSayisi: 2 };
        kur(tip, menuKod);
        const { el } = render();

        expect(kart(el, '2').querySelector('[data-kalite-kontrol]')!.classList).toContain('is-vurgulu');
        expect(metin(kutu(el, '3'))).toBe('Kontrol edildi');
        expect(el.querySelector('.us-toplu-kalite-onayla')).not.toBeNull();
        expect(kart(el, '1').querySelector('[data-kalite-madde]')).not.toBeNull();
      });

      it(`${ad} bağlamında "Düzeltme bekliyor" ve onay bekleyen süzgeci aynıdır`, () => {
        sandiklar[1] = { ...sandiklar[1], kaliteUygunsuzSayisi: 1, kaliteDurumu: SandikKaliteDurumu.DuzeltmeBekliyor };
        kur(tip, menuKod);
        const { el, c } = render();

        expect(metin(kart(el, '2').querySelector('[data-kalite-duzeltme]'))).toBe('Düzeltme bekliyor');
        expect(kutu(el, '2')!.title).toContain('Kalite kontrol: 1 madde uygun değil; sandık düzeltme bekliyor');
        c.toggleKaliteSuzgeci('bekleyen');
        expect(c.filtered().map(s => s.id)).toEqual([2]);
      });
    }
  });
});
