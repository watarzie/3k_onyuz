import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { SandikDurum, SandikKaliteDurumu, SandikKaliteMaddeSonucu } from '../../../core/constants/enums';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { ConfirmService } from '../../../core/services/confirm.service';
import { GridService } from '../../../core/services/grid.service';
import { PermissionService } from '../../../core/services/permission.service';
import { SandikService } from '../../../core/services/sandik.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import {
  ApiResult, SANDIK_KALITE_3K_BAGLAMI, SANDIK_KALITE_GEREKCE_EN_FAZLA, SANDIK_KALITE_UYGUNSUZLUK_EN_FAZLA,
  SandikDto, SandikKaliteBaglami, SandikKaliteKontrolDto, SandikKaliteMaddesiIsaretleDto,
  sandikKaliteMaddeleriTamamMi, sandikKaliteMaddeSatirlari,
} from '../../models';
import { ConfirmModalComponent } from '../confirm-modal/confirm-modal.component';
import { KaliteKontrolSonucu, SandikKaliteKontrolPenceresiComponent } from './sandik-kalite-kontrol-penceresi.component';

const BASLIKLAR = [
  'Proje doğrulama ve ürün hazırlığı', 'Malzeme, ambalajlama ve sabitleme', 'Fotoğraf ve arşiv',
  'Sandık kapatma ve dış kontrol', 'Mühür ve ISPM 15 kontrolü',
];
const { Uygun, UygunDegil } = SandikKaliteMaddeSonucu;

/**
 * Sunucunun döndürdüğü kontrol hâli (sıra = tanım kimliği): `uygunlar` Uygun, `uygunsuzlar` Uygun
 * değil ("Mühür eksik"). Hepsi Uygun ise onay geçerli; kalite durumu Kapandı sandığa göre hesaplanır.
 */
function kontrol(
  sandikId: number, uygunlar: number[], uygunsuzlar: number[] = [], ek: Partial<SandikKaliteKontrolDto> = {},
  basliklar: readonly string[] = BASLIKLAR,
): SandikKaliteKontrolDto {
  const gecerliOnayVar = ek.gecerliOnayVar ?? uygunlar.length === basliklar.length;
  const kaliteDurumu = gecerliOnayVar ? SandikKaliteDurumu.Onaylandi
    : uygunsuzlar.length ? SandikKaliteDurumu.DuzeltmeBekliyor : SandikKaliteDurumu.OnayBekliyor;
  return {
    sandikId, sandikNo: String(sandikId),
    gecerliOnayVar, kaliteDurumu,
    uygunSayisi: uygunlar.length,
    uygunsuzSayisi: uygunsuzlar.length,
    toplamMadde: basliklar.length,
    maddeler: basliklar.map((baslik, i) => {
      const sonuc = uygunlar.includes(i + 1) ? Uygun : uygunsuzlar.includes(i + 1) ? UygunDegil : null;
      return {
        tanimId: i + 1, sira: i + 1, baslik, aciklama: `${baslik} açıklaması.`, sonuc,
        uygunsuzlukAciklamasi: sonuc === UygunDegil ? 'Mühür eksik' : null,
        isaretleyenAdi: sonuc ? 'Deneme Kontrolcü' : null,
        isaretTarihi: sonuc ? '2026-12-05T10:30:00' : null,
      };
    }),
    ...ek,
  };
}

