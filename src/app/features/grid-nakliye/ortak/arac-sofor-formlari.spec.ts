import { AracDto, AracTipi, SoforDto } from '../../../shared/models/index';
import {
  ARAC_TIPLERI,
  AracFormu,
  AzamiYukSonucu,
  SoforFormu,
  aracEkleIstegi,
  aracFormuDenetle,
  aracFormuDoldur,
  aracGuncelleIstegi,
  aracTipiAnahtari,
  azamiYukCoz,
  azamiYukGirdisi,
  azamiYukMetni,
  bosAracFormu,
  bosSoforFormu,
  plakaGecerli,
  plakaNormalize,
  soforEkleIstegi,
  soforFormuDenetle,
  soforFormuDoldur,
  soforGuncelleIstegi,
  soforKimligiSilinebilir,
  sorunMetinleri,
} from './arac-sofor-formlari';

/** Sentetik, denetim hanelerine uyan sınama numarası; gerçek bir kişiye ait değildir. */
const TC = '10000000146';

const ARAC: AracDto = {
  id: 7, plaka: '34ABC123', plakaGosterim: '34 ABC 123', aracTipi: AracTipi.Cekici, markaModel: null, azamiYukKg: 27000.5,
  aciklama: null, aktif: false, version: 41,
};

const SOFOR: SoforDto = {
  id: 4, adSoyad: 'Ayşe Örnek', tcKimlikNoMaskeli: '*********46', kimlikVar: true, aciklama: 'Gece vardiyası', aktif: true, version: 12,
};

const aracFormu = (degisiklik: Partial<AracFormu> = {}): AracFormu =>
  ({ ...bosAracFormu(), plaka: '34 ABC 123', aracTipi: AracTipi.Kamyon, ...degisiklik });

const soforFormu = (degisiklik: Partial<SoforFormu> = {}): SoforFormu =>
  ({ ...bosSoforFormu(), adSoyad: 'Ayşe Örnek', tcKimlikNo: TC, ...degisiklik });

const GECERSIZ: AzamiYukSonucu = { gecerli: false, hata: 'ARAC_SOFOR.HATA_AZAMI_YUK' };
const BINLIK: AzamiYukSonucu = { gecerli: false, hata: 'ARAC_SOFOR.HATA_AZAMI_YUK_BINLIK' };
const deger = (sayi: number | null): AzamiYukSonucu => ({ gecerli: true, deger: sayi });

describe('araç tipi etiketleri', () => {
  it('enum sayıları sözleşmedeki gibidir ve her tip bir çeviri anahtarına eşlenir', () => {
    expect([AracTipi.Kamyon, AracTipi.Kamyonet, AracTipi.Cekici, AracTipi.Diger]).toEqual([1, 2, 3, 4]);
    expect(ARAC_TIPLERI.map(aracTipiAnahtari)).toEqual([
      'ARAC_SOFOR.TIP_KAMYON', 'ARAC_SOFOR.TIP_KAMYONET', 'ARAC_SOFOR.TIP_CEKICI', 'ARAC_SOFOR.TIP_DIGER',
    ]);
  });

  it('istemcinin tanımadığı tip "bilinmiyor" anahtarına düşer; enum adı ya da sayı ekrana çıkmaz', () => {
    expect(aracTipiAnahtari(9 as AracTipi)).toBe('ARAC_SOFOR.TIP_BILINMIYOR');
  });
});

