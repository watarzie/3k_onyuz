import {
  SandikKaliteKontrolDto, sandikKaliteMaddeOzeti, sandikKaliteMaddeSatirlari,
} from './sandik-kalite-kontrol.model';

describe('sandikKaliteMaddeOzeti', () => {
  const sablon = { uygun: 'Uygun {n}/{toplam}', uygunsuz: '{n} madde uygun değil' };

  it('"Uygun x/N"; uygunsuz madde yoksa ikinci parça yok', () => {
    expect(sandikKaliteMaddeOzeti({ uygunSayisi: 3, uygunsuzSayisi: 0, toplamMadde: 5 }, sablon)).toEqual({
      uygun: 'Uygun 3/5', uygunsuz: null, metin: 'Uygun 3/5',
    });
  });

  it('uygunsuz madde varsa iki parça ayıraçla birleşir', () => {
    expect(sandikKaliteMaddeOzeti({ uygunSayisi: 4, uygunsuzSayisi: 1, toplamMadde: 5 }, sablon)).toEqual({
      uygun: 'Uygun 4/5', uygunsuz: '1 madde uygun değil', metin: 'Uygun 4/5 · 1 madde uygun değil',
    });
  });

  it('ayıraç ve şablon verilebilir (ekran okuyucu cümlesi)', () => {
    const ozet = sandikKaliteMaddeOzeti(
      { uygunSayisi: 2, uygunsuzSayisi: 2, toplamMadde: 6 },
      { uygun: 'Kalite kontrol: {n}/{toplam} madde uygun', uygunsuz: '{n} madde uygun değil' },
      '. ',
    );
    expect(ozet.metin).toBe('Kalite kontrol: 2/6 madde uygun. 2 madde uygun değil');
  });
});

describe('sandikKaliteMaddeSatirlari: eksik alanlar', () => {
  it('sonuç ve sayı alanı gelmezse madde "kontrol edilmedi" sayılır (silgi açılmaz, Uygun seçilebilir)', () => {
    // Eski sunucu sürümü sonuc/uygunSayisi alanlarını göndermez; tanımsız değer null gibi ele alınır.
    const kontrol = {
      toplamMadde: 2,
      maddeler: [
        { tanimId: 1, sira: 1, baslik: 'A', aciklama: null, uygunsuzlukAciklamasi: null, isaretleyenAdi: null, isaretTarihi: null },
        { tanimId: 2, sira: 2, baslik: 'B', aciklama: null, uygunsuzlukAciklamasi: null, isaretleyenAdi: null, isaretTarihi: null },
      ],
    } as unknown as Pick<SandikKaliteKontrolDto, 'uygunSayisi' | 'toplamMadde' | 'maddeler'>;
    const satirlar = sandikKaliteMaddeSatirlari(kontrol, { sandikKapandi: false, yeniIsaretKapali: false, bekleyen: null });
    expect(satirlar.map((s) => s.sonuc)).toEqual([null, null]);
    expect(satirlar.map((s) => s.isaretBilgisi)).toEqual([null, null]);
    expect(satirlar.map((s) => s.uygunKilidi)).toEqual([null, null]);
  });
});
