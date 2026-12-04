import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Subject, of, throwError } from 'rxjs';
import { SandikDurum } from '../../../core/constants/enums';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { ConfirmService } from '../../../core/services/confirm.service';
import { PermissionService } from '../../../core/services/permission.service';
import { SandikService } from '../../../core/services/sandik.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { ApiResult, SANDIK_KALITE_GEREKCE_EN_FAZLA, SandikDto, SandikKaliteOnaySonucDto } from '../../models';
import { ConfirmModalComponent } from '../confirm-modal/confirm-modal.component';
import { SandikMalzemeleriComponent } from '../sandik-malzemeleri/sandik-malzemeleri.component';
import { KaliteKontrolSonucu, SandikKaliteKontrolPenceresiComponent } from './sandik-kalite-kontrol-penceresi.component';

describe('Sandık kalite kontrol penceresi', () => {
  let sandikApi: jasmine.SpyObj<SandikService>;
  let confirm: jasmine.SpyObj<ConfirmService>;
  let toast: jasmine.SpyObj<ToastService>;
  let kaliteYazabilir: boolean;
  let malzemeYazabilir: boolean;
  let malzemeDuzenlenebilir: boolean;

  const sandik = (ek: Partial<SandikDto> = {}): SandikDto => ({
    id: 2, sandikNo: '2', durumId: SandikDurum.Hazir, durumMetni: 'Kapandı', depoLokasyonId: 1,
    depoLokasyonMetni: '3K', urunSayisi: 5, isManuelSandik: false, silinebilirMi: false, depodaSayilacakMi: true,
    kaliteOnayliMi: false, kapanmaTarihi: '2026-11-19T17:05:00', ...ek,
  });
  const onayliSandik = (ek: Partial<SandikDto> = {}) => sandik({
    id: 3, sandikNo: '3', kaliteOnayliMi: true, kaliteOnaylayanAdi: 'Deneme Onaycı',
    kaliteOnayTarihi: '2026-11-20T09:15:00', ...ek,
  });

  beforeEach(() => {
    kaliteYazabilir = true;
    malzemeYazabilir = false;
    malzemeDuzenlenebilir = false;
    sandikApi = jasmine.createSpyObj<SandikService>('SandikService', [
      'kaliteOnayla', 'kaliteOnayiKaldir', 'kaliteOnayGecmisi', 'getMalzemeler', 'malzemeAdlari',
    ]);
    sandikApi.kaliteOnayla.and.returnValue(of({ isSuccess: true, value: { onaylananSayisi: 1, zatenOnayliSayisi: 0 } }));
    sandikApi.kaliteOnayiKaldir.and.returnValue(of({ isSuccess: true, value: null }));
    sandikApi.kaliteOnayGecmisi.and.callFake((id: number) => of({
      isSuccess: true, value: { sandikId: id, sandikNo: String(id), gecerliOnayVar: false, kayitlar: [] },
    }));
    sandikApi.getMalzemeler.and.callFake((id: number) => of({
      isSuccess: true,
      value: {
        sandikId: id, projeId: 10, sandikNo: String(id), duzenlenebilir: malzemeDuzenlenebilir,
        duzenlenemezNedeni: null, kaliteOnayli: false, surum: 'S1', satirlar: [],
      },
    }));
    sandikApi.malzemeAdlari.and.returnValue(of({ isSuccess: true, value: [] }));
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
            canWrite: (kod: string) =>
              (kod === YETKI.SANDIK.KALITE_ONAYI && kaliteYazabilir) ||
              (kod === YETKI.SANDIK.MALZEME_KULLANIMI && malzemeYazabilir),
          },
        },
      ],
    });
    TestBed.inject(TranslationService).switchLanguage('tr');
  });

  interface Girdiler {
    kilitli?: boolean;
    durumEtiketi?: string;
    malzemeGorunur?: boolean;
    gecmisGorunur?: boolean;
  }

  function render(s: SandikDto = sandik(), g: Girdiler = {}) {
    const fixture = TestBed.createComponent(SandikKaliteKontrolPenceresiComponent);
    fixture.componentRef.setInput('sandik', s);
    fixture.componentRef.setInput('kilitli', g.kilitli ?? false);
    fixture.componentRef.setInput('durumEtiketi', g.durumEtiketi ?? 'KAPANDI');
    fixture.componentRef.setInput('malzemeGorunur', g.malzemeGorunur ?? true);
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
  const dugme = (el: HTMLElement, sinif: string) => el.querySelector<HTMLButtonElement>(`.tz-modal__footer .${sinif}`);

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

    it('onay bekleyen sandık: boş rozet yeri, hazırlık göstergeleri (uydurma onay kutusu yok), birincil düğme', () => {
      const { el } = render(sandik({ eksikUrunSayisi: 1, eksikAdet: 2 }));
      expect(el.querySelector('.kk-bos-rozet')).not.toBeNull();
      expect(el.querySelector('app-kalite-rozeti')).toBeNull();
      expect(metin(el.querySelector('.kk-karar__baslik'))).toBe('Onay bekliyor');
      expect(metin(el.querySelector('.kk-bilgi'))).toBe('Onay bilgi amaçlıdır; sevki etkilemez.');
      const satirlar = Array.from(el.querySelectorAll('.kk-hazirlik__satir'))
        .map((s) => [s.getAttribute('data-gosterge'), s.getAttribute('data-ton'), metin(s)]);
      expect(satirlar).toEqual([
        ['kapali', 'tamam', 'Sandık kapalı'],
        ['eksik', 'uyari', 'Eksik: 1 ürün / 2 adet'],
        ['malzeme', 'bilgi', 'Kullanılan malzeme girilmemiş (onay için zorunlu değil)'],
      ]);
      expect(el.querySelector('.kk-karar input[type=checkbox]')).toBeNull();
      expect(metin(dugme(el, 'kk-onayla'))).toBe('Kaliteyi Onayla');
      expect(dugme(el, 'kk-kaldir')).toBeNull();
    });

    it('onaylı sandık: büyük rozet (damgasız), onaylayan ve tarih; kaldırma düğmesi, onay düğmesi yok', () => {
      const { el } = render(onayliSandik());
      const rozet = el.querySelector<HTMLElement>('.kk-karar app-kalite-rozeti')!;
      expect(rozet.classList).toContain('kalite-rozeti--buyuk');
      expect(rozet.classList).not.toContain('kalite-rozeti--damga');
      expect(rozet.querySelector('svg')!.getAttribute('aria-label'))
        .toBe('Kalite onayı: Deneme Onaycı · 20.11.2026 09:15');
      expect(metin(el.querySelector('.kk-karar__baslik'))).toBe('Kalite onaylı');
      expect(metin(el.querySelector('.kk-onaylayan'))).toBe('Deneme Onaycı');
      expect(metin(el.querySelector('.kk-onay-tarihi'))).toBe('20.11.2026 09:15');
      expect(dugme(el, 'kk-onayla')).toBeNull();
      expect(metin(dugme(el, 'kk-kaldir'))).toBe('Onayı kaldır');
    });

    it('malzeme sayısı gömülü listeden gelir', () => {
      sandikApi.getMalzemeler.and.returnValue(of({
        isSuccess: true,
        value: {
          sandikId: 2, projeId: 10, sandikNo: '2', duzenlenebilir: false, duzenlenemezNedeni: null,
          kaliteOnayli: false, surum: 'S1',
          satirlar: [
            { id: 1, sira: 1, malzemeAdi: 'Kontrplak', birimId: 1, birimAdi: 'Adet', miktar: 4, aciklama: null },
            { id: 2, sira: 2, malzemeAdi: 'Çivi', birimId: 2, birimAdi: 'Kg', miktar: 1.5, aciklama: null },
          ],
        },
      }));
      const { el } = render();
      expect(metin(el.querySelector('[data-gosterge="malzeme"]'))).toBe('Kullanılan malzeme: 2 kalem');
      expect(el.querySelector('[data-gosterge="malzeme"]')!.getAttribute('data-ton')).toBe('tamam');
    });

    it('açık sandık onaylanamaz: neden yazılır, onay düğmesi yok', () => {
      const { el } = render(sandik({ durumId: SandikDurum.Hazirlaniyor, durumMetni: 'Hazırlanıyor' }),
        { durumEtiketi: 'HAZIRLANIYOR' });
      expect(metin(el.querySelector('.kk-karar__baslik'))).toBe('Onay verilemez');
      expect(metin(el.querySelector('.kk-neden'))).toBe('Kalite onayı yalnız kapalı sandığa verilir.');
      expect(el.querySelector('[data-gosterge="kapali"]')!.getAttribute('data-ton')).toBe('eksik');
      expect(el.querySelector('.kk-cip--durum')!.getAttribute('data-ton')).toBe('uyari');
      expect(dugme(el, 'kk-onayla')).toBeNull();
    });

    it('kilitli kapalı onaysız sandık (sahaya aktarılmış) bu ekrandan onaylanamaz', () => {
      const { el } = render(sandik({ sahayaAktarildiMi: true }), { kilitli: true, durumEtiketi: 'SAHAYA AKTARILDI' });
      expect(dugme(el, 'kk-onayla')).toBeNull();
      expect(metin(el.querySelector('.kk-neden'))).toContain('Sandık kilitli');
    });

    it('kilitli/sevkli onaylı sandıkta rozet görünür ve onay kaldırılabilir', () => {
      const { el } = render(onayliSandik({ durumId: SandikDurum.Sevkedildi, durumMetni: 'Sevkedildi' }),
        { kilitli: true, durumEtiketi: 'SEVK EDİLDİ' });
      expect(el.querySelector('.kk-karar app-kalite-rozeti')).not.toBeNull();
      expect(dugme(el, 'kk-kaldir')).not.toBeNull();
      expect(metin(el.querySelector('[data-gosterge="kapali"]'))).toBe('Sandık sevk edildi');
      expect(el.querySelector('.kk-cip--durum')!.getAttribute('data-ton')).toBe('bilgi');
    });
  });

  describe('izinler ve bölümler', () => {
    it('kalite W yoksa onay ve kaldırma düğmesi yok; neden yetki; geçmiş açık gelir', () => {
      kaliteYazabilir = false;
      let { el } = render();
      expect(dugme(el, 'kk-onayla')).toBeNull();
      expect(metin(el.querySelector('.kk-neden'))).toBe('Kalite onayı vermek için yetkiniz yok.');
      expect(el.querySelector('.kk-acilir')!.getAttribute('aria-expanded')).toBe('true');
      expect(el.querySelector('app-sandik-kalite-gecmisi')).not.toBeNull();

      ({ el } = render(onayliSandik()));
      expect(dugme(el, 'kk-kaldir')).toBeNull();
      expect(dugme(el, 'kk-kapat')).not.toBeNull();
    });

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

    it('malzeme ve geçmiş bölümleri girdilere bağlı (ekranın rota izni)', () => {
      const { el } = render(sandik(), { malzemeGorunur: false, gecmisGorunur: false });
      expect(el.querySelector('app-sandik-malzemeleri')).toBeNull();
      expect(el.querySelector('[data-gosterge="malzeme"]')).toBeNull();
      expect(el.querySelector('.kk-bolum--gecmis')).toBeNull();
      expect(sandikApi.getMalzemeler).not.toHaveBeenCalled();
    });

    it('malzeme bölümü gömülü bileşenle o sandığı yükler', () => {
      const { el } = render();
      expect(el.querySelector('.kk-bolum--malzeme app-sandik-malzemeleri')).not.toBeNull();
      expect(sandikApi.getMalzemeler).toHaveBeenCalledOnceWith(2);
    });

    it('düzenlenebilir malzemede tek birincil düğme onaydır; onay sürerken malzeme Kaydet kilitli', () => {
      malzemeYazabilir = true;
      malzemeDuzenlenebilir = true;
      const cevap = new Subject<ApiResult<SandikKaliteOnaySonucDto>>();
      sandikApi.kaliteOnayla.and.returnValue(cevap);
      const { fixture, el } = render();
      const malzeme = fixture.debugElement.query(By.directive(SandikMalzemeleriComponent))
        .componentInstance as SandikMalzemeleriComponent;

      expect(el.querySelectorAll('.tz-btn--primary').length).toBe(1);
      expect(el.querySelector('.tz-btn--primary')!.classList).toContain('kk-onayla');
      expect(el.querySelector('.smz-kaydet')!.classList).not.toContain('tz-btn--primary');
      expect(malzeme.kilitli()).toBeFalse();

      dugme(el, 'kk-onayla')!.click();
      fixture.detectChanges();
      expect(malzeme.kilit()).toBeTrue();
      expect(el.querySelector<HTMLButtonElement>('.smz-kaydet')!.disabled).toBeTrue();
      expect(el.querySelector<HTMLFieldSetElement>('.smz-fieldset')!.disabled).toBeTrue();

      cevap.next({ isSuccess: false, statusCode: 409, error: 'Kayıt değişti.' });
      fixture.detectChanges();
      expect(malzeme.kilit()).toBeFalse();
    });
  });

  describe('onay', () => {
    it('ikinci soru sormadan onaylar; mühürlü rozet, başarı mesajı, liste ve gömülü bölümler yenilenir', () => {
      const { fixture, el, sonuclar } = render();
      sandikApi.getMalzemeler.calls.reset();

      dugme(el, 'kk-onayla')!.click();
      fixture.detectChanges();

      expect(confirm.ask).not.toHaveBeenCalled();
      expect(sandikApi.kaliteOnayla).toHaveBeenCalledOnceWith(2);
      expect(toast.success).toHaveBeenCalledOnceWith('Sandık "2" kalite onaylandı.');
      expect(sonuclar).toEqual([{ sandikId: 2, onaylandi: true }]);
      const rozet = el.querySelector<HTMLElement>('.kk-karar app-kalite-rozeti')!;
      expect(rozet.classList).toContain('kalite-rozeti--damga');
      expect(metin(el.querySelector('.kk-karar__baslik'))).toBe('Kalite onaylı');
      expect(metin(el.querySelector('.kk-onay-bilgisi'))).toBe('Az önce onaylandı');
      expect(sandikApi.getMalzemeler).toHaveBeenCalledTimes(1);
      expect(dugme(el, 'kk-onayla')).toBeNull();
      expect(dugme(el, 'kk-kaldir')).not.toBeNull();
    });

    it('liste yenilenince sandık girdisinden onaylayan ve tarih gelir; mühür sürer', () => {
      const { fixture, el } = render();
      dugme(el, 'kk-onayla')!.click();
      fixture.componentRef.setInput('sandik', sandik({
        kaliteOnayliMi: true, kaliteOnaylayanAdi: 'Deneme Onaycı', kaliteOnayTarihi: '2026-12-05T10:00:00',
      }));
      fixture.detectChanges();
      expect(metin(el.querySelector('.kk-onaylayan'))).toBe('Deneme Onaycı');
      expect(el.querySelector('app-kalite-rozeti')!.classList).toContain('kalite-rozeti--damga');
    });

    it('istek sürerken yükleniyor görünür, çift tıklama ikinci istek atmaz, kapatılamaz', () => {
      const cevap = new Subject<ApiResult<SandikKaliteOnaySonucDto>>();
      sandikApi.kaliteOnayla.and.returnValue(cevap);
      const { fixture, el, kapandi } = render();
      const onayla = dugme(el, 'kk-onayla')!;

      onayla.click();
      fixture.detectChanges();
      onayla.click();
      fixture.componentInstance.onayla();
      fixture.detectChanges();

      expect(sandikApi.kaliteOnayla).toHaveBeenCalledTimes(1);
      expect(onayla.disabled).toBeTrue();
      expect(onayla.querySelector('.spinner-border')).not.toBeNull();
      expect(metin(onayla)).toBe('Onaylanıyor…');
      expect(el.querySelector<HTMLButtonElement>('.tz-modal__close')!.disabled).toBeTrue();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      expect(kapandi()).toBe(0);

      cevap.next({ isSuccess: true, value: { onaylananSayisi: 1, zatenOnayliSayisi: 0 } });
      fixture.detectChanges();
      expect(fixture.componentInstance.islem()).toBeNull();
    });

    it('202: yetkili onayına gönderildi bilgisi; rozet yok, başarı yok, liste yenilenmez; düğme "Onaya gönderildi"',
      async () => {
        sandikApi.kaliteOnayla.and.returnValue(of({ isSuccess: true, statusCode: 202, value: undefined }));
        const { fixture, el, c, sonuclar } = render();
        const onayla = dugme(el, 'kk-onayla')!;

        onayla.focus();
        onayla.click();
        fixture.detectChanges();
        await fixture.whenStable();

        expect(toast.info).toHaveBeenCalledOnceWith('Sandık "2" kalite onayı talebi yetkili onayına gönderildi.');
        expect(toast.success).not.toHaveBeenCalled();
        expect(sonuclar).toEqual([]);
        expect(el.querySelector('app-kalite-rozeti')).toBeNull();
        expect(el.querySelector('.kk-bos-rozet')).not.toBeNull();
        expect(dugme(el, 'kk-onayla')!.disabled).toBeTrue();
        expect(metin(dugme(el, 'kk-onayla'))).toBe('Onaya gönderildi');
        expect(document.activeElement).withContext('kapanan düğmeden karar başlığına')
          .toBe(el.querySelector('.kk-karar__baslik'));

        c.onayla();
        expect(sandikApi.kaliteOnayla).toHaveBeenCalledTimes(1);
      });

    it('onaydan sonra odak gövdeye düşmez: kalkan onay düğmesinden karar başlığına taşınır', async () => {
      const { fixture, el } = render();
      const onayla = dugme(el, 'kk-onayla')!;
      onayla.focus();
      onayla.click();
      fixture.detectChanges();
      await fixture.whenStable();

      expect(dugme(el, 'kk-onayla')).toBeNull();
      const baslik = el.querySelector<HTMLElement>('.kk-karar__baslik')!;
      expect(baslik.getAttribute('tabindex')).toBe('-1');
      expect(document.activeElement).toBe(baslik);
    });

    it('zaten onaylı: bilgi verir, rozet mühürsüz gelir, liste yenilenir', () => {
      sandikApi.kaliteOnayla.and.returnValue(of({ isSuccess: true, value: { onaylananSayisi: 0, zatenOnayliSayisi: 1 } }));
      const { fixture, el, sonuclar } = render();

      dugme(el, 'kk-onayla')!.click();
      fixture.detectChanges();

      expect(toast.info).toHaveBeenCalledOnceWith('Sandık "2" zaten kalite onaylıydı.');
      expect(toast.success).not.toHaveBeenCalled();
      expect(sonuclar).toEqual([{ sandikId: 2, onaylandi: false }]);
      const rozet = el.querySelector<HTMLElement>('app-kalite-rozeti')!;
      expect(rozet).not.toBeNull();
      expect(rozet.classList).not.toContain('kalite-rozeti--damga');
    });

    for (const [durum, mesaj] of [
      [400, 'Sandık kapalı değil. · Takip: abc-123'], [409, 'Kayıt değişti.'], [404, 'Sandık bulunamadı.'],
    ] as const) {
      it(`${durum} reddi: sunucu mesajı ve güncel durum; rozet yok`, () => {
        sandikApi.kaliteOnayla.and.returnValue(of({ isSuccess: false, statusCode: durum, error: mesaj }));
        const { fixture, el, sonuclar } = render();

        dugme(el, 'kk-onayla')!.click();
        fixture.detectChanges();

        expect(toast.error).toHaveBeenCalledOnceWith(mesaj);
        expect(toast.success).not.toHaveBeenCalled();
        expect(sonuclar).toEqual([{ sandikId: 2, onaylandi: false }]);
        expect(el.querySelector('app-kalite-rozeti')).toBeNull();
      });
    }

    it('ağ hatası: hata mesajı; liste yenilenmez, düğme yeniden kullanılabilir', () => {
      sandikApi.kaliteOnayla.and.returnValue(throwError(() => new Error('ağ')));
      const { fixture, el, sonuclar } = render();

      dugme(el, 'kk-onayla')!.click();
      fixture.detectChanges();

      expect(toast.error).toHaveBeenCalledOnceWith('Kalite onayı verilirken sunucu ile iletişim kurulamadı.');
      expect(sonuclar).toEqual([]);
      expect(dugme(el, 'kk-onayla')!.disabled).toBeFalse();
    });

    it('kaydedilmemiş malzeme taslağı varken onay vermez (taslak kaybolmasın)', () => {
      malzemeYazabilir = true;
      malzemeDuzenlenebilir = true;
      const { fixture, el } = render();
      fixture.debugElement.query(By.directive(SandikMalzemeleriComponent)).componentInstance.satirEkle();
      fixture.detectChanges();

      dugme(el, 'kk-onayla')!.click();

      expect(toast.warning).toHaveBeenCalledOnceWith(
        'Kaydedilmemiş malzeme değişikliği var; onaydan önce kaydedin ya da geri alın.');
      expect(sandikApi.kaliteOnayla).not.toHaveBeenCalled();
    });
  });

  describe('onayı kaldırma', () => {
    it('gerekçeyle kaldırır; onay mesajında kullanıcı metni kaçışlanır; boş rozet yerine döner', async () => {
      const { fixture, el, sonuclar } = render(onayliSandik({ sandikNo: '<b>3</b>' }));

      dugme(el, 'kk-kaldir')!.focus();
      dugme(el, 'kk-kaldir')!.click();
      await bekle();
      fixture.detectChanges();

      expect(confirm.askWithReason.calls.mostRecent().args[0].message).toContain('&lt;b&gt;3&lt;/b&gt;');
      expect(sandikApi.kaliteOnayiKaldir).toHaveBeenCalledOnceWith(3, 'Yanlış sandık onaylandı');
      expect(toast.success).toHaveBeenCalledOnceWith('Sandık "<b>3</b>" kalite onayı kaldırıldı.');
      expect(sonuclar).toEqual([{ sandikId: 3, onaylandi: false }]);
      expect(el.querySelector('app-kalite-rozeti')).toBeNull();
      expect(el.querySelector('.kk-bos-rozet')).not.toBeNull();
      await fixture.whenStable();
      expect(document.activeElement).withContext('kalkan kaldır düğmesinden karar başlığına')
        .toBe(el.querySelector('.kk-karar__baslik'));
    });

    it('gerekçe sorulurken pencere kapatılamaz (Esc, ×, Kapat, arka plan) ve işlem düğmeleri kilitli', async () => {
      let yanitla!: (gerekce: string | null) => void;
      confirm.askWithReason.and.returnValue(new Promise((r) => (yanitla = r)));
      const { fixture, el, c, kapandi } = render(onayliSandik());

      dugme(el, 'kk-kaldir')!.click();
      fixture.detectChanges();
      expect(c.soruluyor()).toBeTrue();
      expect(el.querySelector<HTMLButtonElement>('.tz-modal__close')!.disabled).toBeTrue();
      expect(dugme(el, 'kk-kapat')!.disabled).toBeTrue();
      expect(dugme(el, 'kk-kaldir')!.disabled).toBeTrue();

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      el.querySelector<HTMLElement>('.tz-modal-backdrop')!.click();
      await c.kapatIste();
      await c.onayiKaldir();
      expect(kapandi()).toBe(0);
      expect(confirm.askWithReason).toHaveBeenCalledTimes(1);

      yanitla('Yanlış sandık onaylandı');
      await bekle();
      fixture.detectChanges();
      expect(c.soruluyor()).toBeFalse();
      expect(sandikApi.kaliteOnayiKaldir).toHaveBeenCalledOnceWith(3, 'Yanlış sandık onaylandı');
      expect(dugme(el, 'kk-kapat')!.disabled).toBeFalse();
    });

    it('soru reddedilse (hata) de kilit kalkar', async () => {
      confirm.askWithReason.and.rejectWith(new Error('beklenmedik'));
      const { c } = render(onayliSandik());
      await expectAsync(c.onayiKaldir()).toBeRejected();
      expect(c.soruluyor()).toBeFalse();
      expect(sandikApi.kaliteOnayiKaldir).not.toHaveBeenCalled();
    });

    it('boş gerekçede çağrı yapmaz ve uyarır; vazgeçilince sessiz kalır', async () => {
      confirm.askWithReason.and.resolveTo('');
      const { c } = render(onayliSandik());
      await c.onayiKaldir();
      expect(toast.error).toHaveBeenCalledOnceWith('Kalite onayını kaldırmak için gerekçe girilmelidir.');

      toast.error.calls.reset();
      confirm.askWithReason.and.resolveTo(null);
      await c.onayiKaldir();
      expect(toast.error).not.toHaveBeenCalled();
      expect(sandikApi.kaliteOnayiKaldir).not.toHaveBeenCalled();
    });

    it('gerekçe sunucu sınırını aşarsa çağrı yapmaz', async () => {
      confirm.askWithReason.and.resolveTo('x'.repeat(SANDIK_KALITE_GEREKCE_EN_FAZLA + 1));
      const { c } = render(onayliSandik());
      await c.onayiKaldir();
      expect(sandikApi.kaliteOnayiKaldir).not.toHaveBeenCalled();
      expect(toast.error).toHaveBeenCalledOnceWith(`Gerekçe en fazla ${SANDIK_KALITE_GEREKCE_EN_FAZLA} karakter olabilir.`);
    });

    it('202: bilgi verir, rozet kalır, liste yenilenmez', async () => {
      sandikApi.kaliteOnayiKaldir.and.returnValue(of({ isSuccess: true, statusCode: 202, value: undefined }));
      const { fixture, el, c, sonuclar } = render(onayliSandik());
      await c.onayiKaldir();
      fixture.detectChanges();
      expect(toast.info).toHaveBeenCalledOnceWith('Sandık "3" kalite onayını kaldırma talebi yetkili onayına gönderildi.');
      expect(toast.success).not.toHaveBeenCalled();
      expect(sonuclar).toEqual([]);
      expect(el.querySelector('app-kalite-rozeti')).not.toBeNull();
    });

    it('ret (geçerli onay yok): mesaj ve güncel durum', async () => {
      sandikApi.kaliteOnayiKaldir.and.returnValue(of({ isSuccess: false, statusCode: 400, error: 'Geçerli kalite onayı yok.' }));
      const { c, sonuclar } = render(onayliSandik());
      await c.onayiKaldir();
      expect(toast.error).toHaveBeenCalledOnceWith('Geçerli kalite onayı yok.');
      expect(sonuclar).toEqual([{ sandikId: 3, onaylandi: false }]);
    });

    it('ağ hatası: hata mesajı, liste yenilenmez', async () => {
      sandikApi.kaliteOnayiKaldir.and.returnValue(throwError(() => new Error('ağ')));
      const { c, sonuclar } = render(onayliSandik());
      await c.onayiKaldir();
      expect(toast.error).toHaveBeenCalledOnceWith('Kalite onayı kaldırılırken sunucu ile iletişim kurulamadı.');
      expect(sonuclar).toEqual([]);
    });

    it('izin yoksa çağrıdan önce durur', async () => {
      kaliteYazabilir = false;
      const { c } = render(onayliSandik());
      await c.onayiKaldir();
      expect(confirm.askWithReason).not.toHaveBeenCalled();
      expect(sandikApi.kaliteOnayiKaldir).not.toHaveBeenCalled();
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

    it('kaydedilmemiş malzeme değişikliğinde sorar; vazgeçilirse açık kalır', async () => {
      malzemeYazabilir = true;
      malzemeDuzenlenebilir = true;
      confirm.ask.and.resolveTo(false);
      const { fixture, el, kapandi } = render();
      fixture.debugElement.query(By.directive(SandikMalzemeleriComponent)).componentInstance.satirEkle();
      fixture.detectChanges();

      el.querySelector<HTMLButtonElement>('.kk-kapat')!.click();
      await bekle();

      expect(confirm.ask).toHaveBeenCalledTimes(1);
      expect(kapandi()).toBe(0);
    });
  });
});

