import {
  finansIsAltBasligi,
  finansOndalikBasamak,
  finansSandikBilgisiHatasi,
  finansSandikBilgisiNormal,
  finansSandikOlcuAgirlikMetni,
  finansSayiGirisi,
} from './finans-sandik-bilgisi';

describe('Finans tek seferlik iş sandık bilgisi kuralı (FinansSandikBilgisiKurali aynası)', () => {
  type Sayi = number | null;
  const bilgi = (boy: Sayi, en: Sayi, yukseklik: Sayi, netKg: Sayi = null, grossKg: Sayi = null) => ({
    boy, en, yukseklik, netKg, grossKg,
  });
  const kg = (netKg: Sayi, grossKg: Sayi) => bilgi(null, null, null, netKg, grossKg);

  it('boş giriş 0 değil null olur; metin sayıya çevrilir', () => {
    expect(finansSandikBilgisiNormal({ boy: null, en: undefined, yukseklik: '  ', netKg: '', grossKg: null }))
      .toEqual(bilgi(null, null, null));
    expect(finansSandikBilgisiNormal({ boy: '1200', en: 800, yukseklik: 900.5, netKg: '85', grossKg: 95 }))
      .toEqual(bilgi(1200, 800, 900.5, 85, 95));
  });

  it('tarayıcının çözemediği sayı yazımı (validity.badInput) boş değil NaN sayılır ve doğrulamada hata verir', () => {
    const bozuk = { validity: { badInput: true } };
    const saglam = { validity: { badInput: false } };
    expect(finansSayiGirisi(null, bozuk)).toBeNaN();
    expect(finansSayiGirisi(null, saglam)).toBeNull();
    expect(finansSayiGirisi(85, undefined)).toBe(85);
    const bos = { boy: null, en: null, yukseklik: null, netKg: null, grossKg: null };
    const olcu = finansSandikBilgisiNormal({ ...bos, boy: finansSayiGirisi(null, bozuk) });
    expect(finansSandikBilgisiHatasi(olcu)).toBe('CRATE_INFO_DIMENSION_INVALID');
    const net = finansSandikBilgisiNormal({ ...bos, netKg: finansSayiGirisi(null, bozuk) });
    expect(finansSandikBilgisiHatasi(net)).toBe('CRATE_INFO_WEIGHT_INVALID');
    const brut = finansSandikBilgisiNormal({ ...bos, grossKg: finansSayiGirisi(null, bozuk) });
    expect(finansSandikBilgisiHatasi(brut)).toBe('CRATE_INFO_WEIGHT_INVALID');
  });

  it('ölçü ya üçü birlikte ya hiçbiri; her biri 0 < x <= 100.000 mm', () => {
    expect(finansSandikBilgisiHatasi(bilgi(null, null, null))).toBeNull();
    expect(finansSandikBilgisiHatasi(bilgi(1200, 800, 900))).toBeNull();
    expect(finansSandikBilgisiHatasi(bilgi(100_000, 1, 0.5))).toBeNull();
    expect(finansSandikBilgisiHatasi(bilgi(1200, 800, null))).toBe('CRATE_INFO_DIMENSION_INVALID');
    expect(finansSandikBilgisiHatasi(bilgi(1200, null, null))).toBe('CRATE_INFO_DIMENSION_INVALID');
    expect(finansSandikBilgisiHatasi(bilgi(0, 800, 900))).toBe('CRATE_INFO_DIMENSION_INVALID');
    expect(finansSandikBilgisiHatasi(bilgi(-5, 800, 900))).toBe('CRATE_INFO_DIMENSION_INVALID');
    expect(finansSandikBilgisiHatasi(bilgi(100_001, 800, 900))).toBe('CRATE_INFO_DIMENSION_INVALID');
    expect(finansSandikBilgisiHatasi(bilgi(Number.NaN, 800, 900))).toBe('CRATE_INFO_DIMENSION_INVALID');
  });

  it('ondalık basamak: ölçü en çok 4, net ve brüt kg en çok 3 (numeric(18,4) / numeric(18,3))', () => {
    expect(finansOndalikBasamak(1200)).toBe(0);
    expect(finansOndalikBasamak(0.1)).toBe(1);
    expect(finansOndalikBasamak(1200.1234)).toBe(4);
    expect(finansOndalikBasamak(1e-7)).toBe(7);
    expect(finansOndalikBasamak(1e21)).toBe(0);
    expect(finansSandikBilgisiHatasi(bilgi(1200.1234, 800.5, 0.0001))).toBeNull();
    expect(finansSandikBilgisiHatasi(bilgi(1200.12345, 800, 900))).toBe('CRATE_INFO_DIMENSION_INVALID');
    expect(finansSandikBilgisiHatasi(bilgi(1200, 800, 0.00001))).toBe('CRATE_INFO_DIMENSION_INVALID');
    expect(finansSandikBilgisiHatasi(kg(85.125, 0.001))).toBeNull();
    expect(finansSandikBilgisiHatasi(kg(85.1255, null))).toBe('CRATE_INFO_WEIGHT_INVALID');
    expect(finansSandikBilgisiHatasi(kg(null, 95.1255))).toBe('CRATE_INFO_WEIGHT_INVALID');
    // Sunucu 0,0004 kg'ı sıfıra yuvarlayıp saklamasın diye reddeder; istemci de aynı.
    expect(finansSandikBilgisiHatasi(kg(null, 0.0004))).toBe('CRATE_INFO_WEIGHT_INVALID');
  });

  it('net ve brüt kg ayrı ayrı ve ölçüden bağımsızdır: boş ya da 0 < x <= 1.000.000; brüt ≥ net aranmaz', () => {
    expect(finansSandikBilgisiHatasi(kg(85, null))).toBeNull();
    expect(finansSandikBilgisiHatasi(kg(null, 95))).toBeNull();
    expect(finansSandikBilgisiHatasi(kg(1_000_000, 1_000_000))).toBeNull();
    // Sandıktaki gibi brüt ≥ net denetimi yoktur.
    expect(finansSandikBilgisiHatasi(kg(95, 85))).toBeNull();
    expect(finansSandikBilgisiHatasi(kg(0, null))).toBe('CRATE_INFO_WEIGHT_INVALID');
    expect(finansSandikBilgisiHatasi(kg(null, 0))).toBe('CRATE_INFO_WEIGHT_INVALID');
    expect(finansSandikBilgisiHatasi(kg(1_000_001, null))).toBe('CRATE_INFO_WEIGHT_INVALID');
    expect(finansSandikBilgisiHatasi(kg(85, 1_000_001))).toBe('CRATE_INFO_WEIGHT_INVALID');
    expect(finansSandikBilgisiHatasi(bilgi(1200, 800, 900, -1, 95))).toBe('CRATE_INFO_WEIGHT_INVALID');
  });

  it('liste metni sandık raporundaki gibi: ölçü · Net N / Brüt G kg; kg en çok 3, ölçü en çok 2 ondalık', () => {
    expect(finansSandikOlcuAgirlikMetni(bilgi(1200, 800, 900, 85, 95))).toBe('1.200 × 800 × 900 mm · Net 85 / Brüt 95 kg');
    expect(finansSandikOlcuAgirlikMetni(kg(85, null))).toBe('Net 85 kg');
    expect(finansSandikOlcuAgirlikMetni(kg(null, 95))).toBe('Brüt 95 kg');
    expect(finansSandikOlcuAgirlikMetni(bilgi(1200, 800, 900))).toBe('1.200 × 800 × 900 mm');
    expect(finansSandikOlcuAgirlikMetni(bilgi(1200, 800, null, 1250.5))).toBe('Net 1.250,5 kg');
    expect(finansSandikOlcuAgirlikMetni(kg(0.125, 1234.567))).toBe('Net 0,125 / Brüt 1.234,567 kg');
    expect(finansSandikOlcuAgirlikMetni(bilgi(1200.1234, 800, 900))).toBe('1.200,12 × 800 × 900 mm');
    expect(finansSandikOlcuAgirlikMetni(bilgi(null, null, null))).toBeNull();
    expect(finansSandikOlcuAgirlikMetni({})).toBeNull();
    expect(finansSandikOlcuAgirlikMetni(bilgi(1200, 800, 900, 85, 95))).not.toContain('m³');
    // Etiketler çeviriden gelir.
    expect(finansSandikOlcuAgirlikMetni(kg(85, 95), { net: 'Net', brut: 'Gross' })).toBe('Net 85 / Gross 95 kg');
  });

  it('alt başlık boş ve tekrar eden parçaları atar', () => {
    expect(finansIsAltBasligi('PA-3', 'GE Vernova')).toBe('PA-3 · GE Vernova');
    expect(finansIsAltBasligi('PA-3', 'PA-3')).toBe('PA-3');
    expect(finansIsAltBasligi('Rüzgar Sahası', ' rüzgar sahası ')).toBe('Rüzgar Sahası');
    expect(finansIsAltBasligi('', null, undefined, 'GE')).toBe('GE');
    expect(finansIsAltBasligi(null, '  ')).toBe('');
  });
});
