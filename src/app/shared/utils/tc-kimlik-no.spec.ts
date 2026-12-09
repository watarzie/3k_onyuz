import { tcKimlikNoGecerli, tcKimlikNoGirdisi, tcMaskele } from './tc-kimlik-no';

// Bütün numaralar sentetiktir (denetim haneleri kurala göre hesaplanmış sınama değerleri); gerçek kişiye ait değildir.
describe('tcKimlikNoGecerli', () => {
  it('denetim hanelerine uyan 11 haneli numarayı kabul eder', () => {
    // 10000000146: tekler 1+0+0+0+1 = 2, çiftler 0 → 10. hane (2×7 − 0) mod 10 = 4; 11. hane (1+1+4) mod 10 = 6.
    expect(tcKimlikNoGecerli('10000000146')).toBeTrue();
    // 10000000078: tekler 1, çiftler 0 → 10. hane 7; 11. hane (1+7) mod 10 = 8.
    expect(tcKimlikNoGecerli('10000000078')).toBeTrue();
    // 12345678950: tekler 1+3+5+7+9 = 25, çiftler 2+4+6+8 = 20 → (175 − 20) mod 10 = 5; 11. hane (45+5) mod 10 = 0.
    expect(tcKimlikNoGecerli('12345678950')).toBeTrue();
  });

  it('10. hane yanlışsa reddeder', () => {
    expect(tcKimlikNoGecerli('10000000156')).toBeFalse();
    expect(tcKimlikNoGecerli('12345678940')).toBeFalse();
  });

  it('11. hane yanlışsa reddeder', () => {
    expect(tcKimlikNoGecerli('10000000147')).toBeFalse();
    expect(tcKimlikNoGecerli('12345678951')).toBeFalse();
  });

  it('ilk hanesi 0 olan numarayı reddeder', () => {
    expect(tcKimlikNoGecerli('00000000000')).toBeFalse();
    expect(tcKimlikNoGecerli('01234567890')).toBeFalse();
  });

  it('11 rakamdan oluşmayan girdiyi reddeder (kısa, uzun, harfli, boşluklu, boş)', () => {
    for (const deger of ['', '1000000014', '100000001460', '1000000014a', ' 10000000146', '10000000146 ', '1000 000 0146', '１００００００００００']) {
      expect(tcKimlikNoGecerli(deger)).withContext(JSON.stringify(deger)).toBeFalse();
    }
  });

  it('tek haneler × 7 çift hanelerin toplamından küçükse matematiksel mod alınır (sonuç 0–9 arasında kalır)', () => {
    // 19090909018: tekler 1, çiftler 36 → 7 − 36 = −29; mod 10 = 1. 11. hane (1+36+1) mod 10 = 8.
    expect(tcKimlikNoGecerli('19090909018')).toBeTrue();
    expect(tcKimlikNoGecerli('19090909098')).toBeFalse();
  });
});

describe('tcKimlikNoGirdisi', () => {
  it('yalnız rakamları bırakır ve 11 haneyle sınırlar', () => {
    expect(tcKimlikNoGirdisi(' 100 000-00146 ')).toBe('10000000146');
    expect(tcKimlikNoGirdisi('1000000014699')).toBe('10000000146');
    expect(tcKimlikNoGirdisi('abc')).toBe('');
  });
});

describe('tcMaskele', () => {
  it('metindeki 11 haneli rakam dizisini yıldızlar; metnin gerisi değişmez', () => {
    expect(tcMaskele("'10000000146' numarası başka bir şoförde kayıtlı.")).toBe("'***********' numarası başka bir şoförde kayıtlı.");
    expect(tcMaskele('10000000146 geçersiz; 10000000078 da geçersiz.')).toBe('*********** geçersiz; *********** da geçersiz.');
    expect(tcMaskele('TC: 10000000146')).toBe('TC: ***********');
  });

  it('11 haneden kısa ya da uzun sayılara ve takip kodunun parçalarına dokunmaz', () => {
    expect(tcMaskele('En çok 150 karakter; 1234567890 ve 123456789012 kalır.')).toBe('En çok 150 karakter; 1234567890 ve 123456789012 kalır.');
    expect(tcMaskele('Kayıt değişti. · Takip: 0af1-12345678901-9c')).toBe('Kayıt değişti. · Takip: 0af1-12345678901-9c');
    expect(tcMaskele('Kayıt değişti. · Takip: 12345678901ab')).toBe('Kayıt değişti. · Takip: 12345678901ab');
  });
});