/** Kalite Kontrol penceresi ve üstünde açılan ortak gerekçe penceresi (gerçek ConfirmService). */
@Component({
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SandikKaliteKontrolPenceresiComponent, ConfirmModalComponent],
  template: `
    @if (acik()) {
      <app-sandik-kalite-kontrol-penceresi [sandik]="sandik" [gecmisGorunur]="false" [malzemeGorunur]="false"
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
    kaliteOnayliMi: true, kaliteOnaylayanAdi: 'Deneme Onaycı',
  };
}

describe('Sandık kalite kontrol penceresi + gerekçe penceresi (klavye)', () => {
  let sandikApi: jasmine.SpyObj<SandikService>;

  beforeEach(() => {
    sandikApi = jasmine.createSpyObj<SandikService>('SandikService', ['kaliteOnayiKaldir']);
    sandikApi.kaliteOnayiKaldir.and.returnValue(of({ isSuccess: true, value: null }));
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

    const kaldir = el.querySelector<HTMLButtonElement>('.kk-kaldir')!;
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
    expect(sandikApi.kaliteOnayiKaldir).not.toHaveBeenCalled();
    expect(document.activeElement).withContext('odak açan düğmeye döner').toBe(el.querySelector('.kk-kaldir'));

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

    el.querySelector<HTMLButtonElement>('.kk-kaldir')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    tus('Escape');
    // Yukarıdaki Esc gerekçe penceresini kapattı; yeniden aç ve onayla.
    await new Promise<void>((r) => setTimeout(r));
    fixture.detectChanges();
    await fixture.whenStable();
    el.querySelector<HTMLButtonElement>('.kk-kaldir')!.click();
    fixture.detectChanges();
    await fixture.whenStable();

    const gerekce = el.querySelector<HTMLTextAreaElement>('.confirm-reason textarea')!;
    gerekce.value = 'Yanlış sandık';
    gerekce.dispatchEvent(new Event('input'));
    el.querySelector<HTMLButtonElement>('.btn-confirm')!.click();
    await new Promise<void>((r) => setTimeout(r));
    fixture.detectChanges();

    expect(sandikApi.kaliteOnayiKaldir).toHaveBeenCalledOnceWith(3, 'Yanlış sandık');
    expect(fixture.componentInstance.kapatSayisi()).toBe(0);
  });
});