describe('azami yük', () => {
  it('boş metin null (alan isteğe bağlı); virgül ya da noktayla ondalık kabul edilir', () => {
    expect([azamiYukCoz(''), azamiYukCoz('   ')]).toEqual([deger(null), deger(null)]);
    expect([azamiYukCoz('27000'), azamiYukCoz('27,5'), azamiYukCoz(' 1250,5 '), azamiYukCoz('0.75'), azamiYukCoz('1,234')])
      .toEqual([deger(27000), deger(27.5), deger(1250.5), deger(0.75), deger(1.234)]);
  });

  it('noktayla binlik kalıbı belirsizdir (27 mi 27.000 mi?) ve reddedilir; sessizce 27 kaydedilmez', () => {
    for (const metin of ['27.000', '1.250', '1.000.000', '12.500']) {
      expect(azamiYukCoz(metin)).withContext(metin).toEqual(BINLIK);
    }
    expect(aracFormuDenetle(aracFormu({ azamiYukKg: '27.000' })).azamiYukKg).toBe('ARAC_SOFOR.HATA_AZAMI_YUK_BINLIK');
  });

  it('sıfırdan büyük, en çok 1.000.000 ve en çok 4 ondalık olmalıdır', () => {
    expect([azamiYukCoz('1000000'), azamiYukCoz('999999,9999'), azamiYukCoz('0,0001')])
      .toEqual([deger(1000000), deger(999999.9999), deger(0.0001)]);
    for (const metin of ['1000001', '1000000,1', '12,34567', '0', '0,0', '-5', 'abc', '1.250,5', '12e3', '5 kg', '1,2,3']) {
      expect(azamiYukCoz(metin)).withContext(metin).toEqual(GECERSIZ);
    }
  });

  it('İngilizce ekranda belirsiz kalıp virgüllü binliktir ("27,000"); noktalı ondalık geçerlidir', () => {
    expect([azamiYukCoz('27,000', 'en'), azamiYukCoz('1,000,000', 'en')]).toEqual([BINLIK, BINLIK]);
    expect([azamiYukCoz('27.000', 'en'), azamiYukCoz('1250.5', 'en'), azamiYukCoz('27,5', 'en')])
      .toEqual([deger(27), deger(1250.5), deger(27.5)]);
  });

  it('tablo metni ekran diline göre biçimlenir (en çok 4 ondalık); değer yoksa null kalır (sıfır gibi yazılmaz)', () => {
    expect([azamiYukMetni(27000, 'tr'), azamiYukMetni(27000, 'en')]).toEqual(['27.000', '27,000']);
    expect([azamiYukMetni(1250.5, 'tr'), azamiYukMetni(0.1234, 'tr'), azamiYukMetni(null, 'tr')]).toEqual(['1.250,5', '0,1234', null]);
  });

  it('form metni binlik ayırıcısızdır ve değiştirilmeden kaydedilince aynı sayıya çözülür', () => {
    expect([azamiYukGirdisi(27000, 'tr'), azamiYukGirdisi(1250.5, 'tr'), azamiYukGirdisi(1250.5, 'en'), azamiYukGirdisi(null, 'tr')])
      .toEqual(['27000', '1250,5', '1250.5', '']);
    for (const dil of ['tr', 'en']) {
      for (const sayi of [27000, 1.234, 999.125, 1000000, 0.0001]) {
        expect(azamiYukCoz(azamiYukGirdisi(sayi, dil), dil)).withContext(`${sayi} ${dil}`).toEqual(deger(sayi));
      }
    }
  });
});

describe('plaka', () => {
  it('karşılaştırma biçimi: boşluk ve tire atılır, ı/İ/i → I eşlenir, harfler büyütülür', () => {
    expect([plakaNormalize('34 abı 123'), plakaNormalize('34-ABC-123'), plakaNormalize('06 İst 4')])
      .toEqual(['34ABI123', '34ABC123', '06IST4']);
  });

  it('yalnız ASCII A–Z ve 0–9 kalıyorsa geçerlidir', () => {
    for (const plaka of ['34 abı 123', '34 ABC 123', '34-abc-123', 'İ1']) {
      expect(plakaGecerli(plaka)).withContext(plaka).toBeTrue();
    }
    for (const plaka of ['34.ABC.123', '06 ç 4', '34 ÖZ 1', '34_ABC', '34/ABC', ' - ', '']) {
      expect(plakaGecerli(plaka)).withContext(plaka).toBeFalse();
    }
  });
});