describe('Sandık kalite kontrol penceresi', () => {
  let sandikApi: jasmine.SpyObj<SandikService>;
  let confirm: jasmine.SpyObj<ConfirmService>;
  let toast: jasmine.SpyObj<ToastService>;
  let kaliteYazabilir: boolean;
  let maddeYonetebilir: boolean;
  /** Sahte sunucunun sandık başına madde sonuçları. */
  let sunucu: Map<number, { uygun: number[]; uygunsuz: number[] }>;
  const sunucuHali = (id: number) => sunucu.get(id) ??
    (id === 3 ? { uygun: [1, 2, 3, 4, 5], uygunsuz: [] } : { uygun: [1, 2], uygunsuz: [] });

  const sandik = (ek: Partial<SandikDto> = {}): SandikDto => ({
    id: 2, sandikNo: '2', durumId: SandikDurum.Hazir, durumMetni: 'Kapandı', depoLokasyonId: 1,
    depoLokasyonMetni: '3K', urunSayisi: 5, isManuelSandik: false, silinebilirMi: false, depodaSayilacakMi: true,
    kaliteOnayliMi: false, kapanmaTarihi: '2026-11-19T17:05:00', ...ek,
  });
  const onayliSandik = (ek: Partial<SandikDto> = {}) => sandik({
    id: 3, sandikNo: '3', kaliteOnayliMi: true, kaliteOnaylayanAdi: 'Deneme Onaycı',
    kaliteOnayTarihi: '2026-11-20T09:15:00', kaliteMaddeSayisi: 5, kaliteDurumu: SandikKaliteDurumu.Onaylandi, ...ek,
  });

  beforeEach(() => {
    kaliteYazabilir = true;
    maddeYonetebilir = false;
    sunucu = new Map();
    sandikApi = jasmine.createSpyObj<SandikService>('SandikService', [
      'kaliteKontrol', 'kaliteMaddesiIsaretle', 'kaliteOnayGecmisi', 'kaliteOnayla', 'kaliteMaddeTanimlari',
      'kaliteMaddeTanimiEkle',
    ]);
    sandikApi.kaliteOnayla.and.returnValue(of({ isSuccess: true, value: { onaylananSayisi: 1, zatenOnayliSayisi: 0 } }));
    sandikApi.kaliteMaddeTanimlari.and.returnValue(of({
      isSuccess: true, value: BASLIKLAR.map((baslik, i) => ({ id: i + 1, baslik, aciklama: null, sira: i + 1 })),
    }));
    sandikApi.kaliteMaddeTanimiEkle.and.callFake((dto) => of({
      isSuccess: true,
      value: [...BASLIKLAR, dto.baslik].map((baslik, i) => ({ id: i + 1, baslik, aciklama: null, sira: i + 1 })),
    }));
    sandikApi.kaliteKontrol.and.callFake((id: number) => {
      const h = sunucuHali(id);
      return of({ isSuccess: true, value: kontrol(id, h.uygun, h.uygunsuz) });
    });
    sandikApi.kaliteMaddesiIsaretle.and.callFake((dto: SandikKaliteMaddesiIsaretleDto) => {
      const h = sunucuHali(dto.sandikId);
      const uygun = h.uygun.filter((n) => n !== dto.maddeTanimId);
      const uygunsuz = h.uygunsuz.filter((n) => n !== dto.maddeTanimId);
      if (dto.sonuc === Uygun) uygun.push(dto.maddeTanimId);
      if (dto.sonuc === UygunDegil) uygunsuz.push(dto.maddeTanimId);
      sunucu.set(dto.sandikId, { uygun, uygunsuz });
      return of({ isSuccess: true, value: kontrol(dto.sandikId, uygun, uygunsuz) });
    });
    sandikApi.kaliteOnayGecmisi.and.callFake((id: number) => of({
      isSuccess: true, value: { sandikId: id, sandikNo: String(id), gecerliOnayVar: false, kayitlar: [] },
    }));
    confirm = jasmine.createSpyObj<ConfirmService>('ConfirmService', ['ask', 'askWithReason']);
    confirm.ask.and.resolveTo(true);
    confirm.askWithReason.and.resolveTo('Yanlış sandık onaylandı');
    toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error', 'info', 'warning']);

    TestBed.configureTestingModule({
      imports: [SandikKaliteKontrolPenceresiComponent],
      providers: [
        { provide: SandikService, useValue: sandikApi },
        // 3K bağlamında Grid uçları çağrılmaz; bileşen GridService'i inject() ile alır.
        { provide: GridService, useValue: {} },
        { provide: ConfirmService, useValue: confirm },
        { provide: ToastService, useValue: toast },
        {
          provide: PermissionService,
          useValue: {
            loaded: () => true,
            hasAccess: () => true,
            canWrite: (kod: string) => (kod === YETKI.SANDIK.KALITE_ONAYI && kaliteYazabilir) ||
              (kod === YETKI.SANDIK.KALITE_MADDELERI && maddeYonetebilir),
          },
        },
      ],
    });
    TestBed.inject(TranslationService).switchLanguage('tr');
  });

  interface Girdiler {
    kilitli?: boolean;
    durumEtiketi?: string;
    gecmisGorunur?: boolean;
  }

  function render(s: SandikDto = sandik(), g: Girdiler = {}) {
    const fixture = TestBed.createComponent(SandikKaliteKontrolPenceresiComponent);
    fixture.componentRef.setInput('sandik', s);
    fixture.componentRef.setInput('kilitli', g.kilitli ?? false);
    fixture.componentRef.setInput('durumEtiketi', g.durumEtiketi ?? 'KAPANDI');
    fixture.componentRef.setInput('gecmisGorunur', g.gecmisGorunur ?? true);
    fixture.detectChanges();
    const sonuclar: KaliteKontrolSonucu[] = [];
    let kapandi = 0;
    fixture.componentInstance.guncellendi.subscribe((s) => sonuclar.push(s));
    fixture.componentInstance.kapat.subscribe(() => kapandi++);
    const el = fixture.nativeElement as HTMLElement;
    return { fixture, el, c: fixture.componentInstance, sonuclar, kapandi: () => kapandi };
  }

  /** Kontrol yanıtını sabitler (açılış yüklemesi ve yenilemeler). */
  const sunucudaOlsun = (id: number, uygun: number[], uygunsuz: number[] = []) => sunucu.set(id, { uygun, uygunsuz });

  const metin = (e: Element | null) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const bekle = () => new Promise<void>((r) => setTimeout(r));
  const uygunDugmesi = (el: HTMLElement, no: number) => el.querySelector<HTMLButtonElement>(`#kk-madde-${no}-uygun`)!;
  const degilDugmesi = (el: HTMLElement, no: number) =>
    el.querySelector<HTMLButtonElement>(`#kk-madde-${no}-uygun-degil`)!;
  const kaldirDugmesi = (el: HTMLElement, no: number) => el.querySelector<HTMLButtonElement>(`#kk-madde-${no}-kaldir`);
  const madde = (el: HTMLElement, no: number) => el.querySelector<HTMLElement>(`.kk-madde[data-madde="${no}"]`)!;
  /** Maddelerin görünen sonucu: U (Uygun), D (Uygun değil), - (sonuç yok). */
  const secimler = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLElement>('.kk-madde')).map((m) => {
    if (m.querySelector('[data-sonuc="uygun"]')!.getAttribute('aria-pressed') === 'true') return 'U';
    return m.querySelector('[data-sonuc="uygun-degil"]')!.getAttribute('aria-pressed') === 'true' ? 'D' : '-';
  });
  const uygunKapalilar = (el: HTMLElement) =>
    Array.from(el.querySelectorAll<HTMLButtonElement>('.kk-madde [data-sonuc="uygun"]')).map((d) => d.disabled);
  const degilKapalilar = (el: HTMLElement) =>
    Array.from(el.querySelectorAll<HTMLButtonElement>('.kk-madde [data-sonuc="uygun-degil"]')).map((d) => d.disabled);
  /** Görünen sayaç ("Uygun 3/5"); ekran okuyucu metni ayrı. */
  const sayac = (el: HTMLElement) => metin(el.querySelector('.kk-maddeler__sayac [aria-hidden="true"]'));
  const canliSayac = (el: HTMLElement) => metin(el.querySelector('.kk-maddeler__duyuru'));

  describe('görünüm', () => {
    it('erişilebilir pencere: başlık, sandık, durum çipleri ve odak kapat düğmesinde', async () => {
      const { fixture, el } = render(sandik({ ad: 'Elektrik', eksikUrunSayisi: 2, eksikAdet: 5 }));
      await fixture.whenStable();
      const pencere = el.querySelector('[role="dialog"]')!;
      expect(pencere.getAttribute('aria-modal')).toBe('true');
      expect(pencere.getAttribute('aria-labelledby')).toBe('kalite-kontrol-baslik');
      expect(metin(el.querySelector('#kalite-kontrol-baslik'))).toBe('Kalite Kontrol');
      expect(metin(el.querySelector('#kalite-kontrol-aciklama'))).toBe('Sandık 2 · Elektrik');
      expect(metin(el.querySelector('.kk-cip--durum'))).toBe('KAPANDI');
      expect(el.querySelector('.kk-cip--durum')!.getAttribute('data-ton')).toBe('basari');
      expect(metin(el.querySelector('.kk-cip--kapanma'))).toContain('19.11.2026 17:05');
      expect(metin(el.querySelector('.kk-cip--urun'))).toBe('5 ürün');
      expect(metin(el.querySelector('.kk-cip--eksik'))).toBe('Eksik: 2 ürün / 5 adet');
      expect(document.activeElement).toBe(el.querySelector('.tz-modal__close'));
    });

    it('onay bekleyen sandık: boş rozet, hazırlık göstergeleri; onay/kaldır düğmesi ve malzeme bölümü yok', () => {
      const { el } = render(sandik({ eksikUrunSayisi: 1, eksikAdet: 2 }));
      expect(el.querySelector('.kk-bos-rozet')).not.toBeNull();
      expect(el.querySelector('app-kalite-rozeti')).toBeNull();
      expect(metin(el.querySelector('.kk-karar__baslik'))).toBe('Onay bekliyor');
      expect(metin(el.querySelector('.kk-bilgi')))
        .toBe('Bütün kontrol maddeleri Uygun işaretlenince sandık kalite onaylı olur. Onay bilgi amaçlıdır; sevki etkilemez.');
      const satirlar = Array.from(el.querySelectorAll('.kk-hazirlik__satir'))
        .map((s) => [s.getAttribute('data-gosterge'), s.getAttribute('data-ton'), metin(s)]);
      expect(satirlar).toEqual([
        ['kapali', 'tamam', 'Sandık kapalı'],
        ['eksik', 'uyari', 'Eksik: 1 ürün / 2 adet'],
      ]);
      expect(el.querySelector('.kk-onayla, .kk-kaldir')).toBeNull();
      expect(Array.from(el.querySelectorAll('.tz-modal__footer button')).map((d) => d.className))
        .toEqual(['tz-btn kk-kapat']);
      expect(el.querySelector('app-sandik-malzemeleri, .kk-bolum--malzeme')).toBeNull();
    });

    it('onaylı sandık: büyük rozet (damgasız), onaylayan ve tarih; beş madde Uygun', () => {
      const { el } = render(onayliSandik());
      const rozet = el.querySelector<HTMLElement>('.kk-karar app-kalite-rozeti')!;
      expect(rozet.classList).toContain('kalite-rozeti--buyuk');
      expect(rozet.classList).not.toContain('kalite-rozeti--damga');
      expect(rozet.querySelector('svg')!.getAttribute('aria-label'))
        .toBe('Kalite onayı: Deneme Onaycı · 20.11.2026 09:15');
      expect(metin(el.querySelector('.kk-karar__baslik'))).toBe('Kalite onaylı');
      expect(metin(el.querySelector('.kk-onaylayan'))).toBe('Deneme Onaycı');
      expect(metin(el.querySelector('.kk-onay-tarihi'))).toBe('20.11.2026 09:15');
      expect(secimler(el)).toEqual(['U', 'U', 'U', 'U', 'U']);
      expect(sayac(el)).toBe('Uygun 5/5');
    });

    it('maddeler açılışta yüklenir: her madde için Uygun / Uygun değil seçeneği, başlık, açıklama, işaretleyen · tarih',
      () => {
        const { el } = render();
        expect(sandikApi.kaliteKontrol).toHaveBeenCalledOnceWith(2);

        const liste = el.querySelector('ul.kk-maddeler')!;
        expect(liste.getAttribute('aria-labelledby')).toBe('kalite-kontrol-maddeler');
        expect(metin(el.querySelector('#kalite-kontrol-maddeler'))).toBe('Kontrol maddeleri');
        expect(sayac(el)).toBe('Uygun 2/5');
        const sayacOgesi = el.querySelector('.kk-maddeler__sayac')!;
        expect(metin(sayacOgesi.querySelector('.visually-hidden'))).toBe('Kalite kontrol: 2/5 madde uygun');
        expect(sayacOgesi.hasAttribute('aria-live')).toBeFalse();
        expect(el.querySelector('.kk-maddeler__sayac--uygunsuz')).toBeNull();
        expect(canliSayac(el)).withContext('açılışta duyuru yok').toBe('');
        expect(liste.querySelectorAll('li.kk-madde').length).toBe(5);
        expect(secimler(el)).toEqual(['U', 'U', '-', '-', '-']);

        const grup = madde(el, 1).querySelector('.kk-sonuc')!;
        expect(grup.getAttribute('role')).toBe('group');
        expect(metin(el.querySelector(`#${grup.getAttribute('aria-labelledby')}`)))
          .toBe('1. Proje doğrulama ve ürün hazırlığı');
        expect(metin(uygunDugmesi(el, 1))).toBe('Uygun');
        expect(metin(degilDugmesi(el, 1))).toBe('Uygun değil');
        expect(uygunDugmesi(el, 1).getAttribute('aria-describedby')).toBe('kk-madde-1-aciklama kk-madde-1-bilgi');
        expect(metin(madde(el, 1).querySelector('.kk-madde__aciklama')))
          .toBe('Proje doğrulama ve ürün hazırlığı açıklaması.');
        expect(metin(madde(el, 1).querySelector('.kk-madde__isaret'))).toBe('Deneme Kontrolcü · 05.12.2026 10:30');
        expect(madde(el, 1).getAttribute('data-ton')).toBe('success');
        expect(madde(el, 3).getAttribute('data-ton')).toBe('secondary');
        expect(kaldirDugmesi(el, 1)!.getAttribute('aria-label'))
          .toBe('Sonucu kaldır: 1. Proje doğrulama ve ürün hazırlığı');
        expect(kaldirDugmesi(el, 3)).withContext('sonuçsuz maddede kaldırma yok').toBeNull();
        expect(madde(el, 3).querySelector('.kk-madde__isaret')).toBeNull();
        expect(uygunDugmesi(el, 3).getAttribute('aria-describedby')).toBe('kk-madde-3-aciklama');
        expect(uygunKapalilar(el)).toEqual([false, false, false, false, false]);
        expect(degilKapalilar(el)).toEqual([false, false, false, false, false]);
      });

    it('Uygun değil madde: açıklaması düz metin, sayaçta uygunsuz çipi, karar "Düzeltme bekliyor", Onayı tamamla yok',
      () => {
        const k = kontrol(2, [1, 2], [3]);
        k.maddeler[2] = { ...k.maddeler[2], uygunsuzlukAciklamasi: '<b>Mühür</b> eksik' };
        sandikApi.kaliteKontrol.and.returnValue(of({ isSuccess: true, value: k }));
        const { el } = render(sandik({ kaliteDurumu: SandikKaliteDurumu.DuzeltmeBekliyor }));

        expect(secimler(el)).toEqual(['U', 'U', 'D', '-', '-']);
        expect(madde(el, 3).getAttribute('data-ton')).toBe('danger');
        const aciklama = madde(el, 3).querySelector('.kk-madde__uygunsuzluk')!;
        expect(metin(aciklama)).toBe('Uygunsuzluk açıklaması: <b>Mühür</b> eksik');
        expect(aciklama.querySelector('b')).toBeNull();
        expect(degilDugmesi(el, 3).getAttribute('aria-describedby'))
          .toBe('kk-madde-3-aciklama kk-madde-3-uygunsuzluk kk-madde-3-bilgi');
        expect(metin(el.querySelector('.kk-maddeler__sayac--uygunsuz'))).toBe('1 madde uygun değil');
        expect(metin(el.querySelector('.kk-maddeler__sayac .visually-hidden')))
          .toBe('Kalite kontrol: 2/5 madde uygun. 1 madde uygun değil');
        expect(metin(el.querySelector('.kk-karar__baslik'))).toBe('Düzeltme bekliyor');
        expect(el.querySelector('.kk-karar')!.classList).toContain('is-duzeltme');
        expect(metin(el.querySelector('#kalite-kontrol-neden')))
          .toBe('1 madde uygun değil. Maddeler düzeltilip Uygun işaretlenince sandık onaylanır.');
        expect(el.querySelector('.kk-tamamla')).toBeNull();
      });

    it('yükleme hatası: mesaj ve "Tekrar dene" yeniden yükler', () => {
      sandikApi.kaliteKontrol.and.returnValue(of({ isSuccess: false, statusCode: 500, error: 'Sunucu hatası.' }));
      const { fixture, el } = render();
      expect(metin(el.querySelector('.kk-maddeler__durum--hata'))).toContain('Kontrol maddeleri yüklenemedi.');
      expect(el.querySelector('.kk-madde')).toBeNull();
      expect(toast.error).toHaveBeenCalledOnceWith('Sunucu hatası.');

      sandikApi.kaliteKontrol.and.returnValue(of({ isSuccess: true, value: kontrol(2, []) }));
      el.querySelector<HTMLButtonElement>('.kk-tekrar')!.click();
      fixture.detectChanges();
      expect(sandikApi.kaliteKontrol).toHaveBeenCalledTimes(2);
      expect(el.querySelectorAll('.kk-madde').length).toBe(5);
    });

    it('ağ hatası yükleme akışını bitirmez: yeniden denenebilir', () => {
      sandikApi.kaliteKontrol.and.returnValue(throwError(() => new Error('ağ')));
      const { fixture, el, c } = render();
      expect(c.yukleme()).toBe('hata');
      sandikApi.kaliteKontrol.and.returnValue(of({ isSuccess: true, value: kontrol(2, [1]) }));
      c.maddeleriYukle();
      fixture.detectChanges();
      expect(secimler(el)).toEqual(['U', '-', '-', '-', '-']);
    });

    it('yüklenirken bekleme durumu gösterilir', () => {
      sandikApi.kaliteKontrol.and.returnValue(new Subject<ApiResult<SandikKaliteKontrolDto>>());
      const { el } = render();
      expect(metin(el.querySelector('.kk-maddeler__durum'))).toBe('Kontrol maddeleri yükleniyor…');
      expect(el.querySelector('.kk-madde')).toBeNull();
    });

    it('açık sandık: neden yazılır; maddelere sonuç verilebilir', () => {
      const { el } = render(sandik({ durumId: SandikDurum.Hazirlaniyor, durumMetni: 'Hazırlanıyor' }),
        { durumEtiketi: 'HAZIRLANIYOR' });
      expect(metin(el.querySelector('.kk-karar__baslik'))).toBe('Onay verilemez');
      expect(metin(el.querySelector('.kk-neden'))).toContain('Kalite onayı yalnız kapalı sandığa verilir');
      expect(el.querySelector('[data-gosterge="kapali"]')!.getAttribute('data-ton')).toBe('eksik');
      expect(el.querySelector('.kk-cip--durum')!.getAttribute('data-ton')).toBe('uyari');
      expect(uygunKapalilar(el)).toEqual([false, false, false, false, false]);
      expect(degilKapalilar(el)).toEqual([false, false, false, false, false]);
    });

    it('açık sandıkta Uygun değil madde durum üretmez: karar "Onay verilemez" kalır', () => {
      sandikApi.kaliteKontrol.and.returnValue(of({
        isSuccess: true, value: kontrol(2, [1], [2], { kaliteDurumu: null }),
      }));
      const { el } = render(sandik({ durumId: SandikDurum.Hazirlaniyor, durumMetni: 'Hazırlanıyor' }));
      expect(metin(el.querySelector('.kk-karar__baslik'))).toBe('Onay verilemez');
      expect(metin(el.querySelector('.kk-neden'))).toContain('Kalite onayı yalnız kapalı sandığa verilir');
      expect(metin(el.querySelector('.kk-maddeler__sayac--uygunsuz'))).toBe('1 madde uygun değil');
    });
  });

  describe('kilitli seçenekler', () => {
    it('sandık Kapandı değilken listeyi tamamlayacak "Uygun" kapalı ve ipucu yazar; "Uygun değil" açık', () => {
      sunucudaOlsun(2, [1, 2, 3, 5]);
      const { el } = render(sandik({ durumId: SandikDurum.Hazirlaniyor, durumMetni: 'Hazırlanıyor' }));

      expect(uygunKapalilar(el)).toEqual([false, false, false, true, false]);
      expect(degilKapalilar(el)).toEqual([false, false, false, false, false]);
      expect(metin(madde(el, 4).querySelector('.kk-madde__ipucu')))
        .toBe('Son madde sandık kapandıktan sonra Uygun işaretlenir.');
      expect(uygunDugmesi(el, 4).getAttribute('aria-describedby')).toBe('kk-madde-4-aciklama kk-madde-4-bilgi');

      uygunDugmesi(el, 4).click();
      expect(sandikApi.kaliteMaddesiIsaretle).not.toHaveBeenCalled();
    });

    it('Uygun değil maddenin "Uygun"u da listeyi tamamlayacaksa kapalıdır', () => {
      sunucudaOlsun(2, [1, 2, 3, 5], [4]);
      const { el } = render(sandik({ durumId: SandikDurum.Hazirlaniyor, durumMetni: 'Hazırlanıyor' }));
      expect(uygunKapalilar(el)).toEqual([false, false, false, true, false]);
      expect(kaldirDugmesi(el, 4)!.disabled).toBeFalse();
    });

    it('Kapandı sandıkta son "Uygun" açıktır', () => {
      sunucudaOlsun(2, [1, 2, 3, 5]);
      const { el } = render();
      expect(uygunKapalilar(el)).toEqual([false, false, false, false, false]);
      expect(el.querySelector('.kk-madde__ipucu')).toBeNull();
    });

    it('sevkli kilitli sandıkta yeni sonuç verilmez, sonuçlar kaldırılabilir; neden bir kez yazılır', () => {
      const { el } = render(sandik({ durumId: SandikDurum.Sevkedildi, durumMetni: 'Sevkedildi' }),
        { kilitli: true, durumEtiketi: 'SEVK EDİLDİ' });
      expect(uygunKapalilar(el)).toEqual([true, true, true, true, true]);
      expect(degilKapalilar(el)).toEqual([true, true, true, true, true]);
      expect(kaldirDugmesi(el, 1)!.disabled).toBeFalse();
      expect(kaldirDugmesi(el, 2)!.disabled).toBeFalse();
      // Karar alanı nedeni yazıyor: liste notu tekrarlanmaz, kapalı seçenekler nedene bağlanır.
      expect(el.querySelector('.kk-maddeler__not')).toBeNull();
      expect(metin(el.querySelector('#kalite-kontrol-neden'))).toContain('Sandık kilitli');
      expect(uygunDugmesi(el, 3).getAttribute('aria-describedby')).toBe('kk-madde-3-aciklama kalite-kontrol-neden');
      expect(uygunDugmesi(el, 1).getAttribute('aria-describedby'))
        .toBe('kk-madde-1-aciklama kk-madde-1-bilgi kalite-kontrol-neden');
      expect(metin(el.querySelector('[data-gosterge="kapali"]'))).toBe('Sandık sevk edildi');
      expect(el.querySelector('.kk-cip--durum')!.getAttribute('data-ton')).toBe('bilgi');
    });

    it('düzeltmeye açık sevkli sandık (kilitli değil) da yeni sonuç almaz', () => {
      const { el } = render(sandik({ durumId: SandikDurum.Sevkedildi, durumMetni: 'Sevkedildi' }), { kilitli: false });
      expect(uygunKapalilar(el)).toEqual([true, true, true, true, true]);
      expect(degilKapalilar(el)).toEqual([true, true, true, true, true]);
      // Karar alanı başka nedeni (kapalı değil) yazıyor: kilit notu listede kalır ve seçeneklere bağlanır.
      const not = el.querySelector('#kalite-kontrol-maddeler-not');
      expect(metin(not)).toBe('Sevk edilmiş ya da kilitli sandıkta yeni sonuç verilemez; sonuç kaldırılabilir.');
      expect(uygunDugmesi(el, 4).getAttribute('aria-describedby'))
        .toBe('kk-madde-4-aciklama kalite-kontrol-maddeler-not');
    });

    it('kilitli kapalı sandık (sahaya aktarılmış): neden yazılır, yeni sonuç yok', () => {
      const { el } = render(sandik({ sahayaAktarildiMi: true }), { kilitli: true, durumEtiketi: 'SAHAYA AKTARILDI' });
      expect(metin(el.querySelector('.kk-neden'))).toContain('Sandık kilitli');
      expect(el.querySelector('.kk-maddeler__not')).toBeNull();
      expect(uygunKapalilar(el)).toEqual([true, true, true, true, true]);
    });

    it('kalite W yoksa liste salt okunur: bütün seçenekler kapalı, neden bir kez yazar; geçmiş açık gelir', () => {
      kaliteYazabilir = false;
      const { el, c } = render();
      expect(uygunKapalilar(el)).toEqual([true, true, true, true, true]);
      expect(degilKapalilar(el)).toEqual([true, true, true, true, true]);
      expect(kaldirDugmesi(el, 1)!.disabled).toBeTrue();
      expect(el.querySelector('.kk-maddeler__not')).toBeNull();
      expect(metin(el.querySelector('.kk-neden'))).toBe('Kontrol maddelerine sonuç vermek için yetkiniz yok.');
      expect(uygunDugmesi(el, 3).getAttribute('aria-describedby')).toBe('kk-madde-3-aciklama kalite-kontrol-neden');
      expect(el.querySelector('.kk-acilir')!.getAttribute('aria-expanded')).toBe('true');

      // Şablon dışından gelse de istek atılmaz.
      void c.sonucSec(c.maddeler()[2], Uygun);
      expect(sandikApi.kaliteMaddesiIsaretle).not.toHaveBeenCalled();
    });
  });

  describe('sonuç verme', () => {
    it('Uygun: istek gövdesi, yanıttaki hâlle liste, liste yenilenir; onay değişmediyse mesaj yok', () => {
      const { fixture, el, sonuclar } = render();

      uygunDugmesi(el, 3).click();
      fixture.detectChanges();

      expect(confirm.askWithReason).not.toHaveBeenCalled();
      expect(sandikApi.kaliteMaddesiIsaretle).toHaveBeenCalledOnceWith({ sandikId: 2, maddeTanimId: 3, sonuc: Uygun });
      expect(secimler(el)).toEqual(['U', 'U', 'U', '-', '-']);
      expect(sayac(el)).toBe('Uygun 3/5');
      expect(canliSayac(el)).toBe('Kalite kontrol: 3/5 madde uygun');
      expect(metin(madde(el, 3).querySelector('.kk-madde__isaret'))).toBe('Deneme Kontrolcü · 05.12.2026 10:30');
      expect(sonuclar).toEqual([{
        sandikId: 2, onaylandi: false,
        kontrol: {
          uygunSayisi: 3, uygunsuzSayisi: 0, kaliteDurumu: SandikKaliteDurumu.OnayBekliyor, gecerliOnayVar: false,
          toplamMadde: 5,
        },
      }]);
      expect(toast.success).not.toHaveBeenCalled();
      expect(el.querySelector('app-kalite-rozeti')).toBeNull();
    });

    it('seçili seçeneğe yeniden tıklamak istek atmaz', () => {
      const { el } = render();
      uygunDugmesi(el, 1).click();
      expect(sandikApi.kaliteMaddesiIsaretle).not.toHaveBeenCalled();
    });

    it('Uygun değil: açıklama sorulur (kaçışlı mesaj), gövdeye yazılır; madde ve karar düzeltme bekler', async () => {
      confirm.askWithReason.and.resolveTo('Mühür eksik');
      const { fixture, el, sonuclar } = render(sandik({ sandikNo: '<b>2</b>' }));

      degilDugmesi(el, 3).click();
      await bekle();
      fixture.detectChanges();

      const soru = confirm.askWithReason.calls.mostRecent().args[0];
      expect(soru.title).toBe('Uygun Değil');
      expect(soru.message).toContain('&lt;b&gt;2&lt;/b&gt;');
      expect(soru.message).toContain('3. Fotoğraf ve arşiv');
      expect(soru.message).not.toContain('kalite onayı kaldırılır');
      expect(soru.type).toBe('warning');
      expect(soru.confirmText).toBe('Uygun değil olarak işaretle');
      expect(soru.reason!.label).toBe('Uygunsuzluk açıklaması');
      expect(soru.reason!.hint).toContain('500');
      expect(soru.reason!.value).toBe('');
      expect(soru.reason!.maxLength).toBe(SANDIK_KALITE_UYGUNSUZLUK_EN_FAZLA);
      expect(sandikApi.kaliteMaddesiIsaretle).toHaveBeenCalledOnceWith({
        sandikId: 2, maddeTanimId: 3, sonuc: UygunDegil, uygunsuzlukAciklamasi: 'Mühür eksik',
      });
      expect(secimler(el)).toEqual(['U', 'U', 'D', '-', '-']);
      expect(metin(madde(el, 3).querySelector('.kk-madde__uygunsuzluk'))).toBe('Uygunsuzluk açıklaması: Mühür eksik');
      expect(metin(el.querySelector('.kk-karar__baslik'))).toBe('Düzeltme bekliyor');
      expect(canliSayac(el)).toBe('Kalite kontrol: 2/5 madde uygun. 1 madde uygun değil');
      expect(sonuclar[0].kontrol).toEqual(jasmine.objectContaining({
        uygunsuzSayisi: 1, kaliteDurumu: SandikKaliteDurumu.DuzeltmeBekliyor,
      }));
      expect(toast.success).not.toHaveBeenCalled();
    });

    it('Uygun değil: vazgeçilirse istek yok; boş açıklamada uyarır; uzun açıklama kaybolmadan yeniden sorulur',
      async () => {
      const { fixture, el } = render();
      confirm.askWithReason.and.resolveTo(null);
      degilDugmesi(el, 3).click();
      await bekle();
      expect(toast.error).not.toHaveBeenCalled();

      confirm.askWithReason.and.resolveTo('');
      degilDugmesi(el, 3).click();
      await bekle();
      expect(toast.error).toHaveBeenCalledWith('Uygun değil seçilen madde için uygunsuzluk açıklaması yazın.');

      // Sınırı aşan metin: uyarı verilir, soru aynı metinle yeniden açılır; vazgeçilince istek gitmez.
      const uzun = 'x'.repeat(SANDIK_KALITE_UYGUNSUZLUK_EN_FAZLA + 1);
      confirm.askWithReason.calls.reset();
      confirm.askWithReason.and.returnValues(Promise.resolve(uzun), Promise.resolve(null));
      degilDugmesi(el, 3).click();
      await bekle();
      fixture.detectChanges();
      expect(toast.error).toHaveBeenCalledWith('Uygunsuzluk açıklaması en fazla 500 karakter olabilir.');
      expect(confirm.askWithReason).toHaveBeenCalledTimes(2);
      expect(confirm.askWithReason.calls.argsFor(1)[0].reason!.value).toBe(uzun);
      expect(sandikApi.kaliteMaddesiIsaretle).not.toHaveBeenCalled();
      expect(secimler(el)).toEqual(['U', 'U', '-', '-', '-']);

      // Yeniden soruda kısaltılırsa istek gider.
      confirm.askWithReason.calls.reset();
      confirm.askWithReason.and.returnValues(Promise.resolve(uzun), Promise.resolve('Kısa açıklama'));
      degilDugmesi(el, 3).click();
      await bekle();
      expect(sandikApi.kaliteMaddesiIsaretle).toHaveBeenCalledOnceWith({
        sandikId: 2, maddeTanimId: 3, sonuc: UygunDegil, uygunsuzlukAciklamasi: 'Kısa açıklama',
      });
    });

    describe('açıklamayı düzenle', () => {
      const duzenleDugmesi = (el: HTMLElement, no: number) =>
        madde(el, no).querySelector<HTMLButtonElement>('.kk-aciklama-duzenle');

      it('yalnız Uygun değil maddede; mevcut açıklamayla açılır, gövde sonuç 2 + yeni açıklama', async () => {
        sunucudaOlsun(2, [1, 2], [3]);
        confirm.askWithReason.and.resolveTo('Mühür ve etiket eksik');
        const { fixture, el, sonuclar } = render();
        expect(duzenleDugmesi(el, 1)).toBeNull();
        expect(duzenleDugmesi(el, 4)).toBeNull();
        const dugme = duzenleDugmesi(el, 3)!;
        expect(metin(dugme)).toBe('Açıklamayı düzenle');
        expect(dugme.disabled).toBeFalse();

        dugme.click();
        await bekle();
        fixture.detectChanges();

        const soru = confirm.askWithReason.calls.mostRecent().args[0];
        expect(soru.title).toBe('Uygunsuzluk Açıklaması');
        expect(soru.message).toContain('3. Fotoğraf ve arşiv');
        expect(soru.confirmText).toBe('Açıklamayı kaydet');
        expect(soru.reason!.value).toBe('Mühür eksik');
        expect(soru.reason!.maxLength).toBe(SANDIK_KALITE_UYGUNSUZLUK_EN_FAZLA);
        expect(sandikApi.kaliteMaddesiIsaretle).toHaveBeenCalledOnceWith({
          sandikId: 2, maddeTanimId: 3, sonuc: UygunDegil, uygunsuzlukAciklamasi: 'Mühür ve etiket eksik',
        });
        expect(sonuclar.length).toBe(1);
        expect(secimler(el)).toEqual(['U', 'U', 'D', '-', '-']);
      });

      it('metin değişmediyse ya da vazgeçilirse istek gitmez', async () => {
        sunucudaOlsun(2, [1, 2], [3]);
        const { el } = render();
        confirm.askWithReason.and.resolveTo('Mühür eksik');
        duzenleDugmesi(el, 3)!.click();
        await bekle();
        confirm.askWithReason.and.resolveTo(null);
        duzenleDugmesi(el, 3)!.click();
        await bekle();
        expect(confirm.askWithReason).toHaveBeenCalledTimes(2);
        expect(sandikApi.kaliteMaddesiIsaretle).not.toHaveBeenCalled();
        expect(toast.error).not.toHaveBeenCalled();
      });

      it('sevkli ya da kilitli sandıkta kapalı; şablon dışından da soru açılmaz', async () => {
        sunucudaOlsun(2, [1, 2], [3]);
        const { el, c } = render(sandik({ durumId: SandikDurum.Sevkedildi, durumMetni: 'Sevkedildi' }),
          { kilitli: true, durumEtiketi: 'SEVK EDİLDİ' });
        expect(duzenleDugmesi(el, 3)!.disabled).toBeTrue();
        await c.aciklamayiDuzenle(c.maddeler()[2]);
        expect(confirm.askWithReason).not.toHaveBeenCalled();
        expect(sandikApi.kaliteMaddesiIsaretle).not.toHaveBeenCalled();
      });

      it('kilitli kapalı sandıkta (sahaya aktarılmış) da kapalı', () => {
        sunucudaOlsun(2, [1, 2], [3]);
        const { el } = render(sandik({ sahayaAktarildiMi: true }), { kilitli: true });
        expect(duzenleDugmesi(el, 3)!.disabled).toBeTrue();
      });

      it('kalite W yoksa gösterilmez', () => {
        kaliteYazabilir = false;
        sunucudaOlsun(2, [1, 2], [3]);
        const { el } = render();
        expect(duzenleDugmesi(el, 3)).toBeNull();
        expect(metin(madde(el, 3).querySelector('.kk-madde__uygunsuzluk'))).toBe('Uygunsuzluk açıklaması: Mühür eksik');
      });
    });

    it('Uygun değil maddeyi düzeltmek (Uygun) soru sormaz', () => {
      sunucudaOlsun(2, [1, 2], [3]);
      const { fixture, el } = render();
      uygunDugmesi(el, 3).click();
      fixture.detectChanges();
      expect(confirm.askWithReason).not.toHaveBeenCalled();
      expect(sandikApi.kaliteMaddesiIsaretle).toHaveBeenCalledOnceWith({ sandikId: 2, maddeTanimId: 3, sonuc: Uygun });
      expect(secimler(el)).toEqual(['U', 'U', 'U', '-', '-']);
      expect(el.querySelector('.kk-madde__uygunsuzluk')).toBeNull();
      expect(metin(el.querySelector('.kk-karar__baslik'))).toBe('Onay bekliyor');
    });

    it('beşinci Uygun onayı verir: mühürlü rozet, başarı mesajı, liste mühürle yenilenir, geçmiş yenilenir', () => {
      sunucudaOlsun(2, [1, 2, 3, 4]);
      const { fixture, el, sonuclar } = render(sandik(), { gecmisGorunur: true });
      el.querySelector<HTMLButtonElement>('.kk-acilir')!.click();
      fixture.detectChanges();
      sandikApi.kaliteOnayGecmisi.calls.reset();

      uygunDugmesi(el, 5).click();
      fixture.detectChanges();

      expect(toast.success).toHaveBeenCalledOnceWith('Sandık "2" kalite onaylandı.');
      expect(sonuclar).toEqual([{
        sandikId: 2, onaylandi: true,
        kontrol: {
          uygunSayisi: 5, uygunsuzSayisi: 0, kaliteDurumu: SandikKaliteDurumu.Onaylandi, gecerliOnayVar: true,
          toplamMadde: 5,
        },
      }]);
      expect(canliSayac(el)).withContext('onay değişimini yalnız karar başlığı duyurur').toBe('');
      const rozet = el.querySelector<HTMLElement>('.kk-karar app-kalite-rozeti')!;
      expect(rozet.classList).toContain('kalite-rozeti--damga');
      expect(metin(el.querySelector('.kk-karar__baslik'))).toBe('Kalite onaylı');
      expect(metin(el.querySelector('.kk-onay-bilgisi'))).toBe('Az önce onaylandı');
      expect(el.querySelector('.kk-maddeler__sayac')!.classList).toContain('is-tamam');
      expect(sandikApi.kaliteOnayGecmisi).toHaveBeenCalledTimes(1);
    });

    it('liste yenilenince sandık girdisinden onaylayan ve tarih gelir; mühür sürer', () => {
      sunucudaOlsun(2, [1, 2, 3, 4]);
      const { fixture, el } = render();
      uygunDugmesi(el, 5).click();
      fixture.componentRef.setInput('sandik', sandik({
        kaliteOnayliMi: true, kaliteOnaylayanAdi: 'Deneme Onaycı', kaliteOnayTarihi: '2026-12-05T10:00:00',
      }));
      fixture.detectChanges();
      expect(metin(el.querySelector('.kk-onaylayan'))).toBe('Deneme Onaycı');
      expect(el.querySelector('app-kalite-rozeti')!.classList).toContain('kalite-rozeti--damga');
      expect(sandikApi.kaliteKontrol).toHaveBeenCalledTimes(1);
    });

    it('onaysız sandıkta sonucu kaldırmak gerekçe sormaz', () => {
      const { fixture, el, sonuclar } = render();
      kaldirDugmesi(el, 2)!.click();
      fixture.detectChanges();

      expect(confirm.askWithReason).not.toHaveBeenCalled();
      expect(sandikApi.kaliteMaddesiIsaretle).toHaveBeenCalledOnceWith({ sandikId: 2, maddeTanimId: 2, sonuc: null });
      expect(secimler(el)).toEqual(['U', '-', '-', '-', '-']);
      expect(kaldirDugmesi(el, 2)).toBeNull();
      expect(sonuclar[0].kontrol).toEqual(jasmine.objectContaining({ uygunSayisi: 1, gecerliOnayVar: false }));
    });

    it('istek sürerken seçenekler kilitli, hedef sonuç ve bekleme gösterilir; çift istek yok, pencere kapanmaz', () => {
      const cevap = new Subject<ApiResult<SandikKaliteKontrolDto>>();
      sandikApi.kaliteMaddesiIsaretle.and.returnValue(cevap);
      const { fixture, el, c, kapandi } = render();

      uygunDugmesi(el, 3).click();
      fixture.detectChanges();
      uygunDugmesi(el, 4).click();
      fixture.detectChanges();

      expect(sandikApi.kaliteMaddesiIsaretle).toHaveBeenCalledTimes(1);
      expect(uygunKapalilar(el)).toEqual([true, true, true, true, true]);
      expect(degilKapalilar(el)).toEqual([true, true, true, true, true]);
      expect(kaldirDugmesi(el, 1)!.disabled).toBeTrue();
      expect(secimler(el)).toEqual(['U', 'U', 'U', '-', '-']);
      expect(madde(el, 3).querySelector('.spinner-border')).not.toBeNull();
      expect(madde(el, 4).querySelector('.spinner-border')).toBeNull();
      expect(el.querySelector('[role="dialog"]')!.getAttribute('aria-busy')).toBe('true');
      expect(el.querySelector<HTMLButtonElement>('.tz-modal__close')!.disabled).toBeTrue();
      expect(el.querySelector<HTMLButtonElement>('.kk-kapat')!.disabled).toBeTrue();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      el.querySelector<HTMLElement>('.tz-modal-backdrop')!.click();
      expect(kapandi()).toBe(0);

      cevap.next({ isSuccess: true, value: kontrol(2, [1, 2, 3]) });
      fixture.detectChanges();
      expect(c.islem()).toBeNull();
      expect(uygunKapalilar(el)).toEqual([false, false, false, false, false]);
    });

    it('istekten sonra odak aynı seçenekte kalır; kaldırılınca aynı maddenin ilk seçeneğine geçer', async () => {
      const { fixture, el } = render();
      uygunDugmesi(el, 3).focus();
      uygunDugmesi(el, 3).click();
      fixture.detectChanges();
      await fixture.whenStable();
      expect(document.activeElement).toBe(uygunDugmesi(el, 3));

      kaldirDugmesi(el, 2)!.focus();
      kaldirDugmesi(el, 2)!.click();
      fixture.detectChanges();
      await fixture.whenStable();
      expect(kaldirDugmesi(el, 2)).toBeNull();
      expect(document.activeElement).toBe(uygunDugmesi(el, 2));
    });

    it('202: yetkili onayına gönderildi bilgisi; seçim eski hâline döner, liste yenilenmez', async () => {
      sandikApi.kaliteMaddesiIsaretle.and.returnValue(of({ isSuccess: true, statusCode: 202, value: undefined }));
      const { fixture, el, sonuclar } = render();

      uygunDugmesi(el, 3).click();
      fixture.detectChanges();
      await fixture.whenStable();

      expect(toast.info).toHaveBeenCalledOnceWith('Sandık "2" kontrol maddesi değişikliği yetkili onayına gönderildi.');
      expect(toast.success).not.toHaveBeenCalled();
      expect(sonuclar).toEqual([]);
      expect(secimler(el)).toEqual(['U', 'U', '-', '-', '-']);
      expect(uygunKapalilar(el)).toEqual([false, false, false, false, false]);
      expect(sandikApi.kaliteKontrol).toHaveBeenCalledTimes(1);
    });

    for (const [durum, mesaj] of [
      [400, 'Son kontrol maddesi sandık kapandıktan sonra işaretlenebilir. · Takip: abc-123'],
      [409, 'Kayıt değişti.'], [404, 'Sandık bulunamadı.'],
    ] as const) {
      it(`${durum} reddi: sunucu mesajı; maddeler ve liste güncel durumla yenilenir`, () => {
        sandikApi.kaliteMaddesiIsaretle.and.returnValue(of({ isSuccess: false, statusCode: durum, error: mesaj }));
        const { fixture, el, sonuclar } = render();

        uygunDugmesi(el, 3).click();
        fixture.detectChanges();

        expect(toast.error).toHaveBeenCalledOnceWith(mesaj);
        expect(toast.success).not.toHaveBeenCalled();
        expect(sonuclar).toEqual([{ sandikId: 2, onaylandi: false, kontrol: null }]);
        expect(sandikApi.kaliteKontrol).toHaveBeenCalledTimes(2);
        expect(secimler(el)).toEqual(['U', 'U', '-', '-', '-']);
      });
    }

    it('ağ hatası: hata mesajı; liste yenilenmez, seçenekler yeniden kullanılabilir', () => {
      sandikApi.kaliteMaddesiIsaretle.and.returnValue(throwError(() => new Error('ağ')));
      const { fixture, el, sonuclar } = render();

      uygunDugmesi(el, 3).click();
      fixture.detectChanges();

      expect(toast.error).toHaveBeenCalledOnceWith('Kontrol maddesi kaydedilirken sunucu ile iletişim kurulamadı.');
      expect(sonuclar).toEqual([]);
      expect(secimler(el)).toEqual(['U', 'U', '-', '-', '-']);
      expect(uygunKapalilar(el)).toEqual([false, false, false, false, false]);
    });
  });

  describe('onaylı sandık (sonucu kaldırmak ya da Uygun değil onayı düşürür)', () => {
    it('kaldırma gerekçeyle; mesajda kullanıcı metni kaçışlanır; rozet gider, liste yenilenir', async () => {
      const { fixture, el, sonuclar } = render(onayliSandik({ sandikNo: '<b>3</b>' }));

      kaldirDugmesi(el, 2)!.click();
      await bekle();
      fixture.detectChanges();

      const soru = confirm.askWithReason.calls.mostRecent().args[0];
      expect(soru.title).toBe('Kalite Onayını Kaldır');
      expect(soru.message).toContain('&lt;b&gt;3&lt;/b&gt;');
      expect(soru.message).toContain('2. Malzeme, ambalajlama ve sabitleme');
      expect(soru.reason!.label).toBe('Gerekçe');
      expect(sandikApi.kaliteMaddesiIsaretle).toHaveBeenCalledOnceWith({
        sandikId: 3, maddeTanimId: 2, sonuc: null, gerekce: 'Yanlış sandık onaylandı',
      });
      expect(toast.success).toHaveBeenCalledOnceWith('Sandık "<b>3</b>" kalite onayı kaldırıldı.');
      expect(sonuclar).toEqual([{
        sandikId: 3, onaylandi: false,
        kontrol: {
          uygunSayisi: 4, uygunsuzSayisi: 0, kaliteDurumu: SandikKaliteDurumu.OnayBekliyor, gecerliOnayVar: false,
          toplamMadde: 5,
        },
      }]);
      expect(canliSayac(el)).toBe('');
      expect(el.querySelector('app-kalite-rozeti')).toBeNull();
      expect(el.querySelector('.kk-bos-rozet')).not.toBeNull();
      expect(secimler(el)).toEqual(['U', '-', 'U', 'U', 'U']);
    });

    it('Uygun değil: yalnız açıklama sorulur (onayın düşeceği yazar), ayrı gerekçe gönderilmez', async () => {
      confirm.askWithReason.and.resolveTo('Fotoğraf eksik');
      const { fixture, el, sonuclar } = render(onayliSandik());

      degilDugmesi(el, 3).click();
      await bekle();
      fixture.detectChanges();

      expect(confirm.askWithReason).toHaveBeenCalledTimes(1);
      const soru = confirm.askWithReason.calls.mostRecent().args[0];
      expect(soru.type).toBe('danger');
      expect(soru.message).toContain('Sandık kalite onaylı: bu işaretle kalite onayı kaldırılır.');
      expect(soru.reason!.label).toBe('Uygunsuzluk açıklaması');
      expect(sandikApi.kaliteMaddesiIsaretle).toHaveBeenCalledOnceWith({
        sandikId: 3, maddeTanimId: 3, sonuc: UygunDegil, uygunsuzlukAciklamasi: 'Fotoğraf eksik',
      });
      expect(toast.success).toHaveBeenCalledOnceWith('Sandık "3" kalite onayı kaldırıldı.');
      expect(sonuclar[0].kontrol).toEqual(jasmine.objectContaining({
        gecerliOnayVar: false, kaliteDurumu: SandikKaliteDurumu.DuzeltmeBekliyor,
      }));
      expect(metin(el.querySelector('.kk-karar__baslik'))).toBe('Düzeltme bekliyor');
      expect(el.querySelector('app-kalite-rozeti')).toBeNull();
    });

    it('soru sürerken sonuç değişmez; pencere kapatılamaz ve seçenekler kilitli', async () => {
      let yanitla!: (gerekce: string | null) => void;
      confirm.askWithReason.and.returnValue(new Promise((r) => (yanitla = r)));
      const { fixture, el, c, kapandi } = render(onayliSandik());

      kaldirDugmesi(el, 2)!.click();
      fixture.detectChanges();
      expect(c.soruluyor()).toBeTrue();
      expect(secimler(el)).toEqual(['U', 'U', 'U', 'U', 'U']);
      expect(uygunKapalilar(el)).toEqual([true, true, true, true, true]);
      expect(kaldirDugmesi(el, 2)!.disabled).toBeTrue();
      expect(el.querySelector<HTMLButtonElement>('.tz-modal__close')!.disabled).toBeTrue();

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      el.querySelector<HTMLElement>('.tz-modal-backdrop')!.click();
      c.kapatIste();
      expect(kapandi()).toBe(0);

      yanitla('Yanlış sandık onaylandı');
      await bekle();
      fixture.detectChanges();
      expect(c.soruluyor()).toBeFalse();
      expect(sandikApi.kaliteMaddesiIsaretle).toHaveBeenCalledTimes(1);
    });

    it('vazgeçilirse istek yok, sonuç kalır; boş gerekçede uyarır', async () => {
      confirm.askWithReason.and.resolveTo(null);
      const { fixture, el } = render(onayliSandik());
      kaldirDugmesi(el, 2)!.click();
      await bekle();
      fixture.detectChanges();
      expect(toast.error).not.toHaveBeenCalled();
      expect(secimler(el)[1]).toBe('U');

      confirm.askWithReason.and.resolveTo('');
      kaldirDugmesi(el, 2)!.click();
      await bekle();
      fixture.detectChanges();
      expect(toast.error).toHaveBeenCalledOnceWith('Kalite onayını kaldırmak için gerekçe girilmelidir.');
      expect(sandikApi.kaliteMaddesiIsaretle).not.toHaveBeenCalled();
      expect(secimler(el)[1]).toBe('U');
    });

    it('gerekçe sunucu sınırını aşarsa istek yok', async () => {
      confirm.askWithReason.and.resolveTo('x'.repeat(SANDIK_KALITE_GEREKCE_EN_FAZLA + 1));
      const { el } = render(onayliSandik());
      kaldirDugmesi(el, 1)!.click();
      await bekle();
      expect(sandikApi.kaliteMaddesiIsaretle).not.toHaveBeenCalled();
      expect(toast.error)
        .toHaveBeenCalledOnceWith(`Gerekçe en fazla ${SANDIK_KALITE_GEREKCE_EN_FAZLA} karakter olabilir.`);
    });

    it('soru reddedilse (hata) de kilit kalkar', async () => {
      confirm.askWithReason.and.rejectWith(new Error('beklenmedik'));
      const { c } = render(onayliSandik());
      await expectAsync(c.sonucSec(c.maddeler()[1], null)).toBeRejected();
      expect(c.soruluyor()).toBeFalse();
      expect(sandikApi.kaliteMaddesiIsaretle).not.toHaveBeenCalled();
    });

    it('sevkli (kilitli) onaylı sandıkta da sonuç kaldırılabilir; yeniden verilemez', async () => {
      const { fixture, el } = render(onayliSandik({ durumId: SandikDurum.Sevkedildi, durumMetni: 'Sevkedildi' }),
        { kilitli: true, durumEtiketi: 'SEVK EDİLDİ' });
      expect(el.querySelector('.kk-karar app-kalite-rozeti')).not.toBeNull();
      expect(uygunKapalilar(el)).toEqual([true, true, true, true, true]);
      expect(kaldirDugmesi(el, 5)!.disabled).toBeFalse();

      kaldirDugmesi(el, 5)!.click();
      await bekle();
      fixture.detectChanges();
      expect(sandikApi.kaliteMaddesiIsaretle).toHaveBeenCalledOnceWith({
        sandikId: 3, maddeTanimId: 5, sonuc: null, gerekce: 'Yanlış sandık onaylandı',
      });
      expect(secimler(el)[4]).toBe('-');
      expect(uygunDugmesi(el, 5).disabled).withContext('sevkli: kaldırılan madde yeniden Uygun olamaz').toBeTrue();
    });

    it('202: bilgi verir, rozet ve sonuç kalır, liste yenilenmez', async () => {
      sandikApi.kaliteMaddesiIsaretle.and.returnValue(of({ isSuccess: true, statusCode: 202, value: undefined }));
      const { fixture, el, sonuclar } = render(onayliSandik());
      kaldirDugmesi(el, 2)!.click();
      await bekle();
      fixture.detectChanges();
      expect(toast.info).toHaveBeenCalledOnceWith('Sandık "3" kontrol maddesi değişikliği yetkili onayına gönderildi.');
      expect(toast.success).not.toHaveBeenCalled();
      expect(sonuclar).toEqual([]);
      expect(el.querySelector('app-kalite-rozeti')).not.toBeNull();
      expect(secimler(el)[1]).toBe('U');
    });
  });

  describe('geçmiş', () => {
    it('onaycıda geçmiş daraltılmış gelir; açılınca o sandık için yüklenir', () => {
      const { fixture, el } = render();
      const acilir = el.querySelector<HTMLButtonElement>('.kk-acilir')!;
      expect(acilir.getAttribute('aria-expanded')).toBe('false');
      expect(el.querySelector('app-sandik-kalite-gecmisi')).toBeNull();
      expect(sandikApi.kaliteOnayGecmisi).not.toHaveBeenCalled();

      acilir.click();
      fixture.detectChanges();
      expect(acilir.getAttribute('aria-expanded')).toBe('true');
      expect(sandikApi.kaliteOnayGecmisi).toHaveBeenCalledOnceWith(2);
      expect(el.querySelector('#kalite-kontrol-gecmis .skg-bos')).not.toBeNull();
    });

    it('geçmiş bölümü girdiye bağlı (ekranın rota izni)', () => {
      const { el } = render(sandik(), { gecmisGorunur: false });
      expect(el.querySelector('.kk-bolum--gecmis')).toBeNull();
    });
  });

  describe('kapatma', () => {
    it('Kapat, başlıktaki kapat, arka plan ve Esc kapatır', async () => {
      const { el, kapandi } = render();
      el.querySelector<HTMLButtonElement>('.kk-kapat')!.click();
      el.querySelector<HTMLButtonElement>('.tz-modal__close')!.click();
      el.querySelector<HTMLElement>('.tz-modal-backdrop')!.click();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await bekle();
      expect(kapandi()).toBe(4);
    });
  });

  describe('parametrik madde listesi (x/N)', () => {
    /** Altı aktif madde: ilk beşi BASLIKLAR, altıncı sonradan eklenen (açıklamasız). */
    const altiMadde = (sandikId: number, uygunlar: number[], ek: Partial<SandikKaliteKontrolDto> = {}) => {
      const k = kontrol(sandikId, uygunlar, [], ek, [...BASLIKLAR, 'Etiket kontrolü']);
      k.maddeler[5] = { ...k.maddeler[5], aciklama: null };
      return k;
    };

    it('sayaç ve ekran okuyucu metni N ile; açıklamasız madde açıklama bağı taşımaz', () => {
      sandikApi.kaliteKontrol.and.returnValue(of({ isSuccess: true, value: altiMadde(2, [1, 2, 3]) }));
      const { el } = render();
      expect(sayac(el)).toBe('Uygun 3/6');
      expect(metin(el.querySelector('.kk-maddeler__sayac .visually-hidden'))).toBe('Kalite kontrol: 3/6 madde uygun');
      expect(metin(madde(el, 6).querySelector('.kk-madde__baslik'))).toBe('6. Etiket kontrolü');
      expect(madde(el, 6).querySelector('.kk-madde__aciklama')).toBeNull();
      expect(uygunDugmesi(el, 6).getAttribute('aria-describedby')).toBeNull();
    });

    it('açık sandıkta son madde kilidi N−1 ile: 5/6 iken kalan maddenin "Uygun"u kilitli', () => {
      sandikApi.kaliteKontrol.and.returnValue(of({ isSuccess: true, value: altiMadde(2, [1, 2, 3, 4, 5]) }));
      const { el } = render(sandik({ durumId: SandikDurum.Hazirlaniyor, durumMetni: 'Hazırlanıyor' }));
      expect(uygunKapalilar(el)).toEqual([false, false, false, false, false, true]);
      expect(metin(madde(el, 6).querySelector('.kk-madde__ipucu')))
        .toBe('Son madde sandık kapandıktan sonra Uygun işaretlenir.');
    });

    it('onaylı sandıkta sonradan eklenen maddeye Uygun verilebilir; gerekçe sorulmaz, onay sürer', () => {
      sandikApi.kaliteKontrol.and.returnValue(of({
        isSuccess: true, value: altiMadde(3, [1, 2, 3, 4, 5], { gecerliOnayVar: true }),
      }));
      sandikApi.kaliteMaddesiIsaretle.and.returnValue(of({
        isSuccess: true, value: altiMadde(3, [1, 2, 3, 4, 5, 6], { gecerliOnayVar: true }),
      }));
      const { fixture, el, sonuclar } = render(onayliSandik());
      expect(sayac(el)).toBe('Uygun 5/6');
      expect(metin(el.querySelector('.kk-karar__baslik'))).toBe('Kalite onaylı');
      expect(uygunDugmesi(el, 6).disabled).toBeFalse();

      uygunDugmesi(el, 6).click();
      fixture.detectChanges();

      expect(confirm.askWithReason).not.toHaveBeenCalled();
      expect(sandikApi.kaliteMaddesiIsaretle).toHaveBeenCalledOnceWith({ sandikId: 3, maddeTanimId: 6, sonuc: Uygun });
      expect(toast.success).not.toHaveBeenCalled();
      expect(sonuclar).toEqual([{
        sandikId: 3, onaylandi: false,
        kontrol: {
          uygunSayisi: 6, uygunsuzSayisi: 0, kaliteDurumu: SandikKaliteDurumu.Onaylandi, gecerliOnayVar: true,
          toplamMadde: 6,
        },
      }]);
    });
  });

  describe('Onayı tamamla', () => {
    /** Madde kaldırıldıktan sonraki hâl: kalan bütün aktif maddeler Uygun, onay yok. */
    const tamamOnaysiz = (sandikId: number) =>
      kontrol(sandikId, [1, 2, 3, 4, 5], [], { gecerliOnayVar: false });

    it('kapalı onaysız sandıkta bütün maddeler Uygunsa görünür; onaylar, maddeleri ve listeyi yeniler', () => {
      sandikApi.kaliteKontrol.and.returnValue(of({ isSuccess: true, value: tamamOnaysiz(2) }));
      const { fixture, el, sonuclar } = render();
      const dugme = el.querySelector<HTMLButtonElement>('.kk-tamamla')!;
      expect(metin(dugme)).toBe('Onayı tamamla');
      expect(metin(el.querySelector('#kalite-kontrol-tamamla-bilgi'))).toContain('madde listesi değişti');

      sandikApi.kaliteKontrol.and.returnValue(of({ isSuccess: true, value: kontrol(2, [1, 2, 3, 4, 5]) }));
      dugme.click();
      fixture.detectChanges();

      expect(sandikApi.kaliteOnayla).toHaveBeenCalledOnceWith(2);
      expect(toast.success).toHaveBeenCalledOnceWith('Sandık "2" kalite onaylandı.');
      expect(sandikApi.kaliteKontrol).toHaveBeenCalledTimes(2);
      expect(sonuclar).toEqual([{ sandikId: 2, onaylandi: true, kontrol: null }]);
      expect(el.querySelector('.kk-tamamla')).toBeNull();
      expect(el.querySelector('.kk-karar app-kalite-rozeti')!.classList).toContain('kalite-rozeti--damga');
    });

    for (const [ad, s, g, yazabilir] of [
      ['kapalı değil', sandik({ durumId: SandikDurum.Hazirlaniyor, durumMetni: 'Hazırlanıyor' }), {}, true],
      ['kilitli', sandik({ sahayaAktarildiMi: true }), { kilitli: true }, true],
      ['kalite W yok', sandik(), {}, false],
    ] as const) {
      it(`${ad}: düğme yok`, () => {
        kaliteYazabilir = yazabilir;
        sandikApi.kaliteKontrol.and.returnValue(of({ isSuccess: true, value: tamamOnaysiz(2) }));
        const { el } = render(s, g);
        expect(el.querySelector('.kk-tamamla')).toBeNull();
      });
    }

    it('eksik madde varken düğme yok', () => {
      const { el } = render();
      expect(el.querySelector('.kk-tamamla')).toBeNull();
    });

    it('Uygun değil madde varken düğme yok (sayılar tutsa bile)', () => {
      sandikApi.kaliteKontrol.and.returnValue(of({
        isSuccess: true, value: { ...tamamOnaysiz(2), uygunsuzSayisi: 1, kaliteDurumu: SandikKaliteDurumu.DuzeltmeBekliyor },
      }));
      const { el } = render();
      expect(el.querySelector('.kk-tamamla')).toBeNull();
      expect(metin(el.querySelector('.kk-karar__baslik'))).toBe('Düzeltme bekliyor');
    });

    it('ret: sunucu mesajı, maddeler ve liste güncel durumla yenilenir', () => {
      sandikApi.kaliteKontrol.and.returnValue(of({ isSuccess: true, value: tamamOnaysiz(2) }));
      sandikApi.kaliteOnayla.and.returnValue(of({ isSuccess: false, statusCode: 400, error: 'Sandık kapalı değil.' }));
      const { fixture, el, sonuclar } = render();
      el.querySelector<HTMLButtonElement>('.kk-tamamla')!.click();
      fixture.detectChanges();
      expect(toast.error).toHaveBeenCalledOnceWith('Sandık kapalı değil.');
      expect(toast.success).not.toHaveBeenCalled();
      expect(sandikApi.kaliteKontrol).toHaveBeenCalledTimes(2);
      expect(sonuclar).toEqual([{ sandikId: 2, onaylandi: false, kontrol: null }]);
    });
  });

  describe('Maddeleri düzenle', () => {
    it('yalnız sandik-kalite-maddeleri W ile görünür', () => {
      const { el } = render();
      expect(el.querySelector('.kk-duzenle')).toBeNull();
    });

    it('mod: seçenekler ve sayaç gizlenir, düzenleyici gelir; değişiklik yoksa çıkınca yenileme yok', async () => {
      maddeYonetebilir = true;
      sunucudaOlsun(2, [1, 2], [3]);
      const { fixture, el, sonuclar } = render();
      const dugme = () => el.querySelector<HTMLButtonElement>('.kk-duzenle')!;
      expect(metin(dugme())).toBe('Maddeleri düzenle');
      expect(dugme().getAttribute('aria-pressed')).toBe('false');

      dugme().click();
      fixture.detectChanges();
      expect(el.querySelector('app-kalite-madde-tanimlari')).not.toBeNull();
      expect(el.querySelector('.kk-sonuc')).toBeNull();
      expect(el.querySelector('.kk-maddeler__sayac')).toBeNull();
      expect(metin(dugme())).toBe('Düzenlemeyi bitir');
      expect(dugme().getAttribute('aria-pressed')).toBe('true');
      expect(sandikApi.kaliteMaddeTanimlari).toHaveBeenCalledTimes(1);

      dugme().click();
      await bekle();
      fixture.detectChanges();
      expect(el.querySelector('app-kalite-madde-tanimlari')).toBeNull();
      expect(secimler(el)).toEqual(['U', 'U', 'D', '-', '-']);
      expect(sandikApi.kaliteKontrol).toHaveBeenCalledTimes(1);
      expect(sonuclar).toEqual([]);
    });

    function maddeEkle(fixture: ReturnType<typeof render>['fixture'], el: HTMLElement) {
      el.querySelector<HTMLButtonElement>('.kmt-ekle')!.click();
      fixture.detectChanges();
      const baslik = el.querySelector<HTMLInputElement>('#kmt-baslik')!;
      baslik.value = 'Etiket kontrolü';
      baslik.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      el.querySelector<HTMLButtonElement>('.kmt-kaydet')!.click();
      fixture.detectChanges();
    }

    it('liste değiştiyse moddan çıkınca maddeler yeniden yüklenir ve kartlar yenilenir (toplam değişti)', async () => {
      maddeYonetebilir = true;
      const { fixture, el, sonuclar } = render();
      el.querySelector<HTMLButtonElement>('.kk-duzenle')!.click();
      fixture.detectChanges();
      maddeEkle(fixture, el);
      expect(sandikApi.kaliteMaddeTanimiEkle).toHaveBeenCalledOnceWith({ baslik: 'Etiket kontrolü', aciklama: null });

      el.querySelector<HTMLButtonElement>('.kk-duzenle')!.click();
      await bekle();
      fixture.detectChanges();
      expect(sandikApi.kaliteKontrol).toHaveBeenCalledTimes(2);
      expect(sonuclar).toEqual([{ sandikId: 2, onaylandi: false, kontrol: null }]);
    });

    it('modda pencere kapatılırsa değişiklik bildirilir, sonra kapanır', async () => {
      maddeYonetebilir = true;
      const { fixture, el, sonuclar, kapandi } = render();
      el.querySelector<HTMLButtonElement>('.kk-duzenle')!.click();
      fixture.detectChanges();
      maddeEkle(fixture, el);

      el.querySelector<HTMLButtonElement>('.kk-kapat')!.click();
      await bekle();
      expect(sonuclar).toEqual([{ sandikId: 2, onaylandi: false, kontrol: null }]);
      expect(kapandi()).toBe(1);
    });

    it('açık formda kaydedilmemiş değişiklik varken çıkış sorulur; vazgeçilirse mod sürer', async () => {
      maddeYonetebilir = true;
      const { fixture, el, kapandi } = render();
      el.querySelector<HTMLButtonElement>('.kk-duzenle')!.click();
      fixture.detectChanges();
      el.querySelector<HTMLButtonElement>('.kmt-ekle')!.click();
      fixture.detectChanges();
      const baslik = el.querySelector<HTMLInputElement>('#kmt-baslik')!;
      baslik.value = 'Yarım';
      baslik.dispatchEvent(new Event('input'));
      fixture.detectChanges();

      confirm.ask.and.resolveTo(false);
      el.querySelector<HTMLButtonElement>('.kk-duzenle')!.click();
      await bekle();
      fixture.detectChanges();
      expect(confirm.ask.calls.mostRecent().args[0].title).toBe('Kaydedilmemiş değişiklik');
      expect(el.querySelector('app-kalite-madde-tanimlari')).not.toBeNull();

      el.querySelector<HTMLButtonElement>('.kk-kapat')!.click();
      await bekle();
      expect(confirm.ask).toHaveBeenCalledTimes(2);
      expect(kapandi()).toBe(0);

      confirm.ask.and.resolveTo(true);
      el.querySelector<HTMLButtonElement>('.kk-kapat')!.click();
      await bekle();
      expect(kapandi()).toBe(1);
      expect(sandikApi.kaliteMaddeTanimiEkle).not.toHaveBeenCalled();
    });
  });
});

