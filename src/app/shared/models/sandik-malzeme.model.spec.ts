import { Birim } from '../../core/constants/enums';
import {
  SANDIK_MALZEME_BIRIMLERI, SandikMalzemeSatiriDto, SandikMalzemeTaslakSatiri, sandikMalzemeAdAnahtari,
  sandikMalzemeBirimAnahtari, sandikMalzemeKaydetIstegi, sandikMalzemeListesiHatalari, sandikMalzemeMiktarCoz,
  sandikMalzemeMiktarGosterimi, sandikMalzemeTaslagi, sandikMalzemeTaslagiDegisti,
} from './sandik-malzeme.model';

describe('Sandık malzeme kullanımı yardımcıları (C-19)', () => {
  const taslak = (degerler: Partial<SandikMalzemeTaslakSatiri> = {}): SandikMalzemeTaslakSatiri => ({
    anahtar: -1, id: null, malzemeAdi: 'Kontrplak 18 mm', birimId: Birim.Metrekare, miktar: '2,5', aciklama: '',
    ...degerler,
  });
  const kayit = (degerler: Partial<SandikMalzemeSatiriDto> = {}): SandikMalzemeSatiriDto => ({
    id: 11, malzemeAdi: 'Çivi', birimId: Birim.Kg, birimAdi: 'Kg', miktar: 1.25, aciklama: null, sira: 1,
    ...degerler,
  });
  const kodlar = (satirlar: SandikMalzemeTaslakSatiri[]) =>
    sandikMalzemeListesiHatalari(satirlar).map(h => `${h.satirNo ?? '-'}:${h.kod}`);

  it('birim listesi sunucudaki Birim enum sayılarıyla (1–10) birebirdir', () => {
    expect(SANDIK_MALZEME_BIRIMLERI.map(b => b.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(sandikMalzemeBirimAnahtari(Birim.Takim)).toBe('SANDIK_MALZEME.BIRIM.TAKIM');
    expect(sandikMalzemeBirimAnahtari(99)).toBeNull();
    expect(sandikMalzemeBirimAnahtari(null)).toBeNull();
  });

  it('miktar virgül ya da noktayla yazılır; binlik ayırıcı, eksi ve harf geçersizdir', () => {
    expect(sandikMalzemeMiktarCoz('2,5')).toBe(2.5);
    expect(sandikMalzemeMiktarCoz(' 3.25 ')).toBe(3.25);
    expect(sandikMalzemeMiktarCoz('10')).toBe(10);
    expect(sandikMalzemeMiktarCoz('1.234,5')).toBeNull();
    expect(sandikMalzemeMiktarCoz('-2')).toBeNull();
    expect(sandikMalzemeMiktarCoz('2 kg')).toBeNull();
    expect(sandikMalzemeMiktarCoz('')).toBeNull();
  });

  it('gösterim Türkçe biçimde en fazla 4 ondalıktır', () => {
    expect(sandikMalzemeMiktarGosterimi(1234.5)).toBe('1.234,5');
    expect(sandikMalzemeMiktarGosterimi(0.1234)).toBe('0,1234');
    expect(sandikMalzemeMiktarGosterimi(3)).toBe('3');
  });

  it('ad anahtarı sunucu gibi kırpılmış Türkçe büyük harftir (çivi = ÇİVİ)', () => {
    expect(sandikMalzemeAdAnahtari('  çivi ')).toBe(sandikMalzemeAdAnahtari('ÇİVİ'));
    expect(sandikMalzemeAdAnahtari(null)).toBe('');
  });

  it('her satırın ilk hatasını satır numarasıyla verir (sunucudaki sıra)', () => {
    expect(kodlar([
      taslak({ malzemeAdi: '   ' }),
      taslak({ malzemeAdi: 'x'.repeat(201) }),
      taslak({ birimId: null }),
      taslak({ miktar: 'iki' }),
      taslak({ miktar: '0,000' }),
      taslak({ miktar: '0,00005' }),
      taslak({ miktar: '10000000000' }),
      taslak({ aciklama: 'a'.repeat(501) }),
      taslak({ malzemeAdi: '', miktar: '' }),
      // Kontrol karakteri denetimi addan sonra, birimden önce gelir (sunucudaki sıra).
      taslak({ malzemeAdi: 'Çi\u0000vi', birimId: null }),
    ])).toEqual([
      '1:AD_BOS', '2:AD_UZUN', '3:BIRIM', '4:MIKTAR_GECERSIZ', '5:MIKTAR_POZITIF', '6:MIKTAR_ONDALIK',
      '7:MIKTAR_BUYUK', '8:ACIKLAMA_UZUN', '9:AD_BOS', '10:KONTROL_KARAKTERI',
    ]);
  });

  it('sınırdaki değerler geçerlidir: 200 karakter ad, 500 karakter açıklama, 4 ondalık, 10 haneli tam kısım', () => {
    expect(kodlar([
      taslak({ malzemeAdi: 'x'.repeat(200), aciklama: 'a'.repeat(500), miktar: '0,0001' }),
      taslak({ malzemeAdi: 'Bant', miktar: '9999999999,9999' }),
      // Baştaki sıfırlar hane sayılmaz.
      taslak({ malzemeAdi: 'Pul', miktar: '009999999999' }),
      // Sondaki sıfırlar ondalık sayılmaz (sunucuda 2,50000 = 2,5).
      taslak({ malzemeAdi: 'Vida', miktar: '2,50000' }),
    ])).toEqual([]);
  });

  it('ad ya da açıklamada satır sonu, sekme veya NUL kontrol karakteridir; baş/son boşluk kırpılır', () => {
    expect(kodlar([
      taslak({ malzemeAdi: 'Çivi\nBant' }),
      taslak({ aciklama: 'koli\tbandı' }),
      taslak({ aciklama: 'x\u007f' }),
      // Kırpılan baş/son satır sonu sunucuya gitmez; hata değildir.
      taslak({ malzemeAdi: ' Vida\n', aciklama: '\tnot\r\n' }),
    ])).toEqual(['1:KONTROL_KARAKTERI', '2:KONTROL_KARAKTERI', '3:KONTROL_KARAKTERI']);
  });

  it('aynı malzeme ve birim bir kez girilir; yazım farkı aynı malzemedir, farklı birim ayrıdır', () => {
    const hatalar = sandikMalzemeListesiHatalari([
      taslak({ malzemeAdi: 'Çivi', birimId: Birim.Kg }),
      taslak({ malzemeAdi: ' ÇİVİ ', birimId: Birim.Kg }),
      taslak({ malzemeAdi: 'çivi', birimId: Birim.Adet }),
    ]);
    expect(hatalar).toEqual([{ satirNo: 2, kod: 'TEKRAR', ad: 'ÇİVİ' }]);
  });

  it('100 satırdan fazlası liste geneli bulgudur; boş liste geçerlidir', () => {
    const cok = Array.from({ length: 101 }, (_, i) => taslak({ anahtar: -i - 1, malzemeAdi: `M${i}` }));
    expect(kodlar(cok)).toEqual(['-:SATIR_SINIRI']);
    expect(sandikMalzemeListesiHatalari([])).toEqual([]);
  });

  it('kayıtlı satırlar sıraya göre taslağa çevrilir; miktar virgüllü yazılır', () => {
    expect(sandikMalzemeTaslagi([
      kayit({ id: 12, sira: 2, malzemeAdi: 'Bant', miktar: 3, aciklama: 'koli' }),
      kayit({ id: 11, sira: 1 }),
    ])).toEqual([
      { anahtar: 11, id: 11, malzemeAdi: 'Çivi', birimId: Birim.Kg, miktar: '1,25', aciklama: '' },
      { anahtar: 12, id: 12, malzemeAdi: 'Bant', birimId: Birim.Kg, miktar: '3', aciklama: 'koli' },
    ]);
  });

  it('kaydetme gövdesi sunucu DTO adlarıyla, kırpılmış ve sayısal miktarla kurulur', () => {
    expect(sandikMalzemeKaydetIstegi('ABC123', [
      taslak({ id: 11, malzemeAdi: '  Çivi ', birimId: Birim.Kg, miktar: '1,25', aciklama: '  ' }),
      taslak({ id: null, malzemeAdi: 'Bant', birimId: Birim.Metre, miktar: '30', aciklama: ' koli bandı ' }),
    ])).toEqual({
      surum: 'ABC123',
      satirlar: [
        { id: 11, malzemeAdi: 'Çivi', birimId: Birim.Kg, miktar: 1.25, aciklama: null },
        { id: null, malzemeAdi: 'Bant', birimId: Birim.Metre, miktar: 30, aciklama: 'koli bandı' },
      ],
    });
  });

  it('değişiklik: yazım boşluğu ve 1,50 = 1,5 değişiklik değildir; satır, birim, sıra değişikliktir', () => {
    const kayitli = [kayit({ id: 11, miktar: 1.5 }), kayit({ id: 12, sira: 2, malzemeAdi: 'Bant' })];
    const temel = sandikMalzemeTaslagi(kayitli);
    expect(sandikMalzemeTaslagiDegisti(temel, kayitli)).toBeFalse();
    expect(sandikMalzemeTaslagiDegisti([{ ...temel[0], miktar: '1,50', malzemeAdi: ' Çivi ' }, temel[1]], kayitli))
      .toBeFalse();
    expect(sandikMalzemeTaslagiDegisti([{ ...temel[0], birimId: Birim.Adet }, temel[1]], kayitli)).toBeTrue();
    expect(sandikMalzemeTaslagiDegisti([temel[1], temel[0]], kayitli)).toBeTrue();
    expect(sandikMalzemeTaslagiDegisti([temel[0]], kayitli)).toBeTrue();
    expect(sandikMalzemeTaslagiDegisti([...temel, taslak()], kayitli)).toBeTrue();
  });
});
