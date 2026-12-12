import {
  degisimHesapla,
  doldur,
  egilimYolu,
  goreliZaman,
  hazirlikTonu,
  hazirlikYuzdesi,
  ilkAd,
  sandikAkisi,
  selamAnahtari,
  sevkZamanlamasi,
  sonHaftalar,
} from './pano-gorunum';

describe('pano-gorunum', () => {
  describe('degisimHesapla', () => {
    it('artışı yüzdeyle verir', () => {
      expect(degisimHesapla(15, 10)).toEqual({ yon: 'artis', yuzde: 50, fark: 5 });
    });

    it('azalışı mutlak yüzdeyle verir', () => {
      expect(degisimHesapla(5, 20)).toEqual({ yon: 'azalis', yuzde: 75, fark: -15 });
    });

    it('önceki dönem sıfırsa yüzde yoktur (sonsuz artış gösterilmez)', () => {
      expect(degisimHesapla(7, 0)).toEqual({ yon: 'artis', yuzde: null, fark: 7 });
    });

    it('eşitse sabittir', () => {
      expect(degisimHesapla(0, 0).yon).toBe('sabit');
      expect(degisimHesapla(4, 4)).toEqual({ yon: 'sabit', yuzde: 0, fark: 0 });
    });
  });

  it('selamAnahtari saat dilimlerini ayırır', () => {
    expect(selamAnahtari(4)).toBe('PANO.SELAM.GECE');
    expect(selamAnahtari(5)).toBe('PANO.SELAM.SABAH');
    expect(selamAnahtari(12)).toBe('PANO.SELAM.OGLE');
    expect(selamAnahtari(18)).toBe('PANO.SELAM.AKSAM');
    expect(selamAnahtari(23)).toBe('PANO.SELAM.GECE');
  });

  it('ilkAd yalnız ilk adı döner, boşta boş metin', () => {
    expect(ilkAd('  Ayşe Nur Yılmaz ')).toBe('Ayşe');
    expect(ilkAd(null)).toBe('');
    expect(ilkAd(undefined)).toBe('');
  });

  describe('sevkZamanlamasi', () => {
    it('gecikme gösterilmez: beklenmedik negatif gün bugün sayılır', () => {
      expect(sevkZamanlamasi(-3)).toEqual({ ton: 'warning', anahtar: 'PANO.SEVK.BUGUN', gun: 0 });
    });

    it('bugün, yarın ve 3 güne kadar turuncu', () => {
      expect(sevkZamanlamasi(0).anahtar).toBe('PANO.SEVK.BUGUN');
      expect(sevkZamanlamasi(1).anahtar).toBe('PANO.SEVK.YARIN');
      expect(sevkZamanlamasi(3)).toEqual({ ton: 'warning', anahtar: 'PANO.SEVK.KALDI', gun: 3 });
    });

    it('4 gün ve sonrası bilgi tonudur', () => {
      expect(sevkZamanlamasi(4).ton).toBe('info');
    });
  });

  describe('hazirlik', () => {
    it('yüzde 0–100 arasında yuvarlanır, sandıksız proje 0', () => {
      expect(hazirlikYuzdesi(1, 3)).toBe(33);
      expect(hazirlikYuzdesi(0, 0)).toBe(0);
      expect(hazirlikYuzdesi(5, 4)).toBe(100);
    });

    it('az hazır turuncu, arası mavi, tam hazır yeşil; kırmızı yoktur', () => {
      expect(hazirlikTonu(40)).toBe('warning');
      expect(hazirlikTonu(85)).toBe('info');
      expect(hazirlikTonu(100)).toBe('success');
    });
  });

  describe('goreliZaman', () => {
    const simdi = new Date(2026, 11, 12, 10, 0, 0);

    it('bir dakikadan yakın ve gelecek tarih "az önce"', () => {
      expect(goreliZaman(new Date(2026, 11, 12, 9, 59, 30), simdi).anahtar).toBe('PANO.ZAMAN.AZ_ONCE');
      expect(goreliZaman(new Date(2026, 11, 12, 11, 0, 0), simdi).anahtar).toBe('PANO.ZAMAN.AZ_ONCE');
    });

    it('dakika, saat ve gün kademeleri', () => {
      expect(goreliZaman(new Date(2026, 11, 12, 9, 15), simdi)).toEqual({ anahtar: 'PANO.ZAMAN.DAKIKA', sayi: 45 });
      expect(goreliZaman(new Date(2026, 11, 12, 6, 0), simdi)).toEqual({ anahtar: 'PANO.ZAMAN.SAAT', sayi: 4 });
      expect(goreliZaman(new Date(2026, 11, 9, 10, 0), simdi)).toEqual({ anahtar: 'PANO.ZAMAN.GUN', sayi: 3 });
    });
  });

  describe('egilimYolu', () => {
    it('iki değerden azsa boş döner', () => {
      expect(egilimYolu([5], 100, 40)).toEqual({ cizgi: '', alan: '' });
    });

    it('eşit değerler ortada düz çizgidir', () => {
      expect(egilimYolu([3, 3, 3], 100, 40).cizgi).toBe('M0,20 L50,20 L100,20');
    });

    it('en küçük alta, en büyük üste ölçeklenir ve alan kapanır', () => {
      const yol = egilimYolu([0, 10], 100, 40);
      expect(yol.cizgi).toBe('M0,38 L100,2');
      expect(yol.alan).toBe('M0,38 L100,2 L100,40 L0,40 Z');
    });
  });

  it('sandikAkisi durum sırasıyla kademe ve pay verir', () => {
    const akis = sandikAkisi([
      { durumId: 4, durumMetni: 'Sevk Edildi', sandikSayisi: 1 },
      { durumId: 1, durumMetni: 'Boş', sandikSayisi: 1 },
      { durumId: 3, durumMetni: 'Kapandı', sandikSayisi: 2 },
      { durumId: 2, durumMetni: 'Hazırlanıyor', sandikSayisi: 0 },
    ]);
    expect(akis.map((a) => a.durumId)).toEqual([1, 2, 3, 4]);
    expect(akis.map((a) => a.kademe)).toEqual([1, 2, 3, 4]);
    expect(akis.map((a) => a.pay)).toEqual([25, 0, 50, 25]);
  });

  it('sandikAkisi boş toplamda payları sıfır verir', () => {
    expect(sandikAkisi([{ durumId: 1, durumMetni: 'Boş', sandikSayisi: 0 }])[0].pay).toBe(0);
  });

  it('sonHaftalar son N haftanın seçilen alanını verir', () => {
    const egilim = Array.from({ length: 12 }, (_, i) => ({
      haftaBaslangici: `2026-09-${String(i + 1).padStart(2, '0')}T00:00:00`,
      kapananSandik: i,
      sevkEdilenSandik: i * 2,
    }));
    expect(sonHaftalar(egilim, 'kapananSandik', 3)).toEqual([9, 10, 11]);
    expect(sonHaftalar(egilim, 'sevkEdilenSandik', 2)).toEqual([20, 22]);
  });

  it('doldur ilk yer tutucuyu doldurur (iki kez çağrı iki değeri yazar)', () => {
    expect(doldur(doldur('{n} / {n} proje', 5), 12)).toBe('5 / 12 proje');
  });
});
