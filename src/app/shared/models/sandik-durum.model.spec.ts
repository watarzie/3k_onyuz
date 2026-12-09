import { SandikDurum, SandikKaliteDurumu } from '../../core/constants/enums';
import {
  sandikEksikMetni, sandikEksikSayilari, sandikKaliteKutusu, sandikKaliteKutusuMetinleri, sandikKaliteOnayiBekliyorMu,
  sandikOlcuMetni, sandikTarihMetni,
} from './sandik-durum.model';

describe('Sandık kapanma tarihi ve eksik uyarısı metinleri', () => {
  it('sunucunun saat dilimsiz zamanını gün.ay.yıl saat:dakika yazar; boş veya bozuksa null', () => {
    expect(sandikTarihMetni('2026-10-24T14:32:09')).toBe('24.10.2026 14:32');
    expect(sandikTarihMetni('2026-01-05T08:03:00')).toBe('05.01.2026 08:03');
    expect(sandikTarihMetni(null)).toBeNull();
    expect(sandikTarihMetni(undefined)).toBeNull();
    expect(sandikTarihMetni('tarih değil')).toBeNull();
  });

  it('eksik yoksa uyarı yoktur; varsa ürün ve adet sayısını Türkçe biçimle yazar', () => {
    expect(sandikEksikMetni({})).toBeNull();
    expect(sandikEksikMetni({ eksikUrunSayisi: 0, eksikAdet: 0 })).toBeNull();
    expect(sandikEksikMetni({ eksikUrunSayisi: 2, eksikAdet: 5 })).toBe('Eksik: 2 ürün / 5 adet');
    expect(sandikEksikMetni({ eksikUrunSayisi: 1, eksikAdet: 2.5 })).toBe('Eksik: 1 ürün / 2,5 adet');
  });

  it('eksik sayıları tek kaynaktan; pencere aynı sayıları seçili dilin şablonu ve sayı biçimiyle yazar', () => {
    expect(sandikEksikSayilari({})).toBeNull();
    expect(sandikEksikSayilari({ eksikUrunSayisi: 0, eksikAdet: 3 })).toBeNull();
    expect(sandikEksikSayilari({ eksikUrunSayisi: 2 })).toEqual({ urun: 2, adet: 0 });
    expect(sandikEksikSayilari({ eksikUrunSayisi: 1, eksikAdet: 1234.5 })).toEqual({ urun: 1, adet: 1234.5 });

    const en = { sablon: 'Missing: {urun} products / {adet} pcs', yerel: 'en-US' };
    expect(sandikEksikMetni({ eksikUrunSayisi: 1, eksikAdet: 1234.5 }, en)).toBe('Missing: 1 products / 1,234.5 pcs');
    expect(sandikEksikMetni({ eksikUrunSayisi: 0, eksikAdet: 2 }, en)).toBeNull();
  });
});

describe('sandikKaliteOnayiBekliyorMu', () => {
  it('kapalı ve onaysız sandık bekler; Düzeltme Bekliyor (uygunsuz maddeli) sandık da bekleyendir', () => {
    expect(sandikKaliteOnayiBekliyorMu({ durumId: SandikDurum.Hazir, kaliteOnayliMi: false })).toBeTrue();
    const duzeltme = {
      durumId: SandikDurum.Hazir, kaliteOnayliMi: false,
      kaliteDurumu: SandikKaliteDurumu.DuzeltmeBekliyor, kaliteUygunsuzSayisi: 1,
    };
    expect(sandikKaliteOnayiBekliyorMu(duzeltme)).toBeTrue();
  });

  it('onaylı, açık ya da sevk edilmiş sandık beklemez', () => {
    expect(sandikKaliteOnayiBekliyorMu({ durumId: SandikDurum.Hazir, kaliteOnayliMi: true })).toBeFalse();
    expect(sandikKaliteOnayiBekliyorMu({ durumId: SandikDurum.Hazirlaniyor, kaliteOnayliMi: false })).toBeFalse();
    expect(sandikKaliteOnayiBekliyorMu({ durumId: SandikDurum.Sevkedildi, kaliteOnayliMi: false })).toBeFalse();
  });
});

describe('Sandık ölçü metni', () => {
  it('boy × en × yükseklik mm yazar; binlik ayırıcı kullanmaz, ondalık virgüldür', () => {
    expect(sandikOlcuMetni({ boy: 1400, en: 1200, yukseklik: 900 })).toBe('1400 × 1200 × 900 mm');
    expect(sandikOlcuMetni({ boy: 1200.5, en: 800, yukseklik: 650.25 })).toBe('1200,5 × 800 × 650,25 mm');
  });

  it('eksik boyut tire; hiç ölçü yoksa null', () => {
    expect(sandikOlcuMetni({ boy: 1400, en: null, yukseklik: 0 })).toBe('1400 × — × — mm');
    expect(sandikOlcuMetni({})).toBeNull();
    expect(sandikOlcuMetni({ boy: 0, en: undefined, yukseklik: null })).toBeNull();
  });
});

