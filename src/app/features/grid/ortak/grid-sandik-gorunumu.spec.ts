import { convertToParamMap } from '@angular/router';
import { GridDurum, GridSevkDurum, SandikDurum } from '../../../core/constants/enums';
import { GridSandikKapanisDurumuDto, GridUrunDto, SandikDto } from '../../../shared/models/index';
import {
  gridGorunumuCoz, gridSandikKartlari, sandikKartlariniSuz, sandikNoKarsilastir,
} from './grid-sandik-gorunumu';

/** Sentetik Grid satırı; yalnız gruplamanın okuduğu alanlar doludur. */
function satir(sandikNo: string, gridDurumuId: number, degerler: Partial<GridUrunDto> = {}): GridUrunDto {
  return {
    cekiSatiriId: 1, sandikNo, gridDurumuId, gridDurumuMetni: `D${gridDurumuId}`,
    gridSevkDurumuId: GridSevkDurum.Bekliyor, ...degerler,
  } as GridUrunDto;
}

function sandik(id: number, sandikNo: string, degerler: Partial<SandikDto> = {}): SandikDto {
  return { id, sandikNo, durumId: SandikDurum.Hazirlaniyor, durumMetni: 'Hazırlanıyor', kaliteOnayliMi: false, ...degerler } as SandikDto;
}