describe('sandikKaliteMaddeSatirlari', () => {
  const baglam = { sandikKapandi: true, yeniIsaretKapali: false, bekleyen: null };

  it('numara sırasıyla; işaretleyen bilgisi yalnız sonucu olan maddede, bilinmeyen parça yazılmaz', () => {
    const k = kontrol(1, [2]);
    k.maddeler = [...k.maddeler].reverse();
    k.maddeler[3] = { ...k.maddeler[3], isaretleyenAdi: '  ', isaretTarihi: '2026-12-05T08:00:00' };
    const satirlar = sandikKaliteMaddeSatirlari(k, baglam);
    expect(satirlar.map((s) => s.sira)).toEqual([1, 2, 3, 4, 5]);
    expect(satirlar[1].isaretBilgisi).toBe('05.12.2026 08:00');
    expect(satirlar[0].isaretBilgisi).toBeNull();
  });

  it('uygunsuzluk açıklaması yalnız Uygun değil sonucunda (kırpılmış)', () => {
    const k = kontrol(1, [1], [2]);
    k.maddeler[0] = { ...k.maddeler[0], uygunsuzlukAciklamasi: 'artık' };
    k.maddeler[1] = { ...k.maddeler[1], uygunsuzlukAciklamasi: '  Mühür eksik ' };
    const satirlar = sandikKaliteMaddeSatirlari(k, baglam);
    expect(satirlar.map((s) => s.uygunsuzlukAciklamasi)).toEqual([null, 'Mühür eksik', null, null, null]);
  });

  it('kilit: Uygun madde kilitlenmez; sevkli sandıkta bütün yeni sonuçlar; açık sandıkta 4/5 iken son Uygun', () => {
    const acik = { ...baglam, sandikKapandi: false };
    expect(sandikKaliteMaddeSatirlari(kontrol(1, [1, 2, 3, 4]), acik).map((s) => s.uygunKilidi))
      .toEqual([null, null, null, null, 'son-madde']);
    expect(sandikKaliteMaddeSatirlari(kontrol(1, [1, 2, 3, 4]), acik).map((s) => s.uygunDegilKilidi))
      .toEqual([null, null, null, null, null]);
    expect(sandikKaliteMaddeSatirlari(kontrol(1, [1, 2, 3]), acik).map((s) => s.uygunKilidi))
      .toEqual([null, null, null, null, null]);
    const sevkli = sandikKaliteMaddeSatirlari(kontrol(1, [1], [2]), { ...baglam, yeniIsaretKapali: true });
    expect(sevkli.map((s) => s.uygunKilidi)).toEqual(['sevkli', 'sevkli', 'sevkli', 'sevkli', 'sevkli']);
    expect(sevkli.map((s) => s.uygunDegilKilidi)).toEqual(['sevkli', 'sevkli', 'sevkli', 'sevkli', 'sevkli']);
  });

  it('son madde kilidi toplamMadde ile: 2 aktif maddede biri Uygun iken öbürü kilitli', () => {
    const k = { uygunSayisi: 1, toplamMadde: 2, maddeler: kontrol(1, [1]).maddeler.slice(0, 2) };
    expect(sandikKaliteMaddeSatirlari(k, { ...baglam, sandikKapandi: false }).map((s) => s.uygunKilidi))
      .toEqual([null, 'son-madde']);
  });

  it('sandikKaliteMaddeleriTamamMi: onaysız, bütün aktifler Uygun ve Uygun değil yok', () => {
    const k = { gecerliOnayVar: false, uygunSayisi: 4, uygunsuzSayisi: 0, toplamMadde: 4 };
    expect(sandikKaliteMaddeleriTamamMi(k)).toBeTrue();
    expect(sandikKaliteMaddeleriTamamMi({ ...k, gecerliOnayVar: true })).toBeFalse();
    expect(sandikKaliteMaddeleriTamamMi({ ...k, uygunSayisi: 3 })).toBeFalse();
    expect(sandikKaliteMaddeleriTamamMi({ ...k, uygunsuzSayisi: 1 })).toBeFalse();
    expect(sandikKaliteMaddeleriTamamMi({ ...k, uygunSayisi: 0, toplamMadde: 0 })).toBeFalse();
  });

  it('bekleyen madde hedef sonucu ve açıklamasını gösterir; işaretleyen yazılmaz', () => {
    const satirlar = sandikKaliteMaddeSatirlari(kontrol(1, [1]),
      { ...baglam, bekleyen: { maddeTanimId: 1, sonuc: UygunDegil, uygunsuzlukAciklamasi: 'Eksik' } });
    expect(satirlar[0]).toEqual(jasmine.objectContaining({
      sonuc: UygunDegil, uygunsuzlukAciklamasi: 'Eksik', bekliyor: true, isaretBilgisi: null,
    }));
    expect(satirlar[1].bekliyor).toBeFalse();

    const kaldirma = sandikKaliteMaddeSatirlari(kontrol(1, [1]),
      { ...baglam, bekleyen: { maddeTanimId: 1, sonuc: null } });
    expect(kaldirma[0]).toEqual(jasmine.objectContaining({ sonuc: null, bekliyor: true }));
  });
});

