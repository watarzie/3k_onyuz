import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { of } from 'rxjs';
import { GridDurum, GridSevkDurum, SandikDurum, SandikKaliteDurumu } from '../../../core/constants/enums';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { ConfirmService } from '../../../core/services/confirm.service';
import { GridService } from '../../../core/services/grid.service';
import { PermissionService } from '../../../core/services/permission.service';
import { SandikService } from '../../../core/services/sandik.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import {
  KaliteKontrolSonucu, SandikKaliteKontrolPenceresiComponent,
} from '../../../shared/components/sandik-kalite-kontrol-penceresi/sandik-kalite-kontrol-penceresi.component';
import {
  GridSandikKapanisDurumuDto, GridUrunDto, SandikDto, SandikKaliteBaglami,
} from '../../../shared/models/index';
import { GridSandikKapatIstegi, GridSandiklarComponent } from './grid-sandiklar.component';

function satir(sandikNo: string, gridDurumuId = GridDurum.GridKapandi): GridUrunDto {
  return {
    cekiSatiriId: 1, sandikNo, gridDurumuId, gridDurumuMetni: 'Grid Kapandı', gridSevkDurumuId: GridSevkDurum.Bekliyor,
  } as GridUrunDto;
}

const SANDIKLAR = [
  { id: 30, sandikNo: '4', durumId: SandikDurum.Hazirlaniyor, durumMetni: 'Hazırlanıyor', kaliteOnayliMi: false,
    eksikUrunSayisi: 2, eksikAdet: 5 },
  { id: 31, sandikNo: '5', durumId: SandikDurum.Hazirlaniyor, durumMetni: 'Hazırlanıyor', kaliteOnayliMi: true },
  { id: 32, sandikNo: '6', durumId: SandikDurum.Hazir, durumMetni: 'Kapandı', kaliteOnayliMi: false,
    kapanmaTarihi: '2026-12-01T09:15:00' },
] as SandikDto[];

const KARARLAR: GridSandikKapanisDurumuDto[] = [
  { sandikId: 30, sandikNo: '4', durumId: SandikDurum.Hazirlaniyor, kapatilabilir: true, neden: null },
  { sandikId: 31, sandikNo: '5', durumId: SandikDurum.Hazirlaniyor, kapatilabilir: false, neden: '1 ürün Grid Kapandı değil.' },
  { sandikId: 32, sandikNo: '6', durumId: SandikDurum.Hazir, kapatilabilir: false, neden: 'Sandık zaten kapalı.' },
];

