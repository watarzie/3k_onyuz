import { sandikKaliteMaddeOzeti } from './sandik-kalite-kontrol.model';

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
