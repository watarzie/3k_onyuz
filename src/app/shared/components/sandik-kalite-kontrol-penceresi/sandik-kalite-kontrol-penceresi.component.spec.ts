import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { SandikDurum } from '../../../core/constants/enums';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { ConfirmService } from '../../../core/services/confirm.service';
import { PermissionService } from '../../../core/services/permission.service';
import { SandikService } from '../../../core/services/sandik.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import {
  ApiResult, SANDIK_KALITE_GEREKCE_EN_FAZLA, SandikDto, SandikKaliteKontrolDto,
  sandikKaliteMaddeleriTamamMi, sandikKaliteMaddeSatirlari,
} from '../../models';
import { ConfirmModalComponent } from '../confirm-modal/confirm-modal.component';
import { KaliteKontrolSonucu, SandikKaliteKontrolPenceresiComponent } from './sandik-kalite-kontrol-penceresi.component';

const BASLIKLAR = [
  'Proje doğrulama ve ürün hazırlığı', 'Malzeme, ambalajlama ve sabitleme', 'Fotoğraf ve arşiv',
  'Sandık kapatma ve dış kontrol', 'Mühür ve ISPM 15 kontrolü',
];

/**
 * Sunucunun döndürdüğü kontrol hâli: verilen tanım kimlikleri (sıra = kimlik) işaretli; hepsi
 * işaretliyse onay geçerli.
 */