/** Sandık görünümü kartları: sahte veriyle, HTTP yok. */
describe('Grid sandık görünümü kartları', () => {
  function kur(girdiler: { kapatabilir?: boolean; kapanislar?: GridSandikKapanisDurumuDto[] | null; urunler?: GridUrunDto[] } = {}) {
    TestBed.configureTestingModule({
      imports: [GridSandiklarComponent],
      providers: [{ provide: TranslationService, useValue: { currentLang: signal('tr'), translate: (a: string) => a } }],
    });
    const fixture = TestBed.createComponent(GridSandiklarComponent);
    fixture.componentRef.setInput('urunler', girdiler.urunler ?? [satir('4'), satir('4'), satir('5', GridDurum.Gelmedi), satir('77')]);
    fixture.componentRef.setInput('sandiklar', SANDIKLAR);
    fixture.componentRef.setInput('kapanisDurumlari', girdiler.kapanislar === undefined ? KARARLAR : girdiler.kapanislar);
    fixture.componentRef.setInput('kapatabilir', girdiler.kapatabilir ?? true);
    fixture.detectChanges();
    const kok = fixture.nativeElement as HTMLElement;
    const kart = (no: string) => kok.querySelector<HTMLElement>(`[data-sandik-karti][data-sandik-no="${no}"]`)!;
    return { fixture, kok, kart };
  }

  it('kayıtlı sandıklar doğal sırayla, kayıtsız numara kesikli kart olarak sonda', () => {
    const { kok, kart } = kur();
    const kartlar = Array.from(kok.querySelectorAll<HTMLElement>('[data-sandik-karti]'));
    expect(kartlar.map(k => k.getAttribute('data-sandik-no'))).toEqual(['4', '5', '6', '77']);
    expect(kart('77').getAttribute('data-tur')).toBe('kayitsiz');
    expect(kart('6').querySelector('[data-grid-urunu-yok]')).not.toBeNull();
    expect(kart('4').querySelector('[data-satir-sayisi]')!.textContent).toContain('GRID_GORUNUM.SATIR_SAYISI');
    expect(kart('5').querySelector('[data-kalite-onayli]')).not.toBeNull();
  });

  it('kart 3K kartının parçalarını taşır: büyük numara, durum noktası, büyük harf durum, alt meta', () => {
    const { kart } = kur();
    expect(kart('4').classList).toContain('sandik-card');
    expect(kart('4').querySelector('.sandik-no')!.textContent!.trim()).toBe('4');
    expect(kart('4').querySelector('.card-status .status-dot')).not.toBeNull();
    expect(kart('4').querySelector('.status-text')!.textContent!.trim())
      .toBe('GRID_SANDIK_KAPANIS.DURUM_HAZIRLANIYOR'.toLocaleUpperCase('tr-TR'));
    expect(kart('4').querySelector('.card-meta [data-grid-kapandi-orani]')).not.toBeNull();
    expect(kart('6').classList).withContext('kapalı sandık 3K kapalı kart tonunda').toContain('is-closed');
    expect(kart('4').classList).withContext('Hazırlanıyor 3K gibi turuncu durum sınıfında').toContain('is-preparing');
    expect(kart('6').classList).not.toContain('is-preparing');
  });

  it('3K kartı gibi kapanma zamanı ve eksik uyarısı gösterilir; yoksa satır çizilmez', () => {
    const { kart } = kur();
    const kapanma = kart('6').querySelector<HTMLElement>('.card-kapanma[data-kapanma]')!;
    expect(kapanma.textContent!.trim()).toBe('01.12.2026 09:15');
    expect(kapanma.title).toBe('GRID_GORUNUM.KAPANMA_IPUCU');
    expect(kart('4').querySelector('[data-kapanma]')).toBeNull();
    // Çeviri sahte (anahtar döner): şablon anahtarın kendisidir, sayılar yine de doldurulur.
    expect(kart('4').querySelector('.card-eksik[data-eksik]')!.textContent!.trim()).toBe('GRID_GORUNUM.EKSIK');
    expect(kart('5').querySelector('[data-eksik]')).toBeNull();
    expect(kart('77').querySelector('[data-eksik]')).withContext('kayıtsız kartta sandık bilgisi yok').toBeNull();
  });

  it('kalite onaylı sandıkta köşe rozeti yok; "Kontrol edildi" kutusu herkese, pencere izni yoksa düz bilgi', () => {
    const { fixture, kart } = kur();
    const secilen: string[] = [];
    fixture.componentInstance.sandikSecildi.subscribe(no => secilen.push(no));
    const kutu = kart('5').querySelector<HTMLElement>('[data-kalite-kutu]')!;
    expect(kutu.hasAttribute('data-kalite-onayli')).toBeTrue();
    expect(kutu.tagName).withContext('kalite bağlamı yok: düğme değil').toBe('DIV');
    expect(kutu.textContent!.trim()).toBe('KALITE_KONTROL.KART_KONTROL_EDILDI');
    expect(kutu.querySelector('.ri-checkbox-circle-line')!.getAttribute('aria-hidden')).toBe('true');
    expect(kart('5').querySelector('.card-kalite-rozeti, app-kalite-rozeti')).toBeNull();
    expect(kart('5').classList).not.toContain('has-kalite-rozeti');
    expect(kart('4').querySelector('[data-kalite-kutu]')).withContext('onaysız, madde yok, düğme yok').toBeNull();
    // Düz bilgi kutusuna tıklama karta düşer (liste o sandığa süzülür).
    kutu.click();
    expect(secilen).toEqual(['5']);
  });

  it('izin varken Grid satırı olan her açık sandıkta "Kapat" vardır; kartta kapatılamama nedeni yazılmaz', () => {
    const { kart, kok } = kur();
    expect(kok.querySelectorAll('[data-kart-kapat]').length).toBe(2);
    expect(kart('4').querySelector('[data-kart-kapat]')).not.toBeNull();
    expect(kart('5').querySelector('[data-kart-kapat]')).withContext('kapatılamaz sandıkta da düğme').not.toBeNull();
    expect(kart('6').querySelector('[data-kart-kapat]')).withContext('kapalı sandıkta düğme yok').toBeNull();
    expect(kart('77').querySelector('[data-kart-kapat]')).withContext('kayıtsız kart kapatılamaz').toBeNull();
    expect(kok.textContent).not.toContain('1 ürün Grid Kapandı değil.');
    expect(kok.textContent).not.toContain('Sandık zaten kapalı.');
  });

  it('kapatma izni yoksa düğme gizlenmez: soluk, aria-disabled ve odaklanabilir; istek ve kart seçimi yok', () => {
    const { fixture, kok, kart } = kur({ kapatabilir: false, kapanislar: null });
    expect(kok.querySelectorAll('[data-kart-kapat]').length).withContext('izinli kullanıcıdaki kadar düğme').toBe(2);
    const dugme = kart('4').querySelector<HTMLButtonElement>('[data-kart-kapat]')!;
    expect(dugme.disabled).withContext('odaklanabilir kalır').toBeFalse();
    expect(dugme.getAttribute('aria-disabled')).toBe('true');
    expect(dugme.classList).toContain('is-yetkisiz');
    const nedenId = dugme.getAttribute('aria-describedby')!;
    expect(nedenId).toMatch(/^gs-kapat-yetkisiz-\d+$/);
    const nedenler = kok.querySelectorAll(`[id="${nedenId}"]`);
    expect(nedenler.length).withContext('id sandık başına tek').toBe(1);
    expect(nedenler[0].classList).toContain('visually-hidden');
    expect(nedenler[0].textContent?.trim()).toBe('COMMON.YETKI_YOK_ISLEM');
    expect(kart('5').querySelector('[data-kart-kapat]')!.getAttribute('aria-describedby')).not.toBe(nedenId);
    const secilen: string[] = [];
    fixture.componentInstance.sandikSecildi.subscribe(no => secilen.push(no));
    expect(dugme.title).toBe('COMMON.YETKI_YOK_ISLEM');
    expect(dugme.getAttribute('aria-busy')).withContext('karar beklenmez, döner simge yok').toBe('false');
    expect(kart('6').querySelector('[data-kart-kapat]')).withContext('kapalı sandıkta yine düğme yok').toBeNull();
    const kapat: GridSandikKapatIstegi[] = [];
    fixture.componentInstance.kapat.subscribe(i => kapat.push(i));
    dugme.click();
    fixture.componentInstance.kapatTiklandi(new Event('click'), fixture.componentInstance.gorunenler()[0]);
    expect(kapat).toEqual([]);
    expect(secilen).withContext('tıklama karta düşüp listeyi süzmez').toEqual([]);
  });

  it('izin varken Kapat düğmesi yetkisiz sınıfı ve aria-disabled taşımaz', () => {
    const { kart } = kur();
    const dugme = kart('4').querySelector('[data-kart-kapat]')!;
    expect(dugme.classList).not.toContain('is-yetkisiz');
    expect(dugme.getAttribute('aria-disabled')).toBeNull();
    expect(dugme.getAttribute('aria-describedby')).toBeNull();
  });

  it('sunucu kararı henüz yoksa düğme pasif ve yükleniyor görünür; istek bildirilmez', () => {
    const { fixture, kart } = kur({ kapanislar: null });
    const dugme = kart('4').querySelector<HTMLButtonElement>('[data-kart-kapat]')!;
    expect(dugme.disabled).toBeTrue();
    expect(dugme.getAttribute('aria-busy')).toBe('true');
    expect(dugme.title).toBe('GRID_GORUNUM.KAPAT_YUKLENIYOR');
    const kapat: GridSandikKapatIstegi[] = [];
    fixture.componentInstance.kapat.subscribe(i => kapat.push(i));
    fixture.componentInstance.kapatTiklandi(new Event('click'), fixture.componentInstance.gorunenler()[0]);
    expect(kapat).toEqual([]);
  });

  it('karar alınamadıysa düğme tıklanabilir (sayfa uyarı gösterir)', () => {
    const { fixture, kart } = kur({ kapanislar: null });
    fixture.componentRef.setInput('kapanisAlinamadi', true);
    fixture.detectChanges();
    const dugme = kart('4').querySelector<HTMLButtonElement>('[data-kart-kapat]')!;
    expect(dugme.disabled).toBeFalse();
    const kapat: GridSandikKapatIstegi[] = [];
    fixture.componentInstance.kapat.subscribe(i => kapat.push(i));
    dugme.click();
    expect(kapat).toEqual([{ sandikId: 30, sandikNo: '4' }]);
  });

  it('kapat düğmesi istek bildirir (kapatılamaz kartta da), karta tıklama tetiklenmez', () => {
    const { fixture, kart } = kur();
    const kapat: GridSandikKapatIstegi[] = [];
    const secilen: string[] = [];
    fixture.componentInstance.kapat.subscribe(i => kapat.push(i));
    fixture.componentInstance.sandikSecildi.subscribe(n => secilen.push(n));
    kart('4').querySelector<HTMLButtonElement>('[data-kart-kapat]')!.click();
    kart('5').querySelector<HTMLButtonElement>('[data-kart-kapat]')!.click();
    expect(kapat).toEqual([{ sandikId: 30, sandikNo: '4' }, { sandikId: 31, sandikNo: '5' }]);
    expect(secilen).toEqual([]);
  });

  it('kapatma sürerken düğmeler pasiftir ve istek bildirilmez', () => {
    const { fixture, kart } = kur();
    fixture.componentRef.setInput('kapatilanSandikId', 30);
    fixture.detectChanges();
    const dugme = kart('4').querySelector<HTMLButtonElement>('[data-kart-kapat]')!;
    expect(dugme.disabled).toBeTrue();
    expect(kart('5').querySelector<HTMLButtonElement>('[data-kart-kapat]')!.disabled).toBeTrue();
    const kapat: GridSandikKapatIstegi[] = [];
    fixture.componentInstance.kapat.subscribe(i => kapat.push(i));
    fixture.componentInstance.kapatTiklandi(new Event('click'), fixture.componentInstance.gorunenler()[0]);
    expect(kapat).toEqual([]);
  });

  it('karta tıklama sandık numarasını bildirir (kayıtsız numara da açılır)', () => {
    const { fixture, kart } = kur();
    const secilen: string[] = [];
    fixture.componentInstance.sandikSecildi.subscribe(n => secilen.push(n));
    kart('5').click();
    kart('77').click();
    expect(secilen).toEqual(['5', '77']);
  });

  it('numarasız kart açılmaz', () => {
    const { fixture, kok } = kur({ urunler: [satir('')] });
    const secilen: string[] = [];
    fixture.componentInstance.sandikSecildi.subscribe(n => secilen.push(n));
    const numarasiz = kok.querySelector<HTMLElement>('[data-tur="numarasiz"]')!;
    numarasiz.click();
    expect(secilen).toEqual([]);
    expect(numarasiz.getAttribute('role')).toBeNull();
    expect(numarasiz.getAttribute('title')).toBe('GRID_GORUNUM.NUMARASIZ_IPUCU');
  });

  it('Grid satırı olmayan kayıtlı sandık kartı açılmaz', () => {
    const { fixture, kart } = kur();
    const secilen: string[] = [];
    fixture.componentInstance.sandikSecildi.subscribe(n => secilen.push(n));
    kart('6').click();
    expect(secilen).toEqual([]);
    expect(kart('6').getAttribute('role')).toBeNull();
    expect(kart('6').getAttribute('tabindex')).toBeNull();
  });

  it('kayıtsız kartın ipucu kayıtsız, kayıtlı kartta ipucu yok', () => {
    const { kart } = kur();
    expect(kart('77').getAttribute('title')).toBe('GRID_GORUNUM.KAYITSIZ_IPUCU');
    expect(kart('4').getAttribute('title')).toBeNull();
  });

  it('süzgeç hapı kartları süzer, ikinci tıklama kaldırır', () => {
    const { fixture, kok } = kur();
    const hap = kok.querySelector<HTMLButtonElement>('[data-suzgec="kapatilabilir"]')!;
    hap.click();
    fixture.detectChanges();
    expect(kok.querySelectorAll('[data-sandik-karti]').length).toBe(1);
    hap.click();
    fixture.detectChanges();
    expect(kok.querySelectorAll('[data-sandik-karti]').length).toBe(4);
  });

  it('kapatma izni yoksa "Kapatılabilir" süzgeci gösterilmez', () => {
    const { kok } = kur({ kapatabilir: false });
    expect(kok.querySelector('[data-suzgec="kapatilabilir"]')).toBeNull();
  });
});

