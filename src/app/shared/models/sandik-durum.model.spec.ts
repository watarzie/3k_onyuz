import { SandikDurum, SandikKaliteDurumu } from '../../core/constants/enums';
import {
  sandikEksikMetni, sandikEksikSayilari, sandikKaliteOnayiBekliyorMu, sandikOlcuMetni, sandikTarihMetni,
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
