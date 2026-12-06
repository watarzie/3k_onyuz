import { HttpErrorResponse, HttpHeaders, HttpResponse } from '@angular/common/http';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import {
  GunlukSandikListesi, ProjeTipi, SandikDurum, SandikKaliteDurumu, SandikKaliteOnayGecmisDurumu,
} from '../../../core/constants/enums';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { GunlukSandikTakibiService } from '../../../core/services/gunluk-sandik-takibi.service';
import { PermissionService } from '../../../core/services/permission.service';
import { ProjeService } from '../../../core/services/proje.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import {
  ApiResult, GunlukSandikListeIstegi, GunlukSandikSatiriDto, GunlukSandikTakibiOzetiDto, PaginatedList,
  SandikDurumOlayKaynagi, turkiyeGunu,
} from '../../../shared/models';
import { GunlukSandikTakibiComponent } from './gunluk-sandik-takibi.component';

const BUGUN = turkiyeGunu();
/** Dün (Türkiye günü) ve ekrandaki biçimi. */
const DUN = (() => {
  const [y, a, g] = BUGUN.split('-').map(Number);
  return new Date(Date.UTC(y, a - 1, g - 1)).toISOString().slice(0, 10);
})();
const DUN_EKRAN = DUN.split('-').reverse().join('.');

const satir = (ek: Partial<GunlukSandikSatiriDto> = {}): GunlukSandikSatiriDto => ({
  sandikId: 7, sandikNo: '12', sandikAdi: 'Elektrik', projeId: 3, projeNo: 'PA600', musteri: 'Deneme Müşteri',
  projeTipiId: ProjeTipi.Normal, sandikDurumId: SandikDurum.Hazir,
  kapanmaTarihi: `${BUGUN}T09:10:00`, kapatanAdi: 'Ali Usta', kapanisTarihi: `${BUGUN}T09:10:00`,
  kapanisKaynagi: SandikDurumOlayKaynagi.Elle, gunIcindeKapanmaSayisi: 1, sonradanAcildi: false,
  kaliteDurumu: SandikKaliteDurumu.OnayBekliyor, uygunSayisi: 0, uygunsuzSayisi: 0, toplamMadde: 5,
  onaylayanAdi: null, onayTarihi: null, onayKaydiDurumu: null, beklemeDakikasi: 50, ...ek,
});
const sayfa = (items: GunlukSandikSatiriDto[], ek: Partial<PaginatedList<GunlukSandikSatiriDto>> = {}) => ({
  items, pageNumber: 1, pageSize: 25, totalCount: items.length, totalPages: items.length ? 1 : 0,
  hasPreviousPage: false, hasNextPage: false, ...ek,
});
const ozet = (ek: Partial<GunlukSandikTakibiOzetiDto> = {}): GunlukSandikTakibiOzetiDto => ({
  tarih: BUGUN, kapananSayisi: 6, onayAlanSayisi: 4, bekleyenSayisi: 9, olusturmaTarihi: `${BUGUN}T12:00:00`, ...ek,
});