function kontrol(sandikId: number, isaretliler: number[], ek: Partial<SandikKaliteKontrolDto> = {}): SandikKaliteKontrolDto {
  return {
    sandikId, sandikNo: String(sandikId),
    gecerliOnayVar: isaretliler.length === BASLIKLAR.length,
    isaretliSayisi: isaretliler.length,
    toplamMadde: BASLIKLAR.length,
    maddeler: BASLIKLAR.map((baslik, i) => {
      const isaretli = isaretliler.includes(i + 1);
      return {
        tanimId: i + 1, sira: i + 1, baslik, aciklama: `${baslik} açıklaması.`, isaretli,
        isaretleyenAdi: isaretli ? 'Deneme Kontrolcü' : null,
        isaretTarihi: isaretli ? '2026-12-05T10:30:00' : null,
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

  const sandik = (ek: Partial<SandikDto> = {}): SandikDto => ({
    id: 2, sandikNo: '2', durumId: SandikDurum.Hazir, durumMetni: 'Kapandı', depoLokasyonId: 1,
    depoLokasyonMetni: '3K', urunSayisi: 5, isManuelSandik: false, silinebilirMi: false, depodaSayilacakMi: true,
    kaliteOnayliMi: false, kapanmaTarihi: '2026-11-19T17:05:00', ...ek,
  });
  const onayliSandik = (ek: Partial<SandikDto> = {}) => sandik({
    id: 3, sandikNo: '3', kaliteOnayliMi: true, kaliteOnaylayanAdi: 'Deneme Onaycı',
    kaliteOnayTarihi: '2026-11-20T09:15:00', kaliteMaddeSayisi: 5, ...ek,
  });

  beforeEach(() => {
    kaliteYazabilir = true;
    maddeYonetebilir = false;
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
    sandikApi.kaliteKontrol.and.callFake((id: number) =>
      of({ isSuccess: true, value: kontrol(id, id === 3 ? [1, 2, 3, 4, 5] : [1, 2]) }));
    sandikApi.kaliteMaddesiIsaretle.and.callFake((dto) => of({
      isSuccess: true, value: kontrol(dto.sandikId, dto.isaretli ? [1, 2, dto.maddeTanimId] : [1]),
    }));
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

  const metin = (e: Element | null) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const bekle = () => new Promise<void>((r) => setTimeout(r));
  const kutu = (el: HTMLElement, no: number) => el.querySelector<HTMLInputElement>(`#kk-madde-${no}`)!;
  const madde = (el: HTMLElement, no: number) => el.querySelector<HTMLElement>(`.kk-madde[data-madde="${no}"]`)!;
  const isaretliler = (el: HTMLElement) =>
    Array.from(el.querySelectorAll<HTMLInputElement>('.kk-madde input[type=checkbox]')).map((k) => k.checked);
  const kapalilar = (el: HTMLElement) =>
    Array.from(el.querySelectorAll<HTMLInputElement>('.kk-madde input[type=checkbox]')).map((k) => k.disabled);
  /** Görünen sayaç ("3/5"); ekran okuyucu metni ayrı. */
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

    it('onay bekleyen sandık: boş rozet, hazırlık göstergeleri (malzeme yok); onay/kaldır düğmesi ve malzeme bölümü yok',
      () => {
        const { el } = render(sandik({ eksikUrunSayisi: 1, eksikAdet: 2 }));
        expect(el.querySelector('.kk-bos-rozet')).not.toBeNull();
        expect(el.querySelector('app-kalite-rozeti')).toBeNull();
        expect(metin(el.querySelector('.kk-karar__baslik'))).toBe('Onay bekliyor');
        expect(metin(el.querySelector('.kk-bilgi')))
          .toBe('Bütün kontrol maddeleri işaretlenince sandık kalite onaylı olur. Onay bilgi amaçlıdır; sevki etkilemez.');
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

    it('onaylı sandık: büyük rozet (damgasız), onaylayan ve tarih; beş madde işaretli', () => {
      const { el } = render(onayliSandik());
      const rozet = el.querySelector<HTMLElement>('.kk-karar app-kalite-rozeti')!;
      expect(rozet.classList).toContain('kalite-rozeti--buyuk');
      expect(rozet.classList).not.toContain('kalite-rozeti--damga');
      expect(rozet.querySelector('svg')!.getAttribute('aria-label'))
        .toBe('Kalite onayı: Deneme Onaycı · 20.11.2026 09:15');
      expect(metin(el.querySelector('.kk-karar__baslik'))).toBe('Kalite onaylı');
      expect(metin(el.querySelector('.kk-onaylayan'))).toBe('Deneme Onaycı');
      expect(metin(el.querySelector('.kk-onay-tarihi'))).toBe('20.11.2026 09:15');
      expect(isaretliler(el)).toEqual([true, true, true, true, true]);
      expect(sayac(el)).toBe('5/5');
    });

    it('maddeler açılışta o sandık için yüklenir: gerçek onay kutusu + etiket, başlık, açıklama, işaretleyen · tarih',
      () => {
        const { el } = render();
        expect(sandikApi.kaliteKontrol).toHaveBeenCalledOnceWith(2);

        const liste = el.querySelector('ul.kk-maddeler')!;
        expect(liste.getAttribute('aria-labelledby')).toBe('kalite-kontrol-maddeler');
        expect(metin(el.querySelector('#kalite-kontrol-maddeler'))).toBe('Kontrol maddeleri');
        expect(sayac(el)).toBe('2/5');
        const sayacOgesi = el.querySelector('.kk-maddeler__sayac')!;
        expect(metin(sayacOgesi.querySelector('.visually-hidden'))).toBe('Kalite kontrol: 2/5 madde');
        expect(sayacOgesi.hasAttribute('aria-live')).toBeFalse();
        expect(canliSayac(el)).withContext('açılışta duyuru yok').toBe('');
        expect(liste.querySelectorAll('li.kk-madde').length).toBe(5);
        expect(isaretliler(el)).toEqual([true, true, false, false, false]);

        const ilk = kutu(el, 1);
        expect(ilk.type).toBe('checkbox');
        expect(el.querySelector(`label[for="${ilk.id}"]`)).not.toBeNull();
        expect(metin(el.querySelector(`#${ilk.getAttribute('aria-labelledby')}`)))
          .toBe('1. Proje doğrulama ve ürün hazırlığı');
        expect(ilk.getAttribute('aria-describedby')).toBe('kk-madde-1-aciklama kk-madde-1-bilgi');
        expect(metin(madde(el, 1).querySelector('.kk-madde__baslik'))).toBe('1. Proje doğrulama ve ürün hazırlığı');
        expect(metin(madde(el, 1).querySelector('.kk-madde__aciklama')))
          .toBe('Proje doğrulama ve ürün hazırlığı açıklaması.');
        expect(metin(madde(el, 1).querySelector('.kk-madde__isaret'))).toBe('Deneme Kontrolcü · 05.12.2026 10:30');
        expect(madde(el, 1).classList).toContain('is-isaretli');
        expect(madde(el, 3).querySelector('.kk-madde__isaret')).toBeNull();
        expect(kutu(el, 3).getAttribute('aria-describedby')).toBe('kk-madde-3-aciklama');
        expect(kapalilar(el)).toEqual([false, false, false, false, false]);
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
      expect(isaretliler(el)).toEqual([true, false, false, false, false]);
    });

    it('yüklenirken bekleme durumu gösterilir', () => {
      sandikApi.kaliteKontrol.and.returnValue(new Subject<ApiResult<SandikKaliteKontrolDto>>());
      const { el } = render();
      expect(metin(el.querySelector('.kk-maddeler__durum'))).toBe('Kontrol maddeleri yükleniyor…');
      expect(el.querySelector('.kk-madde')).toBeNull();
    });

    it('açık sandık: neden yazılır; maddeler işaretlenebilir', () => {
      const { el } = render(sandik({ durumId: SandikDurum.Hazirlaniyor, durumMetni: 'Hazırlanıyor' }),
        { durumEtiketi: 'HAZIRLANIYOR' });
      expect(metin(el.querySelector('.kk-karar__baslik'))).toBe('Onay verilemez');
      expect(metin(el.querySelector('.kk-neden'))).toContain('Kalite onayı yalnız kapalı sandığa verilir');
      expect(el.querySelector('[data-gosterge="kapali"]')!.getAttribute('data-ton')).toBe('eksik');
      expect(el.querySelector('.kk-cip--durum')!.getAttribute('data-ton')).toBe('uyari');
      expect(kapalilar(el)).toEqual([false, false, false, false, false]);
    });
  });

  describe('kilitli kutular', () => {
    it('sandık Kapandı değilken beşi tamamlayacak kutu kapalı ve ipucu yazar; işaretliler kaldırılabilir', () => {
      sandikApi.kaliteKontrol.and.returnValue(of({ isSuccess: true, value: kontrol(2, [1, 2, 3, 5]) }));
      const { el } = render(sandik({ durumId: SandikDurum.Hazirlaniyor, durumMetni: 'Hazırlanıyor' }));

      expect(kapalilar(el)).toEqual([false, false, false, true, false]);
      expect(madde(el, 4).classList).toContain('is-kilitli');
      expect(metin(madde(el, 4).querySelector('.kk-madde__ipucu')))
        .toBe('Son madde sandık kapandıktan sonra işaretlenir.');
      expect(kutu(el, 4).getAttribute('aria-describedby')).toBe('kk-madde-4-aciklama kk-madde-4-bilgi');

      kutu(el, 4).click();
      expect(sandikApi.kaliteMaddesiIsaretle).not.toHaveBeenCalled();
    });

    it('Kapandı sandıkta son kutu açıktır', () => {
      sandikApi.kaliteKontrol.and.returnValue(of({ isSuccess: true, value: kontrol(2, [1, 2, 3, 5]) }));
      const { el } = render();
      expect(kapalilar(el)).toEqual([false, false, false, false, false]);
      expect(el.querySelector('.kk-madde__ipucu')).toBeNull();
    });

    it('sevkli kilitli sandıkta işaretsiz kutular kapalı, işaretliler kaldırılabilir; neden bir kez yazılır', () => {
      const { el } = render(sandik({ durumId: SandikDurum.Sevkedildi, durumMetni: 'Sevkedildi' }),
        { kilitli: true, durumEtiketi: 'SEVK EDİLDİ' });
      expect(kapalilar(el)).toEqual([false, false, true, true, true]);
      // Karar alanı nedeni yazıyor: liste notu tekrarlanmaz, kapalı kutular nedene bağlanır.
      expect(el.querySelector('.kk-maddeler__not')).toBeNull();
      expect(metin(el.querySelector('#kalite-kontrol-neden'))).toContain('Sandık kilitli');
      expect(kutu(el, 3).getAttribute('aria-describedby')).toBe('kk-madde-3-aciklama kalite-kontrol-neden');
      expect(kutu(el, 1).getAttribute('aria-describedby')).toBe('kk-madde-1-aciklama kk-madde-1-bilgi');
      expect(metin(el.querySelector('[data-gosterge="kapali"]'))).toBe('Sandık sevk edildi');
      expect(el.querySelector('.kk-cip--durum')!.getAttribute('data-ton')).toBe('bilgi');
    });

    it('düzeltmeye açık sevkli sandık (kilitli değil) da yeni işaret almaz', () => {
      const { el } = render(sandik({ durumId: SandikDurum.Sevkedildi, durumMetni: 'Sevkedildi' }), { kilitli: false });
      expect(kapalilar(el)).toEqual([false, false, true, true, true]);
      // Karar alanı başka nedeni (kapalı değil) yazıyor: kilit notu listede kalır ve kutulara bağlanır.
      const not = el.querySelector('#kalite-kontrol-maddeler-not');
      expect(metin(not))
        .toBe('Sevk edilmiş ya da kilitli sandıkta yeni madde işaretlenemez; işaret kaldırılabilir.');
      expect(kutu(el, 4).getAttribute('aria-describedby')).toBe('kk-madde-4-aciklama kalite-kontrol-maddeler-not');
    });

    it('kilitli kapalı sandık (sahaya aktarılmış): neden yazılır, yeni işaret yok', () => {
      const { el } = render(sandik({ sahayaAktarildiMi: true }), { kilitli: true, durumEtiketi: 'SAHAYA AKTARILDI' });
      expect(metin(el.querySelector('.kk-neden'))).toContain('Sandık kilitli');
      expect(el.querySelector('.kk-maddeler__not')).toBeNull();
      expect(kapalilar(el)).toEqual([false, false, true, true, true]);
    });

    it('kalite W yoksa liste salt okunur: bütün kutular kapalı, neden bir kez yazar; geçmiş açık gelir', () => {
      kaliteYazabilir = false;
      const { el, c } = render();
      expect(kapalilar(el)).toEqual([true, true, true, true, true]);
      expect(el.querySelector('.kk-maddeler__not')).toBeNull();
      expect(metin(el.querySelector('.kk-neden'))).toBe('Kontrol maddelerini işaretlemek için yetkiniz yok.');
      expect(kutu(el, 3).getAttribute('aria-describedby')).toBe('kk-madde-3-aciklama kalite-kontrol-neden');
      expect(el.querySelector('.kk-acilir')!.getAttribute('aria-expanded')).toBe('true');

      // Şablon dışından gelse de istek atılmaz.
      const olay = { target: { checked: true } as HTMLInputElement } as unknown as Event;
      void c.maddeDegisti(c.maddeler()[2], olay);
      expect(sandikApi.kaliteMaddesiIsaretle).not.toHaveBeenCalled();
    });
  });

  describe('işaretleme', () => {
    it('işaretler: istek gövdesi, yanıttaki hâlle liste, liste yenilenir; onay değişmediyse mesaj yok', () => {
      const { fixture, el, sonuclar } = render();

      kutu(el, 3).click();
      fixture.detectChanges();

      expect(confirm.askWithReason).not.toHaveBeenCalled();
      expect(sandikApi.kaliteMaddesiIsaretle).toHaveBeenCalledOnceWith({ sandikId: 2, maddeTanimId: 3, isaretli: true });
      expect(isaretliler(el)).toEqual([true, true, true, false, false]);
      expect(sayac(el)).toBe('3/5');
      expect(canliSayac(el)).toBe('Kalite kontrol: 3/5 madde');
      expect(metin(madde(el, 3).querySelector('.kk-madde__isaret'))).toBe('Deneme Kontrolcü · 05.12.2026 10:30');
      expect(sonuclar).toEqual([
        { sandikId: 2, onaylandi: false, kontrol: { isaretliSayisi: 3, gecerliOnayVar: false, toplamMadde: 5 } },
      ]);
      expect(toast.success).not.toHaveBeenCalled();
      expect(el.querySelector('app-kalite-rozeti')).toBeNull();
    });

    it('beşinci madde onayı verir: mühürlü rozet, başarı mesajı, liste mühürle yenilenir, geçmiş yenilenir', () => {
      sandikApi.kaliteKontrol.and.returnValue(of({ isSuccess: true, value: kontrol(2, [1, 2, 3, 4]) }));
      sandikApi.kaliteMaddesiIsaretle.and.returnValue(of({ isSuccess: true, value: kontrol(2, [1, 2, 3, 4, 5]) }));
      const { fixture, el, sonuclar } = render(sandik(), { gecmisGorunur: true });
      el.querySelector<HTMLButtonElement>('.kk-acilir')!.click();
      fixture.detectChanges();
      sandikApi.kaliteOnayGecmisi.calls.reset();

      kutu(el, 5).click();
      fixture.detectChanges();

      expect(toast.success).toHaveBeenCalledOnceWith('Sandık "2" kalite onaylandı.');
      expect(sonuclar).toEqual([
        { sandikId: 2, onaylandi: true, kontrol: { isaretliSayisi: 5, gecerliOnayVar: true, toplamMadde: 5 } },
      ]);
      expect(canliSayac(el)).withContext('onay değişimini yalnız karar başlığı duyurur').toBe('');
      const rozet = el.querySelector<HTMLElement>('.kk-karar app-kalite-rozeti')!;
      expect(rozet.classList).toContain('kalite-rozeti--damga');
      expect(metin(el.querySelector('.kk-karar__baslik'))).toBe('Kalite onaylı');
      expect(metin(el.querySelector('.kk-onay-bilgisi'))).toBe('Az önce onaylandı');
      expect(el.querySelector('.kk-maddeler__sayac')!.classList).toContain('is-tamam');
      expect(sandikApi.kaliteOnayGecmisi).toHaveBeenCalledTimes(1);
    });

    it('liste yenilenince sandık girdisinden onaylayan ve tarih gelir; mühür sürer', () => {
      sandikApi.kaliteKontrol.and.returnValue(of({ isSuccess: true, value: kontrol(2, [1, 2, 3, 4]) }));
      sandikApi.kaliteMaddesiIsaretle.and.returnValue(of({ isSuccess: true, value: kontrol(2, [1, 2, 3, 4, 5]) }));
      const { fixture, el } = render();
      kutu(el, 5).click();
      fixture.componentRef.setInput('sandik', sandik({
        kaliteOnayliMi: true, kaliteOnaylayanAdi: 'Deneme Onaycı', kaliteOnayTarihi: '2026-12-05T10:00:00',
      }));
      fixture.detectChanges();
      expect(metin(el.querySelector('.kk-onaylayan'))).toBe('Deneme Onaycı');
      expect(el.querySelector('app-kalite-rozeti')!.classList).toContain('kalite-rozeti--damga');
      expect(sandikApi.kaliteKontrol).toHaveBeenCalledTimes(1);
    });

    it('onaysız sandıkta işaret kaldırma gerekçe sormaz', () => {
      const { fixture, el, sonuclar } = render();
      kutu(el, 2).click();
      fixture.detectChanges();

      expect(confirm.askWithReason).not.toHaveBeenCalled();
      expect(sandikApi.kaliteMaddesiIsaretle).toHaveBeenCalledOnceWith({ sandikId: 2, maddeTanimId: 2, isaretli: false });
      expect(isaretliler(el)).toEqual([true, false, false, false, false]);
      expect(sonuclar).toEqual([
        { sandikId: 2, onaylandi: false, kontrol: { isaretliSayisi: 1, gecerliOnayVar: false, toplamMadde: 5 } },
      ]);
    });

    it('istek sürerken kutular kilitli, hedef hâl ve bekleme gösterilir; çift istek yok, pencere kapanmaz', () => {
      const cevap = new Subject<ApiResult<SandikKaliteKontrolDto>>();
      sandikApi.kaliteMaddesiIsaretle.and.returnValue(cevap);
      const { fixture, el, c, kapandi } = render();

      kutu(el, 3).click();
      fixture.detectChanges();
      kutu(el, 4).click();
      fixture.detectChanges();

      expect(sandikApi.kaliteMaddesiIsaretle).toHaveBeenCalledTimes(1);
      expect(kapalilar(el)).toEqual([true, true, true, true, true]);
      expect(isaretliler(el)).toEqual([true, true, true, false, false]);
      expect(madde(el, 3).querySelector('.kk-madde__yukleniyor')).not.toBeNull();
      expect(el.querySelector('[role="dialog"]')!.getAttribute('aria-busy')).toBe('true');
      expect(el.querySelector<HTMLButtonElement>('.tz-modal__close')!.disabled).toBeTrue();
      expect(el.querySelector<HTMLButtonElement>('.kk-kapat')!.disabled).toBeTrue();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      el.querySelector<HTMLElement>('.tz-modal-backdrop')!.click();
      expect(kapandi()).toBe(0);

      cevap.next({ isSuccess: true, value: kontrol(2, [1, 2, 3]) });
      fixture.detectChanges();
      expect(c.islem()).toBeNull();
      expect(kapalilar(el)).toEqual([false, false, false, false, false]);
    });

    it('istekten sonra odak aynı kutuda kalır', async () => {
      const { fixture, el } = render();
      kutu(el, 3).focus();
      kutu(el, 3).click();
      fixture.detectChanges();
      await fixture.whenStable();
      expect(document.activeElement).toBe(kutu(el, 3));
    });

    it('202: yetkili onayına gönderildi bilgisi; kutu eski hâline döner, liste yenilenmez', async () => {
      sandikApi.kaliteMaddesiIsaretle.and.returnValue(of({ isSuccess: true, statusCode: 202, value: undefined }));
      const { fixture, el, sonuclar } = render();

      kutu(el, 3).click();
      fixture.detectChanges();
      await fixture.whenStable();

      expect(toast.info).toHaveBeenCalledOnceWith('Sandık "2" kontrol maddesi değişikliği yetkili onayına gönderildi.');
      expect(toast.success).not.toHaveBeenCalled();
      expect(sonuclar).toEqual([]);
      expect(isaretliler(el)).toEqual([true, true, false, false, false]);
      expect(kapalilar(el)).toEqual([false, false, false, false, false]);
      expect(sandikApi.kaliteKontrol).toHaveBeenCalledTimes(1);
    });

    for (const [durum, mesaj] of [
      [400, 'Son kontrol maddesi sandık kapandıktan sonra işaretlenebilir. · Takip: abc-123'],
      [409, 'Kayıt değişti.'], [404, 'Sandık bulunamadı.'],
    ] as const) {
      it(`${durum} reddi: sunucu mesajı; maddeler ve liste güncel durumla yenilenir`, () => {
        sandikApi.kaliteMaddesiIsaretle.and.returnValue(of({ isSuccess: false, statusCode: durum, error: mesaj }));
        const { fixture, el, sonuclar } = render();

        kutu(el, 3).click();
        fixture.detectChanges();

        expect(toast.error).toHaveBeenCalledOnceWith(mesaj);
        expect(toast.success).not.toHaveBeenCalled();
        expect(sonuclar).toEqual([{ sandikId: 2, onaylandi: false, kontrol: null }]);
        expect(sandikApi.kaliteKontrol).toHaveBeenCalledTimes(2);
        expect(isaretliler(el)).toEqual([true, true, false, false, false]);
      });
    }

    it('ağ hatası: hata mesajı; liste yenilenmez, kutular yeniden kullanılabilir', () => {
      sandikApi.kaliteMaddesiIsaretle.and.returnValue(throwError(() => new Error('ağ')));
      const { fixture, el, sonuclar } = render();

      kutu(el, 3).click();
      fixture.detectChanges();

      expect(toast.error).toHaveBeenCalledOnceWith('Kontrol maddesi kaydedilirken sunucu ile iletişim kurulamadı.');
      expect(sonuclar).toEqual([]);
      expect(isaretliler(el)).toEqual([true, true, false, false, false]);
      expect(kapalilar(el)).toEqual([false, false, false, false, false]);
    });
  });

  describe('onaylı sandıkta işaret kaldırma (onayı kaldırır)', () => {
    beforeEach(() => {
      sandikApi.kaliteMaddesiIsaretle.and.callFake((dto) =>
        of({ isSuccess: true, value: kontrol(dto.sandikId, [1, 2, 3, 4, 5].filter((n) => n !== dto.maddeTanimId)) }));
    });

    it('gerekçeyle kaldırır; mesajda kullanıcı metni kaçışlanır; rozet gider, liste yenilenir', async () => {
      const { fixture, el, sonuclar } = render(onayliSandik({ sandikNo: '<b>3</b>' }));

      kutu(el, 2).click();
      await bekle();
      fixture.detectChanges();

      const soru = confirm.askWithReason.calls.mostRecent().args[0];
      expect(soru.title).toBe('Kalite Onayını Kaldır');
      expect(soru.message).toContain('&lt;b&gt;3&lt;/b&gt;');
      expect(soru.message).toContain('2. Malzeme, ambalajlama ve sabitleme');
      expect(soru.reason!.label).toBe('Gerekçe');
      expect(sandikApi.kaliteMaddesiIsaretle).toHaveBeenCalledOnceWith({
        sandikId: 3, maddeTanimId: 2, isaretli: false, gerekce: 'Yanlış sandık onaylandı',
      });
      expect(toast.success).toHaveBeenCalledOnceWith('Sandık "<b>3</b>" kalite onayı kaldırıldı.');
      expect(sonuclar).toEqual([
        { sandikId: 3, onaylandi: false, kontrol: { isaretliSayisi: 4, gecerliOnayVar: false, toplamMadde: 5 } },
      ]);
      expect(canliSayac(el)).toBe('');
      expect(el.querySelector('app-kalite-rozeti')).toBeNull();
      expect(el.querySelector('.kk-bos-rozet')).not.toBeNull();
      expect(isaretliler(el)).toEqual([true, false, true, true, true]);
    });

    it('soru sürerken kutu işaretli kalır; pencere kapatılamaz ve kutular kilitli', async () => {
      let yanitla!: (gerekce: string | null) => void;
      confirm.askWithReason.and.returnValue(new Promise((r) => (yanitla = r)));
      const { fixture, el, c, kapandi } = render(onayliSandik());

      kutu(el, 2).click();
      fixture.detectChanges();
      expect(c.soruluyor()).toBeTrue();
      expect(kutu(el, 2).checked).toBeTrue();
      expect(kapalilar(el)).toEqual([true, true, true, true, true]);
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

    it('vazgeçilirse istek yok, kutu işaretli kalır; boş gerekçede uyarır', async () => {
      confirm.askWithReason.and.resolveTo(null);
      const { fixture, el } = render(onayliSandik());
      kutu(el, 2).click();
      await bekle();
      fixture.detectChanges();
      expect(toast.error).not.toHaveBeenCalled();
      expect(kutu(el, 2).checked).toBeTrue();

      confirm.askWithReason.and.resolveTo('');
      kutu(el, 2).click();
      await bekle();
      fixture.detectChanges();
      expect(toast.error).toHaveBeenCalledOnceWith('Kalite onayını kaldırmak için gerekçe girilmelidir.');
      expect(sandikApi.kaliteMaddesiIsaretle).not.toHaveBeenCalled();
      expect(kutu(el, 2).checked).toBeTrue();
    });

    it('gerekçe sunucu sınırını aşarsa istek yok', async () => {
      confirm.askWithReason.and.resolveTo('x'.repeat(SANDIK_KALITE_GEREKCE_EN_FAZLA + 1));
      const { el } = render(onayliSandik());
      kutu(el, 1).click();
      await bekle();
      expect(sandikApi.kaliteMaddesiIsaretle).not.toHaveBeenCalled();
      expect(toast.error)
        .toHaveBeenCalledOnceWith(`Gerekçe en fazla ${SANDIK_KALITE_GEREKCE_EN_FAZLA} karakter olabilir.`);
    });

    it('soru reddedilse (hata) de kilit kalkar', async () => {
      confirm.askWithReason.and.rejectWith(new Error('beklenmedik'));
      const { el, c } = render(onayliSandik());
      const olay = { target: kutu(el, 2) } as unknown as Event;
      kutu(el, 2).checked = false;
      await expectAsync(c.maddeDegisti(c.maddeler()[1], olay)).toBeRejected();
      expect(c.soruluyor()).toBeFalse();
      expect(sandikApi.kaliteMaddesiIsaretle).not.toHaveBeenCalled();
    });

    it('sevkli (kilitli) onaylı sandıkta da işaret kaldırılabilir', async () => {
      const { fixture, el } = render(onayliSandik({ durumId: SandikDurum.Sevkedildi, durumMetni: 'Sevkedildi' }),
        { kilitli: true, durumEtiketi: 'SEVK EDİLDİ' });
      expect(el.querySelector('.kk-karar app-kalite-rozeti')).not.toBeNull();
      expect(kapalilar(el)).toEqual([false, false, false, false, false]);

      kutu(el, 5).click();
      await bekle();
      fixture.detectChanges();
      expect(sandikApi.kaliteMaddesiIsaretle).toHaveBeenCalledOnceWith({
        sandikId: 3, maddeTanimId: 5, isaretli: false, gerekce: 'Yanlış sandık onaylandı',
      });
      expect(kapalilar(el)).withContext('sevkli: kaldırılan kutu yeniden işaretlenemez')
        .toEqual([false, false, false, false, true]);
    });

    it('202: bilgi verir, rozet ve işaret kalır, liste yenilenmez', async () => {
      sandikApi.kaliteMaddesiIsaretle.and.returnValue(of({ isSuccess: true, statusCode: 202, value: undefined }));
      const { fixture, el, sonuclar } = render(onayliSandik());
      kutu(el, 2).click();
      await bekle();
      fixture.detectChanges();
      expect(toast.info).toHaveBeenCalledOnceWith('Sandık "3" kontrol maddesi değişikliği yetkili onayına gönderildi.');
      expect(toast.success).not.toHaveBeenCalled();
      expect(sonuclar).toEqual([]);
      expect(el.querySelector('app-kalite-rozeti')).not.toBeNull();
      expect(kutu(el, 2).checked).toBeTrue();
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
    /** Altı aktif madde: ilk beşi BASLIKLAR, altıncı sonradan eklenen. */
    const altiMadde = (sandikId: number, isaretliler: number[], ek: Partial<SandikKaliteKontrolDto> = {}) => {
      const k = kontrol(sandikId, isaretliler.filter((n) => n <= 5));
      return {
        ...k,
        toplamMadde: 6,
        isaretliSayisi: isaretliler.length,
        gecerliOnayVar: isaretliler.length === 6,
        maddeler: [...k.maddeler, {
          tanimId: 6, sira: 6, baslik: 'Etiket kontrolü', aciklama: null, isaretli: isaretliler.includes(6),
          isaretleyenAdi: null, isaretTarihi: null,
        }],
        ...ek,
      };
    };

    it('sayaç ve ekran okuyucu metni N ile; açıklamasız madde açıklama bağı taşımaz', () => {
      sandikApi.kaliteKontrol.and.returnValue(of({ isSuccess: true, value: altiMadde(2, [1, 2, 3]) }));
      const { el } = render();
      expect(sayac(el)).toBe('3/6');
      expect(metin(el.querySelector('.kk-maddeler__sayac .visually-hidden'))).toBe('Kalite kontrol: 3/6 madde');
      expect(metin(madde(el, 6).querySelector('.kk-madde__baslik'))).toBe('6. Etiket kontrolü');
      expect(madde(el, 6).querySelector('.kk-madde__aciklama')).toBeNull();
      expect(kutu(el, 6).getAttribute('aria-describedby')).toBeNull();
    });

    it('açık sandıkta son madde kilidi N−1 ile: 5/6 iken işaretsiz kalan kilitli', () => {
      sandikApi.kaliteKontrol.and.returnValue(of({ isSuccess: true, value: altiMadde(2, [1, 2, 3, 4, 5]) }));
      const { el } = render(sandik({ durumId: SandikDurum.Hazirlaniyor, durumMetni: 'Hazırlanıyor' }));
      expect(kapalilar(el)).toEqual([false, false, false, false, false, true]);
      expect(metin(madde(el, 6).querySelector('.kk-madde__ipucu')))
        .toBe('Son madde sandık kapandıktan sonra işaretlenir.');
    });

    it('onaylı sandıkta sonradan eklenen madde işaretlenebilir; gerekçe sorulmaz, onay sürer', () => {
      sandikApi.kaliteKontrol.and.returnValue(of({
        isSuccess: true, value: altiMadde(3, [1, 2, 3, 4, 5], { gecerliOnayVar: true }),
      }));
      sandikApi.kaliteMaddesiIsaretle.and.returnValue(of({
        isSuccess: true, value: altiMadde(3, [1, 2, 3, 4, 5, 6], { gecerliOnayVar: true }),
      }));
      const { fixture, el, sonuclar } = render(onayliSandik());
      expect(sayac(el)).toBe('5/6');
      expect(metin(el.querySelector('.kk-karar__baslik'))).toBe('Kalite onaylı');
      expect(kutu(el, 6).disabled).toBeFalse();

      kutu(el, 6).click();
      fixture.detectChanges();

      expect(confirm.askWithReason).not.toHaveBeenCalled();
      expect(sandikApi.kaliteMaddesiIsaretle).toHaveBeenCalledOnceWith({ sandikId: 3, maddeTanimId: 6, isaretli: true });
      expect(toast.success).not.toHaveBeenCalled();
      expect(sonuclar).toEqual([
        { sandikId: 3, onaylandi: false, kontrol: { isaretliSayisi: 6, gecerliOnayVar: true, toplamMadde: 6 } },
      ]);
    });
  });

  describe('Onayı tamamla', () => {
    /** Madde kaldırıldıktan sonraki hâl: kalan bütün aktif maddeler işaretli, onay yok. */
    const tamamOnaysiz = (sandikId: number) =>
      kontrol(sandikId, [1, 2, 3, 4, 5], { gecerliOnayVar: false });

    it('kapalı onaysız sandıkta bütün maddeler işaretliyse görünür; onaylar, maddeleri ve listeyi yeniler', () => {
      sandikApi.kaliteKontrol.and.returnValue(of({ isSuccess: true, value: tamamOnaysiz(2) }));
      const { fixture, el, sonuclar } = render();
      const dugme = el.querySelector<HTMLButtonElement>('.kk-tamamla')!;
      expect(metin(dugme)).toBe('Onayı tamamla');
      expect(metin(el.querySelector('#kalite-kontrol-tamamla-bilgi'))).toContain('madde listesi değişti');

      sandikApi.kaliteKontrol.and.returnValue(of({
        isSuccess: true, value: kontrol(2, [1, 2, 3, 4, 5]),
      }));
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

    it('mod: kutular ve sayaç gizlenir, düzenleyici gelir; değişiklik yoksa çıkınca yenileme yok', async () => {
      maddeYonetebilir = true;
      const { fixture, el, sonuclar } = render();
      const dugme = () => el.querySelector<HTMLButtonElement>('.kk-duzenle')!;
      expect(metin(dugme())).toBe('Maddeleri düzenle');
      expect(dugme().getAttribute('aria-pressed')).toBe('false');

      dugme().click();
      fixture.detectChanges();
      expect(el.querySelector('app-kalite-madde-tanimlari')).not.toBeNull();
      expect(el.querySelector('.kk-madde input[type=checkbox]')).toBeNull();
      expect(el.querySelector('.kk-maddeler__sayac')).toBeNull();
      expect(metin(dugme())).toBe('Düzenlemeyi bitir');
      expect(dugme().getAttribute('aria-pressed')).toBe('true');
      expect(sandikApi.kaliteMaddeTanimlari).toHaveBeenCalledTimes(1);

      dugme().click();
      await bekle();
      fixture.detectChanges();
      expect(el.querySelector('app-kalite-madde-tanimlari')).toBeNull();
      expect(isaretliler(el)).toEqual([true, true, false, false, false]);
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

  it('numara sırasıyla; işaretleyen bilgisi yalnız işaretli maddede, bilinmeyen parça yazılmaz', () => {
    const k = kontrol(1, [2]);
    k.maddeler = [...k.maddeler].reverse();
    k.maddeler[3] = { ...k.maddeler[3], isaretleyenAdi: '  ', isaretTarihi: '2026-12-05T08:00:00' };
    const satirlar = sandikKaliteMaddeSatirlari(k, baglam);
    expect(satirlar.map((s) => s.sira)).toEqual([1, 2, 3, 4, 5]);
    expect(satirlar[1].isaretBilgisi).toBe('05.12.2026 08:00');
    expect(satirlar[0].isaretBilgisi).toBeNull();
  });

  it('kilit: işaretli madde hiç kilitlenmez; sevkli işaretsizler; açık sandıkta 4/5 iken son madde', () => {
    const acik = { ...baglam, sandikKapandi: false };
    expect(sandikKaliteMaddeSatirlari(kontrol(1, [1, 2, 3, 4]), acik).map((s) => s.kilit))
      .toEqual([null, null, null, null, 'son-madde']);
    expect(sandikKaliteMaddeSatirlari(kontrol(1, [1, 2, 3]), acik).map((s) => s.kilit))
      .toEqual([null, null, null, null, null]);
    expect(sandikKaliteMaddeSatirlari(kontrol(1, [1]), { ...baglam, yeniIsaretKapali: true }).map((s) => s.kilit))
      .toEqual([null, 'sevkli', 'sevkli', 'sevkli', 'sevkli']);
  });

  it('son madde kilidi toplamMadde ile: 2 aktif maddede biri işaretliyken öbürü kilitli', () => {
    const k = { isaretliSayisi: 1, toplamMadde: 2, maddeler: kontrol(1, [1]).maddeler.slice(0, 2) };
    expect(sandikKaliteMaddeSatirlari(k, { ...baglam, sandikKapandi: false }).map((s) => s.kilit))
      .toEqual([null, 'son-madde']);
  });

  it('sandikKaliteMaddeleriTamamMi: onaysız ve bütün aktifler işaretli', () => {
    expect(sandikKaliteMaddeleriTamamMi({ gecerliOnayVar: false, isaretliSayisi: 4, toplamMadde: 4 })).toBeTrue();
    expect(sandikKaliteMaddeleriTamamMi({ gecerliOnayVar: true, isaretliSayisi: 4, toplamMadde: 4 })).toBeFalse();
    expect(sandikKaliteMaddeleriTamamMi({ gecerliOnayVar: false, isaretliSayisi: 3, toplamMadde: 4 })).toBeFalse();
    expect(sandikKaliteMaddeleriTamamMi({ gecerliOnayVar: false, isaretliSayisi: 0, toplamMadde: 0 })).toBeFalse();
  });

  it('bekleyen madde hedef hâli gösterir', () => {
    const satirlar = sandikKaliteMaddeSatirlari(kontrol(1, [1]),
      { ...baglam, bekleyen: { maddeTanimId: 1, isaretli: false } });
    expect(satirlar[0]).toEqual(jasmine.objectContaining({ isaretli: false, bekliyor: true }));
    expect(satirlar[1].bekliyor).toBeFalse();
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

    const kutu = el.querySelector<HTMLInputElement>('#kk-madde-2')!;
    kutu.focus();
    kutu.click();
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
    expect(el.querySelector<HTMLInputElement>('#kk-madde-2')!.checked).toBeTrue();
    expect(document.activeElement).withContext('odak açan kutuya döner').toBe(el.querySelector('#kk-madde-2'));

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

    el.querySelector<HTMLInputElement>('#kk-madde-2')!.click();
    fixture.detectChanges();
    await fixture.whenStable();

    const gerekce = el.querySelector<HTMLTextAreaElement>('.confirm-reason textarea')!;
    gerekce.value = 'Yanlış sandık';
    gerekce.dispatchEvent(new Event('input'));
    el.querySelector<HTMLButtonElement>('.btn-confirm')!.click();
    await new Promise<void>((r) => setTimeout(r));
    fixture.detectChanges();

    expect(sandikApi.kaliteMaddesiIsaretle).toHaveBeenCalledOnceWith({
      sandikId: 3, maddeTanimId: 2, isaretli: false, gerekce: 'Yanlış sandık',
    });
    expect(fixture.componentInstance.kapatSayisi()).toBe(0);
    expect(el.querySelector('app-kalite-rozeti')).toBeNull();
  });
});
