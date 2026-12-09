import {
  ProjeMuduruDoldurmaDurumu,
  ProjeMuduruDoldurmaKaynagi,
  ProjeMuduruDoldurmaOzeti,
  ProjeMuduruEslesmeTuru,
} from '../../../shared/models';
import {
  DOLDURMA_DURUMLARI,
  doldurmaDurumAnahtari,
  doldurmaEslesmeAnahtari,
  doldurmaKaynakAnahtari,
  doldurmaSatirGorunumu,
  doldurmaTonu,
  ozettekiSayi,
} from './gecmis-doldurma-etiketleri';

describe('gecmis-doldurma-etiketleri', () => {
  const ozet: ProjeMuduruDoldurmaOzeti = {
    toplamProje: 36, atanacak: 1, zatenAtanmis: 2, dosyaYok: 3, satirYok: 4, okunamadi: 5, sahaKaynagiYok: 6,
    kullaniciBulunamadi: 7, birdenCokKullanici: 8,
  };

  it('sekiz durumun hepsi süzgeçte ve özette karşılığıyla yer alır', () => {
    expect([...DOLDURMA_DURUMLARI].sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    // Özet sayıları durum sayısına göre kuruldu: her durum kendi alanını okur.
    for (const d of DOLDURMA_DURUMLARI) {
      expect(ozettekiSayi(ozet, d)).toBe(d);
    }
  });

  it('durum, kaynak ve eşleşme sayısı çeviri anahtarına çevrilir; bilinmeyen sayı enum adı göstermez', () => {
    expect(doldurmaDurumAnahtari(ProjeMuduruDoldurmaDurumu.KullaniciBulunamadi)).toBe('PROJE_MUDURU.DOLDUR.DURUM_7');
    expect(doldurmaDurumAnahtari(ProjeMuduruDoldurmaDurumu.BirdenCokKullanici)).toBe('PROJE_MUDURU.DOLDUR.DURUM_8');
    expect(doldurmaDurumAnahtari(9)).toBe('PROJE_MUDURU.DOLDUR.DURUM_BILINMIYOR');
    expect(doldurmaKaynakAnahtari(ProjeMuduruDoldurmaKaynagi.HamMetin)).toBe('PROJE_MUDURU.DOLDUR.KAYNAK_3');
    expect(doldurmaKaynakAnahtari(null)).toBeNull();
    expect(doldurmaEslesmeAnahtari(ProjeMuduruEslesmeTuru.HatirlananYazilis)).toBe('PROJE_MUDURU.DOLDUR.ESLESME_2');
    expect(doldurmaEslesmeAnahtari(null)).toBeNull();
    expect(doldurmaEslesmeAnahtari(4 as ProjeMuduruEslesmeTuru)).toBeNull();
  });

  it('eşleşmeyen durumlar uyarı/tehlike tonundadır; satır görünümü anahtarları hazır taşır', () => {
    expect(doldurmaTonu(ProjeMuduruDoldurmaDurumu.KullaniciBulunamadi)).toBe('warning');
    expect(doldurmaTonu(ProjeMuduruDoldurmaDurumu.BirdenCokKullanici)).toBe('danger');
    expect(doldurmaTonu(42)).toBe('muted');
    const g = doldurmaSatirGorunumu({
      projeId: 1, projeNo: 'PRJ-1', projeTipiId: 3, durum: ProjeMuduruDoldurmaDurumu.Atanacak,
      kaynak: ProjeMuduruDoldurmaKaynagi.Revizyon, okunanAd: 'Deniz Örnek', kullaniciId: 4,
      kullaniciAdSoyad: 'Deniz Örnek', eslesme: ProjeMuduruEslesmeTuru.AdSoyad,
    });
    expect(g.durumAnahtari).toBe('PROJE_MUDURU.DOLDUR.DURUM_1');
    expect(g.kaynakAnahtari).toBe('PROJE_MUDURU.DOLDUR.KAYNAK_2');
    expect(g.eslesmeAnahtari).toBe('PROJE_MUDURU.DOLDUR.ESLESME_1');
    expect(g.tipAnahtari).toBe('PROJE_MUDURU.DOLDUR.TIP_3');
    expect(g.ton).toBe('primary');
  });
});