describe('GunlukSandikTakibiComponent', () => {
  let servis: jasmine.SpyObj<GunlukSandikTakibiService>;
  let projeApi: jasmine.SpyObj<ProjeService>;
  let toast: jasmine.SpyObj<ToastService>;
  let erisim: boolean;

  beforeEach(() => {
    erisim = true;
    servis = jasmine.createSpyObj<GunlukSandikTakibiService>('GunlukSandikTakibiService', [
      'ozet', 'sandiklar', 'kaliteDetayi', 'rapor', 'downloadErrorMessage',
    ]);
    servis.ozet.and.returnValue(of({ isSuccess: true, value: ozet() }));
    servis.sandiklar.and.callFake((istek: GunlukSandikListeIstegi) => of({
      isSuccess: true,
      value: sayfa(istek.liste === GunlukSandikListesi.Kapanan ? [satir()] : []),
    }));
    servis.kaliteDetayi.and.returnValue(new Subject());
    servis.downloadErrorMessage.and.callFake(async (_h: unknown, varsayilan: string) => varsayilan);
    projeApi = jasmine.createSpyObj<ProjeService>('ProjeService', ['getProjeDropdownListesi']);
    projeApi.getProjeDropdownListesi.and.returnValue(of({
      isSuccess: true,
      value: [
        { id: 3, projeNo: 'PA600', musteri: 'Deneme Müşteri' },
        { id: 4, projeNo: 'PA601', musteri: 'Başka Müşteri' },
      ],
    }));
    toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error', 'info', 'warning']);

    TestBed.configureTestingModule({
      imports: [GunlukSandikTakibiComponent],
      providers: [
        provideRouter([]),
        { provide: GunlukSandikTakibiService, useValue: servis },
        { provide: ProjeService, useValue: projeApi },
        { provide: ToastService, useValue: toast },
        {
          provide: PermissionService,
          useValue: {
            loaded: () => true,
            hasAccess: (kod: string) => erisim && kod === YETKI.SANDIK.GUNLUK_SANDIK_TAKIBI,
            canWrite: () => false,
          },
        },
      ],
    });
    TestBed.inject(TranslationService).switchLanguage('tr');
  });

  function render() {
    const fixture = TestBed.createComponent(GunlukSandikTakibiComponent);
    fixture.detectChanges();
    return { fixture, c: fixture.componentInstance, el: fixture.nativeElement as HTMLElement };
  }
  const metin = (e: Element | null) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const sonListeIstegi = () => servis.sandiklar.calls.mostRecent().args[0];
  const sayac = (el: HTMLElement, liste: GunlukSandikListesi) =>
    el.querySelector<HTMLElement>(`.gst-sayac[data-liste="${liste}"]`)!;
  const gunGir = (el: HTMLElement, deger: string) => {
    const kutu = el.querySelector<HTMLInputElement>('#gst-tarih')!;
    kutu.value = deger;
    kutu.dispatchEvent(new Event('change'));
  };

  it('açılış: bugün (Türkiye günü), proje süzgeçsiz; sayaçlar ve Kapanan listesinin ilk sayfası', () => {
    const { el } = render();

    expect(servis.ozet).toHaveBeenCalledOnceWith({ tarih: BUGUN, projeId: null });
    expect(servis.sandiklar).toHaveBeenCalledOnceWith({
      tarih: BUGUN, projeId: null, liste: GunlukSandikListesi.Kapanan, sayfa: 1, boyut: 25,
    });
    expect(metin(el.querySelector('h2'))).toBe('Günlük Sandık Takibi');
    const tarih = el.querySelector<HTMLInputElement>('#gst-tarih')!;
    expect(tarih.value).toBe(BUGUN);
    expect(tarih.max).toBe(BUGUN);

    expect(metin(sayac(el, GunlukSandikListesi.Kapanan).querySelector('.stat-value'))).toBe('6');
    expect(metin(sayac(el, GunlukSandikListesi.OnayAlan).querySelector('.stat-value'))).toBe('4');
    expect(metin(sayac(el, GunlukSandikListesi.Bekleyen).querySelector('.stat-value'))).toBe('9');
    expect(metin(sayac(el, GunlukSandikListesi.Kapanan).querySelector('.stat-label'))).toBe('Kapanan Sandıklar');
    expect(sayac(el, GunlukSandikListesi.Kapanan).getAttribute('aria-pressed')).toBe('true');
    expect(sayac(el, GunlukSandikListesi.Bekleyen).getAttribute('aria-pressed')).toBe('false');
    expect(metin(sayac(el, GunlukSandikListesi.Bekleyen).querySelector('.gst-su-an'))).toBe('Şu an');
    expect(sayac(el, GunlukSandikListesi.Kapanan).querySelector('.gst-su-an')).toBeNull();
    expect(metin(el.querySelector('#gst-liste-baslik'))).toBe('Kapanan sandıklar');
    expect(el.querySelector('app-server-pager')).not.toBeNull();
  });

  it('sayaç kartı geçerli HTML: düğme içinde blok içerik yok; role="button", sekme sırasında, Enter/Boşluk seçer',
    () => {
      const { fixture, el } = render();
      const kart = sayac(el, GunlukSandikListesi.Bekleyen);
      expect(kart.tagName).toBe('DIV');
      expect(kart.getAttribute('role')).toBe('button');
      expect(kart.tabIndex).toBe(0);
      expect(el.querySelector('button app-stat-card')).toBeNull();

      const bosluk = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true });
      kart.dispatchEvent(bosluk);
      fixture.detectChanges();
      expect(bosluk.defaultPrevented).withContext('Boşluk sayfayı kaydırmaz').toBeTrue();
      expect(sonListeIstegi().liste).toBe(GunlukSandikListesi.Bekleyen);
      expect(kart.getAttribute('aria-pressed')).toBe('true');

      sayac(el, GunlukSandikListesi.OnayAlan).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      fixture.detectChanges();
      expect(sonListeIstegi().liste).toBe(GunlukSandikListesi.OnayAlan);
      const istekSayisi = servis.sandiklar.calls.count();
      sayac(el, GunlukSandikListesi.Kapanan).dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true }));
      expect(servis.sandiklar.calls.count()).toBe(istekSayisi);
    });

  it('Kapanan satırı: sandık, proje + tip, kapatan · saat, kaynak, kez, sonradan açıldı, kalite ve madde sayısı', () => {
    servis.sandiklar.and.returnValue(of({
      isSuccess: true,
      value: sayfa([satir({
        projeTipiId: ProjeTipi.Saha, kapanisKaynagi: SandikDurumOlayKaynagi.Toplu, gunIcindeKapanmaSayisi: 3,
        sonradanAcildi: true, kaliteDurumu: SandikKaliteDurumu.DuzeltmeBekliyor, uygunSayisi: 4, uygunsuzSayisi: 1,
      })]),
    }));
    const { el } = render();
    const hucreler = Array.from(el.querySelectorAll('.gst-satir td'));
    expect(metin(hucreler[0].querySelector('.gst-sandik'))).toBe('12');
    expect(hucreler[0].querySelector('.gst-sandik')!.getAttribute('aria-label')).toBe('Sandık 12 madde sonuçlarını aç');
    expect(metin(hucreler[0].querySelector('.gst-sandik-adi'))).toBe('Elektrik');
    expect(metin(hucreler[1].querySelector('strong'))).toBe('PA600');
    expect(metin(hucreler[1].querySelector('.gst-tip'))).toBe('Saha');
    expect(metin(hucreler[1].querySelector('small'))).toBe('Deneme Müşteri');
    expect(metin(hucreler[2].querySelector('.gst-kim'))).toBe('Ali Usta · 09:10');
    expect(Array.from(hucreler[2].querySelectorAll('.gst-etiket')).map(metin))
      .toEqual(['Toplu', '3 kez', 'Sonradan açıldı']);
    expect(metin(hucreler[3].querySelector('.gst-hap'))).toBe('Düzeltme bekliyor');
    expect(hucreler[3].querySelector('.gst-hap')!.getAttribute('data-ton')).toBe('danger');
    expect(metin(hucreler[3].querySelector('.gst-madde'))).toBe('Uygun 4/5 · 1 madde uygun değil');
    expect(metin(hucreler[4])).toBe('—');
    expect(metin(hucreler[5])).toBe('50 dk');
  });

  it('sayaç Onay Alan listesini seçer: ilk sayfa, onaylayan · saat ve onay kaydının bugünkü durumu', () => {
    const { fixture, el } = render();
    servis.sandiklar.and.returnValue(of({
      isSuccess: true,
      value: sayfa([satir({
        kaliteDurumu: SandikKaliteDurumu.OnayBekliyor, onaylayanAdi: 'Ayşe Kalite', onayTarihi: `${BUGUN}T11:20:00`,
        onayKaydiDurumu: SandikKaliteOnayGecmisDurumu.Dustu,
      })]),
    }));
    sayac(el, GunlukSandikListesi.OnayAlan).click();
    fixture.detectChanges();

    expect(sonListeIstegi()).toEqual({
      tarih: BUGUN, projeId: null, liste: GunlukSandikListesi.OnayAlan, sayfa: 1, boyut: 25,
    });
    expect(servis.ozet).toHaveBeenCalledTimes(1);
    expect(sayac(el, GunlukSandikListesi.OnayAlan).getAttribute('aria-pressed')).toBe('true');
    expect(metin(el.querySelector('#gst-liste-baslik'))).toBe('Kalite onayı alan sandıklar');
    const onay = el.querySelectorAll('.gst-satir td')[4];
    expect(metin(onay.querySelector('.gst-kim'))).toBe('Ayşe Kalite · 11:20');
    expect(metin(onay.querySelector('.gst-kayit'))).toBe('Düştü');
    expect(onay.querySelector('.gst-kayit')!.getAttribute('data-ton')).toBe('dustu');
  });

  it('kapatan: kişisiz kapanış olayında "Sistem", kapanış olayı hiç yoksa "—"', () => {
    servis.sandiklar.and.returnValue(of({
      isSuccess: true,
      value: sayfa([
        satir({ kapatanAdi: null }),
        satir({ sandikId: 8, sandikNo: '13', kapatanAdi: null, kapanisTarihi: null, kapanmaTarihi: null }),
      ]),
    }));
    const { el } = render();
    const kapatanlar = Array.from(el.querySelectorAll('.gst-satir')).map((tr) => metin(tr.querySelectorAll('td')[2]
      .querySelector('.gst-kim')));
    expect(kapatanlar).toEqual(['Sistem · 09:10', '—']);
  });

  it('Bekleyen listesi seçilen günden bağımsızdır: geçmiş gün seçiliyken o günün zamanı tam tarihle yazılır', () => {
    const { fixture, el } = render();
    gunGir(el, DUN);
    fixture.detectChanges();
    servis.sandiklar.and.returnValue(of({
      isSuccess: true,
      value: sayfa([satir({ kapanmaTarihi: `${DUN}T08:00:00`, kapanisTarihi: `${DUN}T08:00:00` })]),
    }));
    sayac(el, GunlukSandikListesi.Bekleyen).click();
    fixture.detectChanges();
    expect(metin(el.querySelectorAll('.gst-satir td')[2].querySelector('.gst-kim')))
      .toBe(`Ali Usta · ${DUN_EKRAN} 08:00`);
  });

  it('Bekleyen listesi: şu anki bekleyenler, bekleme süresi; başka günün saati tam tarihle yazılır', () => {
    const { fixture, el } = render();
    servis.sandiklar.and.returnValue(of({
      isSuccess: true,
      value: sayfa([satir({ kapanmaTarihi: '2026-12-01T08:00:00', kapanisTarihi: null, beklemeDakikasi: 7300 })]),
    }));
    sayac(el, GunlukSandikListesi.Bekleyen).click();
    fixture.detectChanges();

    expect(sonListeIstegi().liste).toBe(GunlukSandikListesi.Bekleyen);
    const hucreler = el.querySelectorAll('.gst-satir td');
    expect(metin(hucreler[2].querySelector('.gst-kim'))).toBe('Ali Usta · 01.12.2026 08:00');
    expect(metin(hucreler[5])).toBe('5 gün 1 sa');
  });

  it('gün değişince sayaçlar ve liste ilk sayfadan okunur; gelecek ya da geçersiz gün uygulanmaz', () => {
    const { fixture, c, el } = render();
    c.sayfaDegisti(2);
    expect(sonListeIstegi().sayfa).toBe(2);

    gunGir(el, '2026-11-30');
    fixture.detectChanges();
    expect(servis.ozet.calls.mostRecent().args[0]).toEqual({ tarih: '2026-11-30', projeId: null });
    expect(sonListeIstegi()).toEqual(jasmine.objectContaining({ tarih: '2026-11-30', sayfa: 1 }));
    expect(el.querySelector('.gst-bugun')!.hasAttribute('disabled')).toBeFalse();

    const oncekiOzet = servis.ozet.calls.count();
    gunGir(el, '2999-01-01');
    fixture.detectChanges();
    expect(metin(el.querySelector('#gst-gun-uyari'))).toBe('Gelecek bir gün seçilemez.');
    gunGir(el, '');
    fixture.detectChanges();
    expect(metin(el.querySelector('#gst-gun-uyari'))).toBe('Geçerli bir gün seçin.');
    expect(servis.ozet.calls.count()).toBe(oncekiOzet);

    el.querySelector<HTMLButtonElement>('.gst-bugun')!.click();
    fixture.detectChanges();
    expect(el.querySelector('#gst-gun-uyari')).toBeNull();
    expect(servis.ozet.calls.mostRecent().args[0].tarih).toBe(BUGUN);
  });

  it('gelecek gün yazıldıktan sonra "Bugün" kutudaki değeri de bugüne döndürür (gün zaten bugünken de)', () => {
    const { fixture, el } = render();
    const kutu = el.querySelector<HTMLInputElement>('#gst-tarih')!;
    const ozetSayisi = servis.ozet.calls.count();
    gunGir(el, '2999-01-01');
    fixture.detectChanges();
    expect(kutu.value).toBe('2999-01-01');
    expect(el.querySelector('#gst-gun-uyari')).not.toBeNull();

    el.querySelector<HTMLButtonElement>('.gst-bugun')!.click();
    fixture.detectChanges();
    expect(kutu.value).toBe(BUGUN);
    expect(el.querySelector('#gst-gun-uyari')).toBeNull();
    expect(servis.ozet.calls.count()).withContext('gün değişmedi: yeniden okuma yok').toBe(ozetSayisi);
  });

  it('proje araması (gecikmeli, son istek geçerli): seçilince süzgeç uygulanır; temizlenince kalkar', fakeAsync(() => {
    const { fixture, el } = render();
    const kutu = el.querySelector<HTMLInputElement>('#gst-proje-ara')!;
    kutu.value = 'PA6';
    kutu.dispatchEvent(new Event('input'));
    tick(250);
    fixture.detectChanges();

    expect(projeApi.getProjeDropdownListesi).toHaveBeenCalledOnceWith({ searchTerm: 'PA6', take: 20 });
    const oneriler = Array.from(el.querySelectorAll('.gst-oneri'));
    expect(oneriler.map(metin)).toEqual(['PA600Deneme Müşteri', 'PA601Başka Müşteri']);
    expect(kutu.getAttribute('aria-expanded')).toBe('true');

    kutu.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    kutu.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    fixture.detectChanges();
    expect(kutu.getAttribute('aria-activedescendant')).toBe('gst-proje-oneri-1');
    kutu.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    fixture.detectChanges();
    tick(250);

    expect(servis.ozet.calls.mostRecent().args[0]).toEqual({ tarih: BUGUN, projeId: 4 });
    expect(sonListeIstegi()).toEqual(jasmine.objectContaining({ projeId: 4, sayfa: 1 }));
    expect(metin(el.querySelector('.gst-proje-secili'))).toContain('PA601');
    expect(el.querySelector('#gst-proje-ara')).toBeNull();

    el.querySelector<HTMLButtonElement>('.gst-proje-temizle')!.click();
    fixture.detectChanges();
    expect(servis.ozet.calls.mostRecent().args[0]).toEqual({ tarih: BUGUN, projeId: null });
    expect(el.querySelector('#gst-proje-ara')).not.toBeNull();
  }));

  it('proje araması başarısızsa "Eşleşen proje yok" yerine hata metni yazar', fakeAsync(() => {
    projeApi.getProjeDropdownListesi.and.returnValue(of({ isSuccess: false, statusCode: 500 }));
    const { fixture, el } = render();
    const kutu = el.querySelector<HTMLInputElement>('#gst-proje-ara')!;
    kutu.value = 'PA6';
    kutu.dispatchEvent(new Event('input'));
    tick(250);
    fixture.detectChanges();
    expect(metin(el.querySelector('.gst-oneri-durum--hata'))).toBe('Projeler aranamadı; yeniden deneyin.');
    expect(metin(el.querySelector('#gst-proje-oneriler'))).not.toContain('Eşleşen proje yok.');

    projeApi.getProjeDropdownListesi.and.returnValue(of({ isSuccess: false, error: 'Sunucu hatası. · Takip: p-1' }));
    kutu.value = 'PA60';
    kutu.dispatchEvent(new Event('input'));
    tick(250);
    fixture.detectChanges();
    expect(metin(el.querySelector('.gst-oneri-durum--hata'))).toBe('Sunucu hatası. · Takip: p-1');

    projeApi.getProjeDropdownListesi.and.returnValue(of({ isSuccess: true, value: [] }));
    kutu.value = 'XYZ';
    kutu.dispatchEvent(new Event('input'));
    tick(250);
    fixture.detectChanges();
    expect(el.querySelector('.gst-oneri-durum--hata')).toBeNull();
    expect(metin(el.querySelector('#gst-proje-oneriler'))).toBe('Eşleşen proje yok.');
  }));

  it('sayfa ve boyut sunucudan okunur (yerelde süzülmez)', () => {
    const { c } = render();
    c.boyutDegisti(50);
    expect(sonListeIstegi()).toEqual(jasmine.objectContaining({ sayfa: 1, boyut: 50 }));
    c.sayfaDegisti(3);
    expect(sonListeIstegi()).toEqual(jasmine.objectContaining({ sayfa: 3, boyut: 50 }));
  });

  it('satıra tıklamak (ya da sandık düğmesi) madde sonuçları penceresini açar; kapanınca gider', () => {
    const { fixture, el } = render();
    el.querySelector<HTMLElement>('.gst-satir td:nth-child(2)')!.click();
    fixture.detectChanges();
    expect(el.querySelector('app-gunluk-sandik-kalite-detayi')).not.toBeNull();
    expect(servis.kaliteDetayi).toHaveBeenCalledOnceWith(7);

    el.querySelector<HTMLButtonElement>('.gkd-kapat')!.click();
    fixture.detectChanges();
    expect(el.querySelector('app-gunluk-sandik-kalite-detayi')).toBeNull();

    el.querySelector<HTMLButtonElement>('.gst-sandik')!.click();
    fixture.detectChanges();
    expect(servis.kaliteDetayi).toHaveBeenCalledTimes(2);
  });

  it('fareyle satırın boş yerine tıklanınca odak sandık düğmesine verilir; pencere kapanınca odak ona döner', () => {
    const { fixture, el } = render();
    (document.activeElement as HTMLElement | null)?.blur();
    el.querySelector<HTMLElement>('.gst-satir td:nth-child(4)')!.click();
    fixture.detectChanges();
    const sandikDugmesi = el.querySelector<HTMLButtonElement>('.gst-satir .gst-sandik')!;
    expect(el.querySelector('app-gunluk-sandik-kalite-detayi')).not.toBeNull();

    el.querySelector<HTMLButtonElement>('.gkd-kapat')!.click();
    fixture.detectChanges();
    expect(el.querySelector('app-gunluk-sandik-kalite-detayi')).toBeNull();
    expect(document.activeElement).toBe(sandikDugmesi);
  });

  it('boş liste bilgisi seçili listeye göre yazar', () => {
    servis.sandiklar.and.returnValue(of({ isSuccess: true, value: sayfa([]) }));
    const { el } = render();
    expect(metin(el.querySelector('.gst-empty p'))).toBe('Seçilen gün kapanan sandık yok.');
    expect(el.querySelector('.gst-table')).toBeNull();
  });

  it('liste ve özet hatası sunucu mesajıyla yazılır; "Tekrar dene" listeyi yeniden okur', () => {
    servis.ozet.and.returnValue(of({ isSuccess: false, statusCode: 403, error: 'Bu işlem için yetkiniz yok. · Takip: x-1' }));
    servis.sandiklar.and.returnValue(of({ isSuccess: false, statusCode: 500, error: 'Sunucu hatası. · Takip: x-2' }));
    const { fixture, el } = render();
    expect(metin(el.querySelector('.gst-ozet-hata'))).toBe('Bu işlem için yetkiniz yok. · Takip: x-1');
    expect(metin(sayac(el, GunlukSandikListesi.Kapanan).querySelector('.stat-value'))).toBe('—');
    expect(metin(el.querySelector('.gst-state--hata'))).toContain('Sunucu hatası. · Takip: x-2');

    servis.sandiklar.and.returnValue(of({ isSuccess: true, value: sayfa([satir()]) }));
    el.querySelector<HTMLButtonElement>('.gst-tekrar')!.click();
    fixture.detectChanges();
    expect(el.querySelectorAll('.gst-satir').length).toBe(1);
  });

  it('geç dönen eski liste yanıtı yeni listeyi ezmez (switchMap)', () => {
    const ilk = new Subject<ApiResult<PaginatedList<GunlukSandikSatiriDto>>>();
    servis.sandiklar.and.returnValue(ilk);
    const { fixture, el } = render();
    servis.sandiklar.and.returnValue(of({ isSuccess: true, value: sayfa([satir({ sandikId: 9, sandikNo: '99' })]) }));
    sayac(el, GunlukSandikListesi.Bekleyen).click();
    ilk.next({ isSuccess: true, value: sayfa([satir()]) });
    fixture.detectChanges();
    expect(Array.from(el.querySelectorAll('.gst-sandik')).map(metin)).toEqual(['99']);
  });

  describe('rapor', () => {
    let indirilen: string[];

    beforeEach(() => {
      indirilen = [];
      spyOn(HTMLAnchorElement.prototype, 'click').and.callFake(function (this: HTMLAnchorElement) {
        indirilen.push(this.download);
      });
    });

    it('PDF ve Excel aynı süzgeçle indirilir; dosya adı sunucunun başlığından', () => {
      servis.rapor.and.returnValue(of(new HttpResponse({
        body: new Blob(['x']),
        headers: new HttpHeaders({ 'Content-Disposition': 'attachment; filename="GunlukSandik_20261206.pdf"' }),
      })));
      const { el } = render();
      el.querySelector<HTMLButtonElement>('.gst-pdf')!.click();
      expect(servis.rapor).toHaveBeenCalledOnceWith({ tarih: BUGUN, projeId: null }, 'pdf');
      expect(indirilen).toEqual(['GunlukSandik_20261206.pdf']);

      servis.rapor.and.returnValue(of(new HttpResponse({ body: new Blob(['x']) })));
      el.querySelector<HTMLButtonElement>('.gst-excel')!.click();
      expect(servis.rapor.calls.mostRecent().args[1]).toBe('excel');
      expect(indirilen[1]).toBe(`GunlukSandikTakibi_${BUGUN.split('-').join('')}.xlsx`);
    });

    it('boş yanıt kaydedilmez; 429 bekleme mesajı verir', async () => {
      servis.rapor.and.returnValue(of(new HttpResponse({ body: new Blob([]) })));
      const { fixture, el } = render();
      el.querySelector<HTMLButtonElement>('.gst-pdf')!.click();
      expect(indirilen).toEqual([]);
      expect(toast.error).toHaveBeenCalledWith('Rapor indirilemedi.');

      servis.rapor.and.returnValue(throwError(() => new HttpErrorResponse({ status: 429 })));
      el.querySelector<HTMLButtonElement>('.gst-excel')!.click();
      await fixture.whenStable();
      expect(toast.error).toHaveBeenCalledWith('Kısa sürede çok fazla indirme isteği yapıldı; biraz sonra yeniden deneyin.');
    });

    it('ekran izni yoksa rapor düğmeleri gösterilmez', () => {
      erisim = false;
      const { el } = render();
      expect(el.querySelector('.gst-pdf, .gst-excel')).toBeNull();
    });
  });
});