/** Kalite Kontrol penceresi ve üstünde açılan ortak gerekçe penceresi (gerçek ConfirmService). */
@Component({
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SandikKaliteKontrolPenceresiComponent, ConfirmModalComponent],
  template: `
    @if (acik()) {
      <app-sandik-kalite-kontrol-penceresi [sandik]="sandik" [gecmisGorunur]="false"
        (kapat)="kapatSayisi.set(kapatSayisi() + 1); acik.set(false)" />
    }
    <app-confirm-modal />
  `,
})
class GerekceHost {
  readonly acik = signal(true);
  readonly kapatSayisi = signal(0);
  readonly sandik: SandikDto = {
    id: 3, sandikNo: '3', durumId: SandikDurum.Hazir, durumMetni: 'Kapandı', depoLokasyonId: 1,
    depoLokasyonMetni: '3K', urunSayisi: 1, isManuelSandik: false, silinebilirMi: false, depodaSayilacakMi: true,
    kaliteOnayliMi: true, kaliteOnaylayanAdi: 'Deneme Onaycı', kaliteMaddeSayisi: 5,
  };
}

describe('Sandık kalite kontrol penceresi + gerekçe penceresi (klavye)', () => {
  let sandikApi: jasmine.SpyObj<SandikService>;

  beforeEach(() => {
    sandikApi = jasmine.createSpyObj<SandikService>('SandikService', ['kaliteKontrol', 'kaliteMaddesiIsaretle']);
    sandikApi.kaliteKontrol.and.returnValue(of({ isSuccess: true, value: kontrol(3, [1, 2, 3, 4, 5]) }));
    sandikApi.kaliteMaddesiIsaretle.and.returnValue(of({ isSuccess: true, value: kontrol(3, [1, 3, 4, 5]) }));
    TestBed.configureTestingModule({
      imports: [GerekceHost],
      providers: [
        { provide: SandikService, useValue: sandikApi },
        // 3K bağlamında Grid uçları çağrılmaz; bileşen GridService'i inject() ile alır.
        { provide: GridService, useValue: {} },
        { provide: ToastService, useValue: jasmine.createSpyObj('ToastService', ['success', 'error', 'info', 'warning']) },
        { provide: PermissionService, useValue: { loaded: () => true, hasAccess: () => true, canWrite: () => true } },
      ],
    });
    TestBed.inject(TranslationService).switchLanguage('tr');
  });

  afterEach(() => {
    const servis = TestBed.inject(ConfirmService);
    if (servis.visible()) servis.cancel();
  });

  const tus = (key: string) => (document.activeElement ?? document.body)
    .dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));

  it('gerekçe penceresi açıkken odak gerekçe alanında; Esc yalnız onu kapatır, Kalite Kontrol açık kalır', async () => {
    const fixture = TestBed.createComponent(GerekceHost);
    const el = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    await fixture.whenStable();

    const kaldir = el.querySelector<HTMLButtonElement>('#kk-madde-2-kaldir')!;
    kaldir.focus();
    kaldir.click();
    fixture.detectChanges();
    await fixture.whenStable();

    const gerekce = el.querySelector<HTMLTextAreaElement>('.confirm-reason textarea')!;
    expect(gerekce).not.toBeNull();
    expect(document.activeElement).toBe(gerekce);

    tus('Tab');
    tus('Escape');
    // Soru sonucu (vazgeç) pencereye mikro görevle ulaşır; uygulamadaki gibi değişiklik algılamadan önce işlensin.
    await new Promise<void>((r) => setTimeout(r));
    fixture.detectChanges();
    await fixture.whenStable();

    expect(el.querySelector('.confirm-modal')).toBeNull();
    expect(fixture.componentInstance.kapatSayisi()).withContext('kapat yayılmadı').toBe(0);
    expect(el.querySelector('app-sandik-kalite-kontrol-penceresi')).not.toBeNull();
    expect(sandikApi.kaliteMaddesiIsaretle).not.toHaveBeenCalled();
    expect(el.querySelector('#kk-madde-2-uygun')!.getAttribute('aria-pressed')).toBe('true');
    expect(document.activeElement).withContext('odak açan düğmeye döner').toBe(el.querySelector('#kk-madde-2-kaldir'));

    // Gerekçe pencere kapandıktan sonra Esc yine Kalite Kontrol penceresini kapatır.
    tus('Escape');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.componentInstance.kapatSayisi()).toBe(1);
  });

  it('gerekçe yazılıp onaylanınca istek gönderilir (pencere arada kapanmadı)', async () => {
    const fixture = TestBed.createComponent(GerekceHost);
    const el = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('#kk-madde-2-kaldir')!.click();
    fixture.detectChanges();
    await fixture.whenStable();

    const gerekce = el.querySelector<HTMLTextAreaElement>('.confirm-reason textarea')!;
    gerekce.value = 'Yanlış sandık';
    gerekce.dispatchEvent(new Event('input'));
    el.querySelector<HTMLButtonElement>('.btn-confirm')!.click();
    await new Promise<void>((r) => setTimeout(r));
    fixture.detectChanges();

    expect(sandikApi.kaliteMaddesiIsaretle).toHaveBeenCalledOnceWith({
      sandikId: 3, maddeTanimId: 2, sonuc: null, gerekce: 'Yanlış sandık',
    });
    expect(fixture.componentInstance.kapatSayisi()).toBe(0);
    expect(el.querySelector('app-kalite-rozeti')).toBeNull();
  });

  it('Uygun değil: açıklama penceresi onayın düşeceğini yazar; açıklama gövdeye gider, gerekçe gitmez', async () => {
    sandikApi.kaliteMaddesiIsaretle.and.returnValue(of({ isSuccess: true, value: kontrol(3, [1, 3, 4, 5], [2]) }));
    const fixture = TestBed.createComponent(GerekceHost);
    const el = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('#kk-madde-2-uygun-degil')!.click();
    fixture.detectChanges();
    await fixture.whenStable();

    expect((el.querySelector('.confirm-modal')?.textContent ?? '').replace(/\s+/g, ' '))
      .toContain('bu işaretle kalite onayı kaldırılır');
    const aciklama = el.querySelector<HTMLTextAreaElement>('.confirm-reason textarea')!;
    aciklama.value = '  Mühür eksik  ';
    aciklama.dispatchEvent(new Event('input'));
    el.querySelector<HTMLButtonElement>('.btn-confirm')!.click();
    await new Promise<void>((r) => setTimeout(r));
    fixture.detectChanges();

    expect(sandikApi.kaliteMaddesiIsaretle).toHaveBeenCalledOnceWith({
      sandikId: 3, maddeTanimId: 2, sonuc: SandikKaliteMaddeSonucu.UygunDegil, uygunsuzlukAciklamasi: 'Mühür eksik',
    });
    expect(el.querySelector('#kk-madde-2-uygun-degil')!.getAttribute('aria-pressed')).toBe('true');
  });
});

