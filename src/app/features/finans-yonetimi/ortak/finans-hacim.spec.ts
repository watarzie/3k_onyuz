import { FinansSandikMalzemesi } from '../../../core/constants/enums';
import {
  FINANS_M3_FIYAT_BASAMAGI,
  finansAhsapUretimden,
  finansHacimBilesik,
  finansHacimGecerli,
  finansM3Bicimi,
  finansM3FiyatBasamagi,
  finansM3Neti,
  finansM3Yuvarla,
  finansOndalikYuvarla,
} from './finans-hacim';

describe('Finans m³ fiyat basamağı yardımcıları', () => {
  it('yarım değerler sıfırdan uzağa yuvarlanır; kayan nokta hatası yarımı kaçırmaz', () => {
    expect(finansM3Yuvarla(0.0005, 3)).toBe(0.001);
    expect(finansM3Yuvarla(1.0005, 3)).toBe(1.001);
    expect(finansM3Yuvarla(2.0005, 3)).toBe(2.001);
    expect(finansM3Yuvarla(11.0815, 3)).toBe(11.082);
    expect(finansM3Yuvarla(-1.0005, 3)).toBe(-1.001);
    expect(finansM3Yuvarla(0.00049, 3)).toBe(0);
    expect(finansM3Yuvarla(11.0812, 3)).toBe(11.081);
    expect(finansOndalikYuvarla(1.005, 2)).toBe(1.01);
    expect(finansOndalikYuvarla(6216.445, 2)).toBe(6216.45);
  });

  it('6 basamakta saklanan m³ aynen kalır; boş değer sıfırdır', () => {
    expect(finansM3Yuvarla(11.0812, 6)).toBe(11.0812);
    expect(finansM3Yuvarla(0.333333, 6)).toBe(0.333333);
    expect(finansM3Yuvarla(null, 3)).toBe(0);
    expect(finansM3Yuvarla(undefined, 6)).toBe(0);
  });

  it('basamak gelmezse veya geçersizse yeni kural (3) kullanılır; biçim basamağa göredir', () => {
    expect(FINANS_M3_FIYAT_BASAMAGI).toBe(3);
    expect(finansM3FiyatBasamagi(6)).toBe(6);
    expect(finansM3FiyatBasamagi(3)).toBe(3);
    expect(finansM3FiyatBasamagi(undefined)).toBe(3);
    expect(finansM3FiyatBasamagi(null)).toBe(3);
    expect(finansM3FiyatBasamagi(2.5)).toBe(3);
    expect(finansM3Bicimi(3)).toBe('1.0-3');
    expect(finansM3Bicimi(6)).toBe('1.0-6');
  });

  it('net: bileşik m³ yuvarlanıp çarpılır; malzemeli fiyatta kontra ve ahşap ayrı yuvarlanır', () => {
    // PA600-27: 11,0812 m³ × 561.
    expect(finansM3Neti(561, null, 11.0812, 0, 3)).toBe(6216.44);
    expect(finansM3Neti(561, null, 11.0812, 0, 6)).toBe(6216.55);
    // Bileşik 0,0002 + 0,0003 = 0,0005 → 0,001 (ayrı ayrı yuvarlansa 0 olurdu).
    expect(finansM3Neti(1000, null, 0.0002, 0.0003, 3)).toBe(1);
    // Malzemeli: kontra 0,0003 → 0, ahşap 0,0002 → 0.
    expect(finansM3Neti(1000, 1000, 0.0002, 0.0003, 3)).toBe(0);
    expect(finansM3Neti(300, 150, 1.2, 0.8, 3)).toBe(420);
    expect(finansM3Neti(1000, 500, 1.0005, 0.0005, 3)).toBe(501.5);
  });
});

describe('Finans ahşap/kontra hacim yardımcıları', () => {
  it('bileşik toplam ahşap ve kontra m³ toplamıdır, boş değer sıfır sayılır', () => {
    expect(finansHacimBilesik(1.2, 0.8)).toBe(2);
    expect(finansHacimBilesik(null, 0.333333)).toBe(0.333333);
    expect(finansHacimBilesik(0.1, 0.2)).toBe(0.3);
  });

  it('negatif değer, iki sıfır ve üst sınır aşımı geçersizdir', () => {
    expect(finansHacimGecerli(1.2, 0.8)).toBeTrue();
    expect(finansHacimGecerli(0, 0.5)).toBeTrue();
    expect(finansHacimGecerli(0, 0)).toBeFalse();
    expect(finansHacimGecerli(-1, 2)).toBeFalse();
    expect(finansHacimGecerli(1_000_000, 0)).toBeFalse();
  });

  it('yalnız ahşap sandıkta ahşap m³ üretimden gelir', () => {
    expect(finansAhsapUretimden(FinansSandikMalzemesi.Ahsap)).toBeTrue();
    expect(finansAhsapUretimden(FinansSandikMalzemesi.Kontra)).toBeFalse();
    expect(finansAhsapUretimden(0)).toBeFalse();
  });
});