describe('Grid sandık görünümü yardımcıları', () => {
  describe('gridGorunumuCoz', () => {
    it('parametre yoksa seçim paneli (null)', () => {
      expect(gridGorunumuCoz(convertToParamMap({}))).toBeNull();
    });

    it('geçerli gorunum parametresi önceliklidir', () => {
      expect(gridGorunumuCoz(convertToParamMap({ gorunum: 'sandik', focusCekiSatiriId: '5' }))).toBe('sandik');
      expect(gridGorunumuCoz(convertToParamMap({ gorunum: 'liste' }))).toBe('liste');
    });

    it('odak satırı (iş listesi / Grid Sahası bağlantısı) ya da sandık süzgeci Liste açar', () => {
      expect(gridGorunumuCoz(convertToParamMap({ focusCekiSatiriId: '42' }))).toBe('liste');
      expect(gridGorunumuCoz(convertToParamMap({ sandik: '4' }))).toBe('liste');
    });

    it('geçersiz değerler panele düşer', () => {
      expect(gridGorunumuCoz(convertToParamMap({ gorunum: 'kart', focusCekiSatiriId: 'abc', sandik: ' ' }))).toBeNull();
      expect(gridGorunumuCoz(convertToParamMap({ focusCekiSatiriId: '0' }))).toBeNull();
    });
  });

  it('sandık numaraları doğal sıradadır', () => {
    expect(['10', '2', 'A1', '1'].sort(sandikNoKarsilastir)).toEqual(['1', 'A1', '2', '10']);
  });

  describe('gridSandikKartlari', () => {
    it('satırlar sandık numarasına göre gruplanır; dağılım satır adedidir ve Grid Kapandı önce gelir', () => {
      const kartlar = gridSandikKartlari(
        [sandik(30, '4')],
        [
          satir('4', GridDurum.GridKapandi), satir('4', GridDurum.TamGeldi),
          satir(' 4 ', GridDurum.GridKapandi, { gridSevkDurumuId: GridSevkDurum.SevkEdildi }),
        ],
        null,
      );
      expect(kartlar.length).toBe(1);
      const kart = kartlar[0];
      expect(kart.satirSayisi).toBe(3);
      expect(kart.gridKapananSayisi).toBe(2);
      expect(kart.sevkteSatirSayisi).toBe(1);
      expect(kart.dagilim.map(d => [d.durumId, d.sayi])).toEqual([[GridDurum.GridKapandi, 2], [GridDurum.TamGeldi, 1]]);
      expect(kart.dagilimOzeti).toBe('Grid Kapandı 2 · Tam Geldi 1');
    });

    it('bölünmüş ürün iki kartta sayılır; kart satırlarının toplamı liste satır sayısıdır', () => {
      const urunler = [
        satir('1', GridDurum.GridKapandi, { cekiSatiriId: 7, sandikIcerikId: 71 }),
        satir('2', GridDurum.GridKapandi, { cekiSatiriId: 7, sandikIcerikId: 72 }),
        satir('2', GridDurum.Gelmedi, { cekiSatiriId: 8 }),
        satir('99', GridDurum.Iptal, { cekiSatiriId: 9 }),
        satir('', GridDurum.Bekliyor, { cekiSatiriId: 10 }),
      ];
      const kartlar = gridSandikKartlari([sandik(1, '1'), sandik(2, '2'), sandik(3, '3')], urunler, null);
      expect(kartlar.map(k => [k.tur, k.sandikNo, k.satirSayisi])).toEqual([
        ['kayitli', '1', 1], ['kayitli', '2', 2], ['kayitli', '3', 0], ['kayitsiz', '99', 1], ['numarasiz', '', 1],
      ]);
      expect(kartlar.reduce((t, k) => t + k.satirSayisi, 0)).toBe(urunler.length);
    });

    it('kayıtsız ve numarasız kartlar kapatılamaz ve şeritsiz tondadır', () => {
      const kartlar = gridSandikKartlari([], [satir('5', GridDurum.GridKapandi), satir('', GridDurum.GridKapandi)], [
        { sandikId: 50, sandikNo: '6', durumId: SandikDurum.Hazirlaniyor, kapatilabilir: true, neden: null },
      ]);
      const kayitsiz = kartlar.filter(k => k.tur !== 'kayitli');
      expect(kayitsiz.length).toBe(2);
      expect(kayitsiz.every(k => !k.kapatilabilir && k.ton === 'kayitsiz' && k.sandikId === null)).toBeTrue();
    });

    it('kapanış kararı sandık kimliğiyle eşlenir; neden kartın modelinde taşınmaz', () => {
      const kapanislar: GridSandikKapanisDurumuDto[] = [
        { sandikId: 1, sandikNo: '1', durumId: SandikDurum.Hazirlaniyor, kapatilabilir: true, neden: null },
        { sandikId: 2, sandikNo: '2', durumId: SandikDurum.Hazirlaniyor, kapatilabilir: false, neden: ' 2 ürün Grid Kapandı değil. ' },
        { sandikId: 3, sandikNo: '3', durumId: SandikDurum.Hazir, kapatilabilir: false, neden: 'Sandık zaten kapalı.' },
      ];
      const kartlar = gridSandikKartlari(
        [sandik(1, '1'), sandik(2, '2'), sandik(3, '3', { durumId: SandikDurum.Hazir, durumMetni: 'Kapandı' })],
        [satir('1', GridDurum.GridKapandi), satir('2', GridDurum.Gelmedi), satir('3', GridDurum.TamGeldi)],
        kapanislar,
      );
      expect(kartlar.map(k => [k.kapatilabilir, k.kapanisKarari, k.kapatmaAdayi, k.ton])).toEqual([
        [true, 'uygun', true, 'hazirlaniyor'],
        [false, 'engel', true, 'hazirlaniyor'],
        [false, 'engel', false, 'kapali'],
      ]);
      expect(kartlar.some(k => 'kapanisNedeni' in k)).toBeFalse();
    });

    it('Kapat adayı: Grid satırı olan açık (boş/hazırlanıyor) kayıtlı sandık', () => {
      const kartlar = gridSandikKartlari([
        sandik(1, '1'),
        sandik(2, '2', { durumId: SandikDurum.Bos }),
        sandik(3, '3'),
        sandik(4, '4', { durumId: SandikDurum.Sevkedildi }),
        sandik(5, '5', { sahayaAktarildiMi: true }),
      ], [
        satir('1', GridDurum.GridKapandi), satir('2', GridDurum.Gelmedi), satir('4', GridDurum.GridKapandi),
        satir('5', GridDurum.GridKapandi), satir('9', GridDurum.GridKapandi),
      ], null);
      expect(kartlar.map(k => [k.sandikNo, k.kapatmaAdayi])).toEqual([
        ['1', true], ['2', true], ['3', false], ['4', false], ['5', false], ['9', false],
      ]);
    });

    it('kapanma zamanı ve eksik sayıları sandık kaydından gelir; kayıtsız kartta ve kapanış yanıtında yoktur', () => {
      const kapanislar: GridSandikKapanisDurumuDto[] = [
        { sandikId: 8, sandikNo: '8', durumId: SandikDurum.Hazirlaniyor, kapatilabilir: true, neden: null },
      ];
      const kartlar = gridSandikKartlari([
        sandik(1, '1', {
          durumId: SandikDurum.Hazir, kapanmaTarihi: '2026-12-01T09:15:00', eksikUrunSayisi: 2, eksikAdet: 3.5,
        }),
        sandik(2, '2', { eksikUrunSayisi: 0, eksikAdet: 0 }),
      ], [satir('1', GridDurum.GridKapandi), satir('9', GridDurum.Gelmedi)], kapanislar);
      expect(kartlar.map(k => [k.sandikNo, k.kapanmaTarihi, k.eksik])).toEqual([
        ['1', '2026-12-01T09:15:00', { urun: 2, adet: 3.5 }],
        ['2', null, null],
        ['8', null, null],
        ['9', null, null],
      ]);
    });

    it('karar yokken (izin yok / gelmedi) hiçbir kart kapatılabilir değildir ve karar null kalır', () => {
      const kartlar = gridSandikKartlari([sandik(1, '1')], [satir('1', GridDurum.GridKapandi)], null);
      expect(kartlar[0].kapatilabilir).toBeFalse();
      expect(kartlar[0].kapanisKarari).toBeNull();
      expect(kartlar[0].kapatmaAdayi).toBeTrue();
    });

    it('3K durumu, saha durumları, kalite ve ad sandık kaydından gelir', () => {
      const kartlar = gridSandikKartlari([
        sandik(1, '1', {
          ad: ' Pano ', kaliteOnayliMi: true, durumId: SandikDurum.Hazir, kaliteOnaylayanAdi: 'Ayşe K.',
        }),
        sandik(2, '2', { durumId: SandikDurum.Sevkedildi }),
        sandik(3, '3', { sahayaAktarildiMi: true }),
        sandik(4, '4', { sahaUzerindenSevkEdildiMi: true, sahayaAktarildiMi: true }),
        sandik(5, '5', { durumId: SandikDurum.Bos }),
      ], [], null);
      expect(kartlar.map(k => [k.ton, k.durumAnahtari])).toEqual([
        ['kapali', 'GRID_SANDIK_KAPANIS.DURUM_KAPANDI'],
        ['sevk', 'GRID_SANDIK_KAPANIS.DURUM_SEVK_EDILDI'],
        ['saha', 'GRID_GORUNUM.DURUM_SAHAYA_AKTARILDI'],
        ['sevk', 'GRID_GORUNUM.DURUM_SAHA_SEVK'],
        ['bos', 'GRID_SANDIK_KAPANIS.DURUM_BOS'],
      ]);
      expect(kartlar[0].ad).toBe('Pano');
      expect(kartlar[0].kaliteOnayli).toBeTrue();
      expect(kartlar[0].kaliteEtiketi).toBe('Kalite onayı: Ayşe K.');
      expect(kartlar[1].kaliteEtiketi).toBeNull();
    });

    it('sandık listesi yoksa kapanış yanıtındaki sandıklar kart olur', () => {
      const kartlar = gridSandikKartlari([], [satir('7', GridDurum.GridKapandi)], [
        { sandikId: 70, sandikNo: '7', durumId: SandikDurum.Hazirlaniyor, kapatilabilir: true, neden: null },
      ]);
      expect(kartlar.map(k => [k.tur, k.sandikId, k.satirSayisi, k.kapatilabilir])).toEqual([['kayitli', 70, 1, true]]);
    });

    it('tanımsız Grid durumu gri dilim olarak sonda yer alır', () => {
      const kartlar = gridSandikKartlari([sandik(1, '1')], [
        satir('1', GridDurum.Bekliyor, { gridDurumuMetni: 'Bekliyor' }), satir('1', GridDurum.TamGeldi),
      ], null);
      expect(kartlar[0].dagilim.map(d => d.etiket)).toEqual(['Tam Geldi', 'Bekliyor']);
    });
  });

  it('süzgeç ve arama kartları süzer', () => {
    const kartlar = gridSandikKartlari([
      sandik(1, '1', { ad: 'Pano' }),
      sandik(2, '2', { durumId: SandikDurum.Hazir }),
      sandik(3, '3', { durumId: SandikDurum.Sevkedildi }),
    ], [], [{ sandikId: 1, sandikNo: '1', durumId: SandikDurum.Hazirlaniyor, kapatilabilir: true, neden: null }]);
    expect(sandikKartlariniSuz(kartlar, 'acik', '').map(k => k.sandikNo)).toEqual(['1']);
    expect(sandikKartlariniSuz(kartlar, 'kapali', '').map(k => k.sandikNo)).toEqual(['2']);
    expect(sandikKartlariniSuz(kartlar, 'sevk', '').map(k => k.sandikNo)).toEqual(['3']);
    expect(sandikKartlariniSuz(kartlar, 'kapatilabilir', '').map(k => k.sandikNo)).toEqual(['1']);
    expect(sandikKartlariniSuz(kartlar, '', 'pan').map(k => k.sandikNo)).toEqual(['1']);
    expect(sandikKartlariniSuz(kartlar, '', '3').map(k => k.sandikNo)).toEqual(['3']);
  });
});