describe('araç formu', () => {
  it('düzenlemede plaka gösterim biçimiyle, azami yük ekran dilinin ondalık ayırıcısıyla, boş alanlar boş metinle açılır', () => {
    expect(aracFormuDoldur(ARAC)).toEqual({
      plaka: '34 ABC 123', aracTipi: AracTipi.Cekici, markaModel: '', azamiYukKg: '27000,5', aciklama: '', aktif: false,
    });
    expect(aracFormuDoldur(ARAC, 'en').azamiYukKg).toBe('27000.5');
    expect(aracFormuDoldur({ ...ARAC, azamiYukKg: null }).azamiYukKg).toBe('');
  });

  it('plaka ve tip zorunludur; isteğe bağlı alanlar boş bırakılabilir', () => {
    expect(aracFormuDenetle(bosAracFormu())).toEqual({
      plaka: 'ARAC_SOFOR.HATA_PLAKA_ZORUNLU', aracTipi: 'ARAC_SOFOR.HATA_TIP_ZORUNLU',
    });
    expect(aracFormuDenetle(aracFormu({ plaka: '   ' })).plaka).toBe('ARAC_SOFOR.HATA_PLAKA_ZORUNLU');
    expect(aracFormuDenetle(aracFormu())).toEqual({});
  });

  it('plaka sunucudaki kuralla denetlenir: harf ve rakam dışı karakter reddedilir', () => {
    expect(aracFormuDenetle(aracFormu({ plaka: '34 abı 123' }))).toEqual({});
    for (const plaka of ['34.ABC.123', '06 ç 4', ' - ']) {
      expect(aracFormuDenetle(aracFormu({ plaka })).plaka).withContext(plaka).toBe('ARAC_SOFOR.HATA_PLAKA_GECERSIZ');
    }
  });

  it('uzunluk sınırları (plaka 30, marka/model 100, açıklama 500) ve azami yük denetlenir', () => {
    expect(aracFormuDenetle(aracFormu({ plaka: 'A'.repeat(30), markaModel: 'M'.repeat(100), aciklama: 'x'.repeat(500) }))).toEqual({});
    expect(aracFormuDenetle(aracFormu({ plaka: 'A'.repeat(31), markaModel: 'M'.repeat(101), aciklama: 'x'.repeat(501), azamiYukKg: '0' })))
      .toEqual({
        plaka: 'ARAC_SOFOR.HATA_COK_UZUN', markaModel: 'ARAC_SOFOR.HATA_COK_UZUN', azamiYukKg: 'ARAC_SOFOR.HATA_AZAMI_YUK',
        aciklama: 'ARAC_SOFOR.HATA_COK_UZUN',
      });
    expect(aracFormuDenetle(aracFormu({ aracTipi: 9 as AracTipi })).aracTipi).toBe('ARAC_SOFOR.HATA_TIP_ZORUNLU');
  });

  it('ekleme gövdesi kırpılır; plaka yazıldığı hâliyle, boş isteğe bağlı alanlar null gider, sürüm ve aktif yoktur', () => {
    const govde = aracEkleIstegi(aracFormu({ plaka: ' 34 abc 123 ', markaModel: '  ', azamiYukKg: '1250,5', aciklama: ' Kiralık ' }));
    expect(govde).toEqual({ plaka: '34 abc 123', aracTipi: AracTipi.Kamyon, markaModel: null, azamiYukKg: 1250.5, aciklama: 'Kiralık' });
    expect(aracEkleIstegi(aracFormu()).azamiYukKg).toBeNull();
  });

  it('güncelleme gövdesi aktif anahtarını (her zaman) ve verilen sürümü taşır', () => {
    expect(aracGuncelleIstegi(aracFormu({ aktif: false }), 41)).toEqual({
      plaka: '34 ABC 123', aracTipi: AracTipi.Kamyon, markaModel: null, azamiYukKg: null, aciklama: null, aktif: false, version: 41,
    });
    expect(aracGuncelleIstegi(aracFormu(), 41).aktif).toBeTrue();
  });
});

