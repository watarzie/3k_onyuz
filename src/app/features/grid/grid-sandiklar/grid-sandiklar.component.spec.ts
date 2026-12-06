import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { GridDurum, GridSevkDurum, SandikDurum } from '../../../core/constants/enums';
import { TranslationService } from '../../../core/services/translation.service';
import { GridSandikKapanisDurumuDto, GridUrunDto, SandikDto } from '../../../shared/models/index';
import { GridSandikKapatIstegi, GridSandiklarComponent } from './grid-sandiklar.component';

function satir(sandikNo: string, gridDurumuId = GridDurum.GridKapandi): GridUrunDto {
  return {
    cekiSatiriId: 1, sandikNo, gridDurumuId, gridDurumuMetni: 'Grid Kapandı', gridSevkDurumuId: GridSevkDurum.Bekliyor,
  } as GridUrunDto;
}

const SANDIKLAR = [
  { id: 30, sandikNo: '4', durumId: SandikDurum.Hazirlaniyor, durumMetni: 'Hazırlanıyor', kaliteOnayliMi: false },
  { id: 31, sandikNo: '5', durumId: SandikDurum.Hazirlaniyor, durumMetni: 'Hazırlanıyor', kaliteOnayliMi: true },
  { id: 32, sandikNo: '6', durumId: SandikDurum.Hazir, durumMetni: 'Kapandı', kaliteOnayliMi: false },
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

  it('izin ve sunucu "kapatılabilir" dediğinde yalnız o kartta "Sandığı kapat" vardır; açık sandıkta neden yazılır', () => {
    const { kart, kok } = kur();
    expect(kok.querySelectorAll('[data-kart-kapat]').length).toBe(1);
    expect(kart('4').querySelector('[data-kart-kapat]')).not.toBeNull();
    expect(kart('5').querySelector('[data-kart-neden]')!.textContent).toContain('1 ürün Grid Kapandı değil.');
    expect(kart('6').querySelector('[data-kart-neden]')).withContext('kapalı sandıkta neden yazılmaz').toBeNull();
    expect(kart('77').querySelector('[data-kart-kapat]')).withContext('kayıtsız kart kapatılamaz').toBeNull();
  });

  it('kapatma izni yoksa düğme ve neden görünmez', () => {
    const { kok } = kur({ kapatabilir: false });
    expect(kok.querySelector('[data-kart-kapat]')).toBeNull();
    expect(kok.querySelector('[data-kart-neden]')).toBeNull();
  });

  it('sunucu kararı yoksa düğme görünmez', () => {
    const { kok } = kur({ kapanislar: null });
    expect(kok.querySelector('[data-kart-kapat]')).toBeNull();
  });

  it('kapat düğmesi istek bildirir, karta tıklama (sandık seçimi) tetiklenmez', () => {
    const { fixture, kart } = kur();
    const kapat: GridSandikKapatIstegi[] = [];
    const secilen: string[] = [];
    fixture.componentInstance.kapat.subscribe(i => kapat.push(i));
    fixture.componentInstance.sandikSecildi.subscribe(n => secilen.push(n));
    kart('4').querySelector<HTMLButtonElement>('[data-kart-kapat]')!.click();
    expect(kapat).toEqual([{ sandikId: 30, sandikNo: '4' }]);
    expect(secilen).toEqual([]);
  });

  it('kapatma sürerken düğmeler pasiftir ve istek bildirilmez', () => {
    const { fixture, kart } = kur();
    fixture.componentRef.setInput('kapatilanSandikId', 30);
    fixture.detectChanges();
    const dugme = kart('4').querySelector<HTMLButtonElement>('[data-kart-kapat]')!;
    expect(dugme.disabled).toBeTrue();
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