describe('Sandık kartı kalite kutusu', () => {
  const M = {
    onayli: 'Kontrol edildi', bekliyor: 'Kalite kontrol bekliyor', madde: '{n}/{toplam} madde uygun',
    maddeIpucu: 'Kalite kontrol: {n}/{toplam} madde uygun', duzeltme: 'Düzeltme bekliyor',
    duzeltmeIpucu: 'Kalite kontrol: {n} madde uygun değil; sandık düzeltme bekliyor', dugmeIpucu: 'Pencere',
  };

  it('metinler KALITE_KONTROL anahtarlarından gelir', () => {
    expect(sandikKaliteKutusuMetinleri(a => a)).toEqual({
      onayli: 'KALITE_KONTROL.KART_KONTROL_EDILDI', bekliyor: 'KALITE_KONTROL.KART_BEKLIYOR',
      madde: 'KALITE_KONTROL.KART_MADDE', maddeIpucu: 'KALITE_KONTROL.KART_ROZETI',
      duzeltme: 'KALITE_KONTROL.KART_DUZELTME', duzeltmeIpucu: 'KALITE_KONTROL.KART_DUZELTME_IPUCU',
      dugmeIpucu: 'KALITE_KONTROL.DUGME_IPUCU',
    });
  });

  it('onaylı sandıkta "Kontrol edildi" herkese; ipucu onaylayan ve tarih, düğmede pencere ipucu eklenir', () => {
    const s = {
      kaliteOnayliMi: true, kaliteOnaylayanAdi: 'Ayşe', kaliteOnayTarihi: '2026-11-20T09:15:00',
      kaliteMaddeSayisi: 5, kaliteMaddeToplam: 5,
    };
    expect(sandikKaliteKutusu(s, false, M)).toEqual({
      onayli: true, dugme: false, baslik: 'Kontrol edildi', madde: null, duzeltme: null,
      ipucu: 'Kalite onayı: Ayşe · 20.11.2026 09:15',
    });
    expect(sandikKaliteKutusu(s, true, M)!.ipucu).toBe('Kalite onayı: Ayşe · 20.11.2026 09:15 · Pencere');
  });

  it('onaysız sandıkta yalnız düğmede ya da madde sonucu varken; ikinci satır sayı ve düzeltme', () => {
    expect(sandikKaliteKutusu({ kaliteOnayliMi: false }, false, M)).toBeNull();
    // Grid kartı (herZaman): açık sandıkta düğme ve madde yokken de "bekliyor" düz bilgi olarak görünür.
    expect(sandikKaliteKutusu({ kaliteOnayliMi: false }, false, M, { herZaman: true })).toEqual(jasmine.objectContaining({
      onayli: false, dugme: false, baslik: M.bekliyor, madde: null, duzeltme: null,
    }));
    // Sevk edilmiş sandıkta "bekliyor" hiç görünmez (düğme, madde ya da herZaman olsa da); onaylı görünür.
    const maddeli = { kaliteOnayliMi: false, kaliteMaddeSayisi: 2, kaliteMaddeToplam: 5, kaliteUygunsuzSayisi: 1 };
    expect(sandikKaliteKutusu(maddeli, true, M, { herZaman: true, sevkEdildi: true })).toBeNull();
    expect(sandikKaliteKutusu({ kaliteOnayliMi: true }, true, M, { sevkEdildi: true })!.baslik).toBe('Kontrol edildi');
    expect(sandikKaliteKutusu({ kaliteOnayliMi: false, kaliteMaddeSayisi: 2, kaliteMaddeToplam: 0 }, false, M))
      .withContext('toplam bilinmiyor').toBeNull();
    expect(sandikKaliteKutusu({ kaliteOnayliMi: false }, true, M)).toEqual({
      onayli: false, dugme: true, baslik: 'Kalite kontrol bekliyor', madde: null, duzeltme: null, ipucu: 'Pencere',
    });
    expect(sandikKaliteKutusu({ kaliteMaddeSayisi: 2, kaliteMaddeToplam: 5 }, false, M)).toEqual({
      onayli: false, dugme: false, baslik: 'Kalite kontrol bekliyor', madde: '2/5 madde uygun', duzeltme: null,
      ipucu: 'Kalite kontrol: 2/5 madde uygun',
    });
    const duzeltme = sandikKaliteKutusu({
      kaliteMaddeSayisi: 3, kaliteMaddeToplam: 5, kaliteUygunsuzSayisi: 2,
      kaliteDurumu: SandikKaliteDurumu.DuzeltmeBekliyor,
    }, true, M)!;
    expect([duzeltme.madde, duzeltme.duzeltme]).toEqual(['3/5 madde uygun', 'Düzeltme bekliyor']);
    expect(duzeltme.ipucu).toBe(
      'Kalite kontrol: 2 madde uygun değil; sandık düzeltme bekliyor · Kalite kontrol: 3/5 madde uygun · Pencere');
  });
});