describe('şoför formu', () => {
  it('düzenlemede TC kutusu boş açılır: maskeli değer forma hiç yazılmaz', () => {
    expect(soforFormuDoldur(SOFOR)).toEqual({ adSoyad: 'Ayşe Örnek', tcKimlikNo: '', aciklama: 'Gece vardiyası', aktif: true });
  });

  it('ad soyad kırpılmış hâliyle 3–150 karakter olmalıdır', () => {
    for (const adSoyad of ['', ' ab ', 'A'.repeat(151)]) {
      expect(soforFormuDenetle(soforFormu({ adSoyad }), true).adSoyad).withContext(adSoyad.length.toString()).toBe('ARAC_SOFOR.HATA_AD_SOYAD');
    }
    for (const adSoyad of ['Ali', 'A'.repeat(150)]) {
      expect(soforFormuDenetle(soforFormu({ adSoyad }), true)).withContext(adSoyad.length.toString()).toEqual({});
    }
  });

  it('yeni şoförde TC kimlik no zorunludur ve geçerli olmalıdır', () => {
    expect(soforFormuDenetle(soforFormu({ tcKimlikNo: '' }), true)).toEqual({ tcKimlikNo: 'ARAC_SOFOR.HATA_TC_ZORUNLU' });
    expect(soforFormuDenetle(soforFormu({ tcKimlikNo: '10000000147' }), true)).toEqual({ tcKimlikNo: 'ARAC_SOFOR.HATA_TC_GECERSIZ' });
    expect(soforFormuDenetle(soforFormu(), true)).toEqual({});
  });

  it('düzenlemede TC boş bırakılabilir; yazıldıysa geçerli olmalıdır', () => {
    expect(soforFormuDenetle(soforFormu({ tcKimlikNo: '' }), false)).toEqual({});
    expect(soforFormuDenetle(soforFormu({ tcKimlikNo: '1234' }), false)).toEqual({ tcKimlikNo: 'ARAC_SOFOR.HATA_TC_GECERSIZ' });
    expect(soforFormuDenetle(soforFormu(), false)).toEqual({});
  });

  it('açıklama en çok 500 karakterdir', () => {
    expect(soforFormuDenetle(soforFormu({ aciklama: 'x'.repeat(500) }), true)).toEqual({});
    expect(soforFormuDenetle(soforFormu({ aciklama: 'x'.repeat(501) }), true)).toEqual({ aciklama: 'ARAC_SOFOR.HATA_COK_UZUN' });
  });

  it('ekleme gövdesi ad soyad, TC ve açıklamadan oluşur', () => {
    expect(soforEkleIstegi(soforFormu({ adSoyad: ' Ayşe Örnek ', aciklama: '  ' })))
      .toEqual({ adSoyad: 'Ayşe Örnek', tcKimlikNo: TC, aciklama: null });
  });

  it('güncelleme gövdesinde TC yazılmadıysa tcKimlikNo alanı hiç yoktur; yazıldıysa gönderilir', () => {
    const bos = soforGuncelleIstegi(soforFormu({ tcKimlikNo: '', aktif: false }), 12);
    expect('tcKimlikNo' in bos).toBeFalse();
    expect(bos).toEqual({ adSoyad: 'Ayşe Örnek', aciklama: null, aktif: false, version: 12 });
    expect(soforGuncelleIstegi(soforFormu(), 12)).toEqual({ adSoyad: 'Ayşe Örnek', tcKimlikNo: TC, aciklama: null, aktif: true, version: 12 });
  });

  it('kimlik silme yalnız pasif ve kimliği kayıtlı şoförde sunulur', () => {
    expect(soforKimligiSilinebilir({ ...SOFOR, aktif: false, kimlikVar: true })).toBeTrue();
    expect(soforKimligiSilinebilir({ ...SOFOR, aktif: true, kimlikVar: true })).toBeFalse();
    expect(soforKimligiSilinebilir({ ...SOFOR, aktif: false, kimlikVar: false })).toBeFalse();
  });
});

describe('sorunMetinleri', () => {
  it('issues metin listesiyse ya da alan → mesajlar nesnesiyse madde metinlerini düzleştirir; yoksa boş döner', () => {
    expect(sorunMetinleri({ issues: ['Plaka boş olamaz.', '  ', 5] })).toEqual(['Plaka boş olamaz.']);
    expect(sorunMetinleri({ issues: { Plaka: ['Plaka boş olamaz.'], AracTipi: ['Tip geçersiz.'] } }))
      .toEqual(['Plaka boş olamaz.', 'Tip geçersiz.']);
    expect([sorunMetinleri({}), sorunMetinleri(null), sorunMetinleri({ issues: 'metin' })]).toEqual([[], [], []]);
  });
});