describe('Sandık kalite kontrol penceresi: Grid bağlamı (C-23)', () => {
  const GRID_MENU = 'grid-modulu';
  const BAGLAM: SandikKaliteBaglami = { tur: 'grid', projeId: 7, gridMenuKod: GRID_MENU };
  let sandikApi: jasmine.SpyObj<SandikService>;
  let gridApi: jasmine.SpyObj<GridService>;
  let toast: jasmine.SpyObj<ToastService>;
  /** Kullanıcının izinleri: okunan kodlar (R) ve yazılabilenler (W). */
  let okunan: Set<string>;
  let yazilan: Set<string>;

  const sandik = (ek: Partial<SandikDto> = {}): SandikDto => ({
    id: 2, sandikNo: '2', durumId: SandikDurum.Hazir, durumMetni: 'Kapandı', depoLokasyonId: 1,
    depoLokasyonMetni: '3K', urunSayisi: 5, isManuelSandik: false, silinebilirMi: false, depodaSayilacakMi: true,
    kaliteOnayliMi: false, kapanmaTarihi: '2026-11-19T17:05:00', gridKapattiMi: true, ...ek,
  });

  beforeEach(() => {
    okunan = new Set([GRID_MENU]);
    yazilan = new Set([YETKI.SANDIK.GRID_SANDIK_KALITE_ONAYI]);
    sandikApi = jasmine.createSpyObj<SandikService>('SandikService', [
      'kaliteKontrol', 'kaliteMaddesiIsaretle', 'kaliteOnayGecmisi', 'kaliteOnayla',
    ]);
    gridApi = jasmine.createSpyObj<GridService>('GridService', [
      'sandikKaliteKontrol', 'sandikKaliteMaddesiIsaretle', 'sandikKaliteOnayGecmisi', 'sandikKaliteOnayla',
    ]);
    gridApi.sandikKaliteKontrol.and.callFake((_p: number, id: number) =>
      of({ isSuccess: true, value: kontrol(id, [1, 2]) }));
    gridApi.sandikKaliteMaddesiIsaretle.and.callFake((_p: number, id: number, dto) =>
      of({ isSuccess: true, value: kontrol(id, dto.sonuc === Uygun ? [1, 2, dto.maddeTanimId] : [1, 2]) }));
    gridApi.sandikKaliteOnayGecmisi.and.callFake((_p: number, id: number) => of({
      isSuccess: true, value: { sandikId: id, sandikNo: String(id), gecerliOnayVar: false, kayitlar: [] },
    }));
    gridApi.sandikKaliteOnayla.and.returnValue(
      of({ isSuccess: true, value: { onaylananSayisi: 1, zatenOnayliSayisi: 0 } }));
    toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error', 'info', 'warning']);
    const confirm = jasmine.createSpyObj<ConfirmService>('ConfirmService', ['ask', 'askWithReason']);

    TestBed.configureTestingModule({
      imports: [SandikKaliteKontrolPenceresiComponent],
      providers: [
        { provide: SandikService, useValue: sandikApi },
        { provide: GridService, useValue: gridApi },
        { provide: ConfirmService, useValue: confirm },
        { provide: ToastService, useValue: toast },
        {
          provide: PermissionService,
          useValue: {
            loaded: () => true,
            hasAccess: (kod: string) => okunan.has(kod),
            canWrite: (kod: string) => yazilan.has(kod),
          },
        },
      ],
    });
    TestBed.inject(TranslationService).switchLanguage('tr');
  });

  function render(s: SandikDto = sandik(), baglam: SandikKaliteBaglami = BAGLAM) {
    const fixture = TestBed.createComponent(SandikKaliteKontrolPenceresiComponent);
    fixture.componentRef.setInput('sandik', s);
    fixture.componentRef.setInput('durumEtiketi', 'KAPANDI');
    fixture.componentRef.setInput('gecmisGorunur', true);
    fixture.componentRef.setInput('baglam', baglam);
    fixture.detectChanges();
    const sonuclar: KaliteKontrolSonucu[] = [];
    fixture.componentInstance.guncellendi.subscribe((x) => sonuclar.push(x));
    return { fixture, el: fixture.nativeElement as HTMLElement, c: fixture.componentInstance, sonuclar };
  }

  const metin = (e: Element | null) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const seceneklerKapali = (el: HTMLElement) =>
    Array.from(el.querySelectorAll<HTMLButtonElement>('.kk-madde .kk-sonuc__secenek')).every((d) => d.disabled);
  const GRID_KAPATMADI = 'Bu sandığı Grid kapatmadı; kalite onayı 3K sandık listesinden verilir.';

  it('Grid uçları: maddeler, sonuç, onay ve geçmiş proje + sandık rotasıyla; 3K uçları çağrılmaz', () => {
    const { fixture, el, sonuclar } = render();
    expect(gridApi.sandikKaliteKontrol).toHaveBeenCalledOnceWith(7, 2);

    el.querySelector<HTMLButtonElement>('#kk-madde-3-uygun')!.click();
    fixture.detectChanges();
    expect(gridApi.sandikKaliteMaddesiIsaretle).toHaveBeenCalledOnceWith(7, 2, { maddeTanimId: 3, sonuc: Uygun });
    expect(sonuclar.length).toBe(1);

    // Maddeler tamam ama onay yok: "Onayı tamamla" Grid ucuna gider.
    gridApi.sandikKaliteKontrol.and.returnValue(
      of({ isSuccess: true, value: kontrol(2, [1, 2, 3, 4, 5], [], { gecerliOnayVar: false }) }));
    fixture.componentInstance.maddeleriYukle();
    fixture.detectChanges();
    el.querySelector<HTMLButtonElement>('.kk-tamamla')!.click();
    fixture.detectChanges();
    expect(gridApi.sandikKaliteOnayla).toHaveBeenCalledOnceWith(7, 2);

    el.querySelector<HTMLButtonElement>('.kk-acilir')!.click();
    fixture.detectChanges();
    expect(gridApi.sandikKaliteOnayGecmisi).toHaveBeenCalledOnceWith(7, 2);

    expect(sandikApi.kaliteKontrol).not.toHaveBeenCalled();
    expect(sandikApi.kaliteMaddesiIsaretle).not.toHaveBeenCalled();
    expect(sandikApi.kaliteOnayla).not.toHaveBeenCalled();
    expect(sandikApi.kaliteOnayGecmisi).not.toHaveBeenCalled();
  });

  it('sandığı Grid kapatmadıysa salt okunur: seçenekler kapalı, neden yazılır, istek gitmez; geçmiş açık', () => {
    const { el, c } = render(sandik({ gridKapattiMi: false }));
    expect(seceneklerKapali(el)).toBeTrue();
    expect(metin(el.querySelector('.kk-neden'))).toBe(GRID_KAPATMADI);
    expect(el.querySelector('.kk-maddeler__not')).toBeNull();
    expect(el.querySelector('.kk-acilir')!.getAttribute('aria-expanded')).toBe('true');

    void c.sonucSec(c.maddeler()[2], Uygun);
    c.onayiTamamla();
    expect(gridApi.sandikKaliteMaddesiIsaretle).not.toHaveBeenCalled();
    expect(gridApi.sandikKaliteOnayla).not.toHaveBeenCalled();
  });

  it('Grid kapatmadığı onaylı sandıkta karar onayı gösterir, neden listenin üstünde yazar', () => {
    gridApi.sandikKaliteKontrol.and.returnValue(of({ isSuccess: true, value: kontrol(2, [1, 2, 3, 4, 5]) }));
    const { el } = render(sandik({ gridKapattiMi: false, kaliteOnayliMi: true, kaliteDurumu: SandikKaliteDurumu.Onaylandi }));
    expect(metin(el.querySelector('.kk-karar__baslik'))).toBe('Kalite onaylı');
    expect(metin(el.querySelector('.kk-maddeler__not'))).toBe(GRID_KAPATMADI);
    expect(el.querySelector<HTMLButtonElement>('#kk-madde-1-kaldir')!.disabled).toBeTrue();
  });

  for (const [ad, hazirla] of [
    ['grid-sandik-kalite-onayi W yok', () => yazilan.clear()],
    ['tipin Grid R\'si yok', () => okunan.clear()],
    ['yalnız 3K kalite onayı W var', () => (yazilan = new Set([YETKI.SANDIK.KALITE_ONAYI]))],
  ] as const) {
    it(`${ad}: Grid'in kapattığı sandıkta da salt okunur, yetki nedeni yazar`, () => {
      hazirla();
      const { el } = render();
      expect(seceneklerKapali(el)).toBeTrue();
      expect(metin(el.querySelector('.kk-neden'))).toBe('Kontrol maddelerine sonuç vermek için yetkiniz yok.');
    });
  }

  it('madde listesini düzenleme Grid bağlamında gösterilmez (3K sandık yönetiminin işi)', () => {
    yazilan.add(YETKI.SANDIK.KALITE_MADDELERI);
    const { el } = render();
    expect(el.querySelector('.kk-duzenle')).toBeNull();
  });

  it('409 reddi: sunucu mesajı (takip kodlu); maddeler Grid ucundan yenilenir, liste yenilenmek üzere bildirilir', () => {
    const mesaj = `${GRID_KAPATMADI} · Takip: abc-123`;
    gridApi.sandikKaliteMaddesiIsaretle.and.returnValue(of({ isSuccess: false, statusCode: 409, error: mesaj }));
    const { fixture, el, sonuclar } = render();
    el.querySelector<HTMLButtonElement>('#kk-madde-3-uygun')!.click();
    fixture.detectChanges();
    expect(toast.error).toHaveBeenCalledOnceWith(mesaj);
    expect(gridApi.sandikKaliteKontrol).toHaveBeenCalledTimes(2);
    expect(sonuclar).toEqual([{ sandikId: 2, onaylandi: false, kontrol: null }]);
  });

  it('3K bağlamı (varsayılan) 3K uçlarını okur; Grid izni orada yazma açmaz', () => {
    sandikApi.kaliteKontrol.and.returnValue(of({ isSuccess: true, value: kontrol(2, [1, 2]) }));
    sandikApi.kaliteOnayGecmisi.and.returnValue(of({
      isSuccess: true, value: { sandikId: 2, sandikNo: '2', gecerliOnayVar: false, kayitlar: [] },
    }));
    const { el } = render(sandik(), SANDIK_KALITE_3K_BAGLAMI);
    expect(sandikApi.kaliteKontrol).toHaveBeenCalledOnceWith(2);
    expect(sandikApi.kaliteOnayGecmisi).toHaveBeenCalledOnceWith(2);
    expect(gridApi.sandikKaliteKontrol).not.toHaveBeenCalled();
    expect(gridApi.sandikKaliteOnayGecmisi).not.toHaveBeenCalled();
    expect(seceneklerKapali(el)).toBeTrue();
  });
});