/** Kartın kalite satırı ve Kalite Kontrol penceresi (C-23): sahte servislerle, HTTP yok. */
describe('Grid sandık kartı: kalite kontrol', () => {
  const BAGLAM: SandikKaliteBaglami = { tur: 'grid', projeId: 7, gridMenuKod: 'grid-modulu' };
  /** 40: Grid kapattı, Kapandı, onaysız, 2/5 Uygun; 41: 3K kapattı, Düzeltme bekliyor; 42: Grid kapattı, sevkli onaylı;
   *  43: açık. */
  const KALITE_SANDIKLARI = [
    { id: 40, sandikNo: '1', durumId: SandikDurum.Hazir, durumMetni: 'Kapandı', kaliteOnayliMi: false,
      gridKapattiMi: true, kaliteMaddeSayisi: 2, kaliteMaddeToplam: 5, kaliteDurumu: SandikKaliteDurumu.OnayBekliyor },
    { id: 41, sandikNo: '2', durumId: SandikDurum.Hazir, durumMetni: 'Kapandı', kaliteOnayliMi: false,
      gridKapattiMi: false, kaliteUygunsuzSayisi: 1, kaliteDurumu: SandikKaliteDurumu.DuzeltmeBekliyor },
    { id: 42, sandikNo: '3', durumId: SandikDurum.Sevkedildi, durumMetni: 'Sevk Edildi', kaliteOnayliMi: true,
      gridKapattiMi: true, kaliteMaddeSayisi: 5, kaliteMaddeToplam: 5, kaliteDurumu: SandikKaliteDurumu.Onaylandi },
    { id: 43, sandikNo: '4', durumId: SandikDurum.Hazirlaniyor, durumMetni: 'Hazırlanıyor', kaliteOnayliMi: false,
      kaliteMaddeSayisi: 1, kaliteMaddeToplam: 5 },
  ] as SandikDto[];

  let gridApi: jasmine.SpyObj<GridService>;
  let yazilan: Set<string>;

  function kur(girdiler: { baglam?: SandikKaliteBaglami | null; yazabilir?: boolean } = {}) {
    yazilan = new Set(girdiler.yazabilir === false ? [] : [YETKI.SANDIK.GRID_SANDIK_KALITE_ONAYI]);
    gridApi = jasmine.createSpyObj<GridService>('GridService', ['sandikKaliteKontrol', 'sandikKaliteOnayGecmisi']);
    gridApi.sandikKaliteKontrol.and.callFake((_p: number, id: number) => of({
      isSuccess: true,
      value: {
        sandikId: id, sandikNo: String(id), gecerliOnayVar: false, kaliteDurumu: null, uygunSayisi: 0,
        uygunsuzSayisi: 0, toplamMadde: 0, maddeler: [],
      },
    }));
    gridApi.sandikKaliteOnayGecmisi.and.callFake((_p: number, id: number) => of({
      isSuccess: true, value: { sandikId: id, sandikNo: String(id), gecerliOnayVar: false, kayitlar: [] },
    }));
    TestBed.configureTestingModule({
      imports: [GridSandiklarComponent],
      providers: [
        {
          provide: TranslationService,
          useValue: {
            currentLang: signal('tr'),
            translate: (a: string) => (a === 'KALITE_KONTROL.KART_MADDE' ? '{n}/{toplam} madde uygun' : a),
          },
        },
        { provide: GridService, useValue: gridApi },
        { provide: SandikService, useValue: jasmine.createSpyObj('SandikService', ['kaliteKontrol']) },
        { provide: ConfirmService, useValue: jasmine.createSpyObj('ConfirmService', ['ask', 'askWithReason']) },
        { provide: ToastService, useValue: jasmine.createSpyObj('ToastService', ['success', 'error', 'info']) },
        {
          provide: PermissionService,
          useValue: {
            loaded: () => true,
            hasAccess: (kod: string) => kod === 'grid-modulu',
            canWrite: (kod: string) => yazilan.has(kod),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(GridSandiklarComponent);
    fixture.componentRef.setInput('urunler', [satir('1'), satir('2'), satir('3'), satir('4')]);
    fixture.componentRef.setInput('sandiklar', KALITE_SANDIKLARI);
    fixture.componentRef.setInput('kaliteBaglami', girdiler.baglam === undefined ? BAGLAM : girdiler.baglam);
    fixture.componentRef.setInput('kaliteYazabilir', girdiler.yazabilir ?? true);
    fixture.detectChanges();
    const kok = fixture.nativeElement as HTMLElement;
    const kart = (no: string) => kok.querySelector<HTMLElement>(`[data-sandik-karti][data-sandik-no="${no}"]`)!;
    const dugme = (no: string) => kart(no).querySelector<HTMLButtonElement>('[data-kalite-kontrol]');
    return { fixture, kok, kart, dugme };
  }

  it('kalite kutusu kapalı ve sevkli kayıtlı sandıkta düğmedir; açık sandıkta düz bilgi, metinler 3K kuralıyla', () => {
    const { kart, dugme } = kur();
    expect(['1', '2', '3', '4'].map(no => dugme(no) !== null)).toEqual([true, true, true, false]);
    expect(dugme('1')!.tagName).toBe('BUTTON');
    expect(dugme('1')!.disabled).toBeFalse();
    expect(dugme('1')!.getAttribute('aria-haspopup')).toBe('dialog');
    expect(dugme('1')!.querySelector('.kk-baslik')!.textContent!.trim()).toBe('KALITE_KONTROL.KART_BEKLIYOR');
    expect(dugme('1')!.querySelector('.ri-time-line')).not.toBeNull();
    expect(dugme('1')!.title).toContain('KALITE_KONTROL.DUGME_IPUCU');
    expect(dugme('3')!.classList).toContain('is-onayli');
    expect(dugme('3')!.textContent!.trim()).toBe('KALITE_KONTROL.KART_KONTROL_EDILDI');
    // "x/N madde uygun" onaysız sandıkta (açık sandıkta da, düz bilgi kutusunda); onaylıda yok.
    expect(kart('1').querySelector('[data-kalite-madde]')!.textContent!.trim()).toBe('2/5 madde uygun');
    const acik = kart('4').querySelector<HTMLElement>('[data-kalite-kutu]')!;
    expect(acik.tagName).toBe('DIV');
    expect(acik.querySelector('[data-kalite-madde]')!.textContent!.trim()).toBe('1/5 madde uygun');
    expect(kart('3').querySelector('[data-kalite-madde]')).toBeNull();
    expect(kart('2').querySelector('[data-kalite-duzeltme]')!.textContent!.trim()).toBe('KALITE_KONTROL.KART_DUZELTME');
    expect(kart('1').querySelector('[data-kalite-duzeltme]')).toBeNull();
    expect(kart('3').querySelector('.card-kalite-rozeti, app-kalite-rozeti')).toBeNull();
  });

  it('açık sandıkta madde sonucu yokken de "Kalite kontrol bekliyor" düz bilgi olarak görünür (pencere açmaz)', () => {
    const { fixture, kart } = kur();
    fixture.componentRef.setInput('sandiklar', KALITE_SANDIKLARI.map(s =>
      s.id === 43 ? { ...s, kaliteMaddeSayisi: undefined, kaliteMaddeToplam: undefined } : s));
    fixture.detectChanges();
    const kutu = kart('4').querySelector<HTMLElement>('[data-kalite-kutu]')!;
    expect(kutu.tagName).toBe('DIV');
    expect(kutu.querySelector('.kk-baslik')!.textContent!.trim()).toBe('KALITE_KONTROL.KART_BEKLIYOR');
    expect(kutu.querySelector('[data-kalite-madde]')).toBeNull();
    kutu.click();
    expect(gridApi.sandikKaliteKontrol).not.toHaveBeenCalled();
  });

  it('vurgu yalnız yazabilen kullanıcıda ve Grid\'in kapattığı onay bekleyen sandıkta', () => {
    const { dugme } = kur();
    expect(['1', '2', '3'].map(no => dugme(no)!.classList.contains('is-vurgulu'))).toEqual([true, false, false]);
  });

  it('yazma izni yoksa düğme aynı görünür ve açılır (okuma); vurgu yok', () => {
    const { dugme } = kur({ yazabilir: false });
    expect(dugme('1')!.disabled).toBeFalse();
    expect(dugme('1')!.classList.contains('is-vurgulu')).toBeFalse();
  });

  it('tipin Grid R\'si yoksa (bağlam yok) düğme yok; kutu düz bilgi olarak kalır', () => {
    const { kart, dugme } = kur({ baglam: null });
    expect(dugme('1')).toBeNull();
    expect(kart('1').querySelector('[data-kalite-kutu]')!.tagName).toBe('DIV');
    expect(kart('1').querySelector('[data-kalite-madde]')).not.toBeNull();
    expect(kart('3').querySelector('[data-kalite-kutu][data-kalite-onayli]')).withContext('onaylı herkese').not.toBeNull();
  });

  it('düğme pencereyi Grid uçlarıyla açar; karta tıklama tetiklenmez; güncelleme bildirilir, Kapat kapatır', () => {
    const { fixture, kok, dugme } = kur();
    const secilen: string[] = [];
    const guncellenen: KaliteKontrolSonucu[] = [];
    fixture.componentInstance.sandikSecildi.subscribe(no => secilen.push(no));
    fixture.componentInstance.kaliteGuncellendi.subscribe(s => guncellenen.push(s));

    dugme('1')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(secilen).withContext('Enter karta düşmez').toEqual([]);
    dugme('1')!.click();
    fixture.detectChanges();
    const pencere = fixture.debugElement.query(By.directive(SandikKaliteKontrolPenceresiComponent));
    expect(pencere).not.toBeNull();
    expect(secilen).toEqual([]);
    expect(gridApi.sandikKaliteKontrol).toHaveBeenCalledOnceWith(7, 40);
    const p = pencere.componentInstance as SandikKaliteKontrolPenceresiComponent;
    expect(p.kaliteYazabilir()).toBeTrue();

    p.guncellendi.emit({ sandikId: 40, onaylandi: true, kontrol: null });
    expect(guncellenen).toEqual([{ sandikId: 40, onaylandi: true, kontrol: null }]);

    kok.querySelector<HTMLButtonElement>('.kk-kapat')!.click();
    fixture.detectChanges();
    expect(kok.querySelector('app-sandik-kalite-kontrol-penceresi')).toBeNull();
  });

  it('Grid\'in kapatmadığı sandıkta pencere salt okunur ve nedeni yazar', () => {
    const { fixture, kok, dugme } = kur();
    dugme('2')!.click();
    fixture.detectChanges();
    const p = fixture.debugElement.query(By.directive(SandikKaliteKontrolPenceresiComponent))
      .componentInstance as SandikKaliteKontrolPenceresiComponent;
    expect(p.kaliteYazabilir()).toBeFalse();
    expect(kok.querySelector('.kk-neden')!.textContent).toContain('KALITE_KONTROL.NEDEN_GRID_KAPATMADI');
  });

  it('sevkli (kilitli) sandığın penceresi kilitli açılır', () => {
    const { fixture, dugme } = kur();
    dugme('3')!.click();
    fixture.detectChanges();
    const p = fixture.debugElement.query(By.directive(SandikKaliteKontrolPenceresiComponent))
      .componentInstance as SandikKaliteKontrolPenceresiComponent;
    expect(p.kilitli()).toBeTrue();
    expect(p.durumEtiketi()).toBe('GRID_SANDIK_KAPANIS.DURUM_SEVK_EDILDI');
  });
});
