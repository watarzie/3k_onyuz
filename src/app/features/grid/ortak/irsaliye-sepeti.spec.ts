import { ProjeTipi } from '../../../core/constants/enums';
import { GridSahaUrunDto, GridSevkKaydi, GridSevkKaydiDurum, GridSevkPartiTuru } from '../../../shared/models/index';
import {
  BOS_SEPET,
  birimToplamiMetni,
  engelHaritasi,
  irsaliyeEngelleri,
  irsaliyeGovdesi,
  irsaliyeGovdesiHatasi,
  irsaliyeKayitAlanlari,
  irsaliyeMiktarGirdisi,
  irsaliyeMiktariCoz,
  irsaliyeOzeti,
  kalemEngeli,
  kayitKalanMiktari,
  kayitMiktarMetni,
  satirSecimi,
  sepetIrsaliyesizEkle,
  sepetKalemHatasi,
  sepetKalanMiktari,
  sepetKayitHatasi,
  sepetKayitMiktariYaz,
  sepetMiktariYaz,
  sepetSayisi,
  sepeteKayitEkle,
  sepeteSatirEkle,
  sepetiTazele,
  sepetteBulunamayanlariIsaretle,
  sepettenKayitCikar,
  sepetYeniIrsaliyesizEkle,
  sinirMetni,
  IRSALIYE_SINIRI,
  sepettenSatirCikar,
  tekrarAnahtari,
} from './irsaliye-sepeti';

/** Sentetik Grid Sahası satırı; alan adları sunucu sözleşmesidir. */
function satir(id: number, ek: Partial<GridSahaUrunDto> = {}): GridSahaUrunDto {
  return {
    cekiSatiriId: id, projeId: 10, projeNo: 'PA-10', projeTipiId: ProjeTipi.Normal, musteri: 'M', sandikNo: '4', siraNo: id,
    barkodNo: `B-${id}`, aciklama: `Ürün ${id}`, birim: 'Adet', istenenAdet: 10, gridGelenAdet: 10, trafoSevkAdet: 0,
    ucKGelenMiktar: 0, yoldakiMiktar: 0, griddeBekleyenMiktar: 10, gridDurumuId: 8, gridDurumuMetni: 'Tam Geldi',
    gridSevkDurumuId: 1, gridSevkDurumuMetni: 'Bekliyor', sahayaAktarildiMi: false, irsaliyeyeGirebilirMiktar: 10,
    irsaliyeEngeli: null, irsaliyesizYoldaMiktar: 0, aktifSevkSeferleri: [], irsaliyesizKayitIdler: [],
    irsaliyesizKayitlar: [], ...ek,
  };
}

function kayit(id: number, ek: Partial<GridSevkKaydi> = {}): GridSevkKaydi {
  return {
    id, projeId: 11, projeNo: 'PA-11', projeTipiId: ProjeTipi.Saha, cekiSatiriId: 900 + id, barkodNo: `K-${id}`,
    urunAciklama: `Kayıt ${id}`, sandikNo: '2', birim: 'Set', partiNo: 1, partiTuru: GridSevkPartiTuru.IlkSevk, miktar: 2,
    teslimAlinanMiktar: 0, durum: GridSevkKaydiDurum.Yolda, sevkTarihi: '2026-12-01T10:00:00', sevkEden: 'Grid',
    irsaliyeSonrasiEklendi: false, sefereEklenmeTarihi: null, sefereEkleyen: null, eklendigiRevizyonNo: null, ...ek,
  };
}

describe('İrsaliye sepeti yardımcıları', () => {
  describe('miktar', () => {
    it('Türkçede virgül ondalıktır, nokta da kabul edilir; binlik kalıbı (1.250) reddedilir', () => {
      expect(irsaliyeMiktariCoz('2,5', 10, 'tr')).toEqual({ gecerli: true, deger: 2.5 });
      expect(irsaliyeMiktariCoz('2.5', 10, 'tr')).toEqual({ gecerli: true, deger: 2.5 });
      expect(irsaliyeMiktariCoz('1.250', 5000, 'tr')).toEqual({ gecerli: false, hata: 'GRID_SAHA.IRS_MIKTAR_BINLIK' });
      expect(irsaliyeMiktariCoz('1250', 5000, 'tr')).toEqual({ gecerli: true, deger: 1250 });
    });

    it('İngilizcede nokta ondalıktır; virgüllü binlik kalıbı (1,250) reddedilir', () => {
      expect(irsaliyeMiktariCoz('1.25', 10, 'en')).toEqual({ gecerli: true, deger: 1.25 });
      expect(irsaliyeMiktariCoz('1,250', 5000, 'en')).toEqual({ gecerli: false, hata: 'GRID_SAHA.IRS_MIKTAR_BINLIK' });
      expect(irsaliyeMiktariCoz('1.250', 5000, 'en')).withContext('EN\'de 1.250 ondalıktır').toEqual({ gecerli: true, deger: 1.25 });
    });

    it('boş, sıfır, eksi, harf, 5 ondalık ve girebilirden büyük değer reddedilir; sınır dört ondalıkta karşılaştırılır', () => {
      expect(irsaliyeMiktariCoz('  ', 10, 'tr')).toEqual({ gecerli: false, hata: 'GRID_SAHA.IRS_MIKTAR_ZORUNLU' });
      expect(irsaliyeMiktariCoz('0', 10, 'tr')).toEqual({ gecerli: false, hata: 'GRID_SAHA.IRS_MIKTAR_SIFIR' });
      expect(irsaliyeMiktariCoz('-1', 10, 'tr')).toEqual({ gecerli: false, hata: 'GRID_SAHA.IRS_MIKTAR_GECERSIZ' });
      expect(irsaliyeMiktariCoz('2a', 10, 'tr')).toEqual({ gecerli: false, hata: 'GRID_SAHA.IRS_MIKTAR_GECERSIZ' });
      expect(irsaliyeMiktariCoz('1,23456', 10, 'tr')).toEqual({ gecerli: false, hata: 'GRID_SAHA.IRS_MIKTAR_GECERSIZ' });
      expect(irsaliyeMiktariCoz('1,2345', 10, 'tr')).toEqual({ gecerli: true, deger: 1.2345 });
      expect(irsaliyeMiktariCoz('10,0001', 10, 'tr')).toEqual({ gecerli: false, hata: 'GRID_SAHA.IRS_MIKTAR_FAZLA' });
      expect(irsaliyeMiktariCoz('2,3333', 2.3333, 'tr')).toEqual({ gecerli: true, deger: 2.3333 });
    });

    it('varsayılan giriş metni binlik ayırıcısız, ekran dilinin ondalık ayırıcısıyla yazılır', () => {
      expect(irsaliyeMiktarGirdisi(1250.5, 'tr')).toBe('1250,5');
      expect(irsaliyeMiktarGirdisi(1250.5, 'en')).toBe('1250.5');
      expect(irsaliyeMiktarGirdisi(3, 'tr')).toBe('3');
      expect(irsaliyeMiktariCoz(irsaliyeMiktarGirdisi(2.3333, 'tr'), 2.3333, 'tr')).toEqual({ gecerli: true, deger: 2.3333 });
    });
  });

  describe('satır seçilebilirliği', () => {
    it('Grid W yoksa seçilemez; yeni sevk ya da bağlanabilir irsaliyesiz kayıt varsa seçilebilir', () => {
      expect(satirSecimi(satir(1), false)).toEqual({ secilebilir: false, nedenAnahtari: 'GRID_SAHA.IRS_SEC_IZIN_YOK', engel: null });
      expect(satirSecimi(satir(1), true).secilebilir).toBeTrue();
      expect(satirSecimi(satir(1, { irsaliyeyeGirebilirMiktar: 0 }), true))
        .toEqual({ secilebilir: false, nedenAnahtari: 'GRID_SAHA.IRS_SEC_MIKTAR_YOK', engel: null });
    });

    it('engelli satır kapalıdır ve nedeni sunucu metnidir; irsaliyesiz kaydı varsa engel yalnız yeni sevki durdurur', () => {
      const engelli = satir(1, { irsaliyeyeGirebilirMiktar: 0, irsaliyeEngeli: "Önceki sevk 3K'da işlemde" });
      expect(satirSecimi(engelli, true)).toEqual({ secilebilir: false, nedenAnahtari: null, engel: "Önceki sevk 3K'da işlemde" });
      const kayitli = { ...engelli, irsaliyesizYoldaMiktar: 2, irsaliyesizKayitIdler: [7] };
      expect(satirSecimi(kayitli, true).secilebilir).toBeTrue();
      expect(satirSecimi({ ...engelli, irsaliyesizYoldaMiktar: 2 }, true).secilebilir)
        .withContext('kimlik listesi boşsa bağlanamaz').toBeFalse();
      expect(sepeteSatirEkle(BOS_SEPET, { ...satir(1), irsaliyesizYoldaMiktar: 2 }, 'tr').kalemler[0].irsaliyesizEkle)
        .withContext('boş dizide "irsaliyesiz de eklensin" seçeneği yok').toBeFalse();
    });
  });

  describe('sepet', () => {
    it('satır bir kez eklenir; miktar varsayılan olarak girebilirin tamamıdır; çıkarılır', () => {
      let sepet = sepeteSatirEkle(BOS_SEPET, satir(1, { irsaliyeyeGirebilirMiktar: 2.5 }), 'tr');
      sepet = sepeteSatirEkle(sepet, satir(1), 'tr');
      expect(sepet.kalemler.map((k) => [k.cekiSatiriId, k.miktarMetni])).toEqual([[1, '2,5']]);
      expect(sepetSayisi(sepettenSatirCikar(sepet, 1))).toBe(0);
    });

    it('irsaliyesiz kaydı olan satırda "irsaliyesiz de ekle" varsayılan açıktır', () => {
      const sepet = sepeteSatirEkle(BOS_SEPET, satir(1, { irsaliyesizYoldaMiktar: 3, irsaliyesizKayitIdler: [7, 8] }), 'tr');
      expect([sepet.kalemler[0].irsaliyesizEkle, sepet.kalemler[0].irsaliyesizKayitIdler]).toEqual([true, [7, 8]]);
    });

    it('elle değiştirilmeyen miktar tazelemede yeni girebilir miktara güncellenir', () => {
      let sepet = sepeteSatirEkle(BOS_SEPET, satir(1, { irsaliyeyeGirebilirMiktar: 6 }), 'tr');
      sepet = sepetiTazele(sepet, [satir(1, { irsaliyeyeGirebilirMiktar: 4.5 })], 'tr');
      expect([sepet.kalemler[0].miktarMetni, sepet.kalemler[0].miktarElle]).toEqual(['4,5', false]);
      sepet = sepetMiktariYaz(sepet, 1, '2');
      sepet = sepetiTazele(sepet, [satir(1, { irsaliyeyeGirebilirMiktar: 3 })], 'tr');
      expect([sepet.kalemler[0].miktarMetni, sepet.kalemler[0].miktarElle]).withContext('elle yazılan korunur').toEqual(['2', true]);
    });

    it('irsaliyesiz kümesi büyümez: yeni kimlik "yeni" olarak ayrılır, giden kimlik düşer, elle eklenince küme ve miktar güncellenir', () => {
      let sepet = sepeteSatirEkle(BOS_SEPET, satir(1, { irsaliyesizYoldaMiktar: 3, irsaliyesizKayitIdler: [7, 8] }), 'tr');
      sepet = sepetiTazele(sepet, [satir(1, { irsaliyesizYoldaMiktar: 6, irsaliyesizKayitIdler: [8, 9] })], 'tr');
      const k = sepet.kalemler[0];
      expect([k.irsaliyesizKayitIdler, k.yeniIrsaliyesizKayitIdler, k.irsaliyesizMiktar]).toEqual([[8], [9], null]);
      expect(irsaliyeGovdesi(sepet, 'tr')?.kayitIdler).withContext('yeni kayıt kendiliğinden gitmez').toEqual([8]);
      expect(irsaliyeOzeti(sepet, 'tr').eksikMiktar).toBeTrue();
      sepet = sepetYeniIrsaliyesizEkle(sepet, 1);
      expect([sepet.kalemler[0].irsaliyesizKayitIdler, sepet.kalemler[0].yeniIrsaliyesizKayitIdler, sepet.kalemler[0].irsaliyesizMiktar])
        .toEqual([[8, 9], [], 6]);
      sepet = sepetiTazele(sepet, [satir(1, { irsaliyesizYoldaMiktar: 2, irsaliyesizKayitIdler: [9] })], 'tr');
      expect([sepet.kalemler[0].irsaliyesizKayitIdler, sepet.kalemler[0].irsaliyesizMiktar]).withContext('giden kayıt düşer').toEqual([[9], 2]);
    });

    it('403 denetiminde bulunamayan satır ve kayıt işaretlenir ve gönderilemez; listede yeniden görünen satırın işareti kalkar', () => {
      let sepet = sepeteSatirEkle(BOS_SEPET, satir(1), 'tr');
      sepet = sepeteKayitEkle(sepet, kayit(12));
      sepet = sepetteBulunamayanlariIsaretle(sepet, new Set([1]), new Set());
      expect(sepetKalemHatasi(sepet.kalemler[0], 'tr')).toBe('GRID_SAHA.IRS_BULUNAMADI');
      expect(irsaliyeGovdesi(sepet, 'tr')).toBeNull();
      expect(sepetiTazele(sepet, [satir(1)], 'tr').kalemler[0].bulunamadi).toBeFalse();
      const kayitli = sepetteBulunamayanlariIsaretle(sepettenSatirCikar(sepet, 1), new Set(), new Set([12]));
      expect(irsaliyeGovdesi(kayitli, 'tr')).withContext('bulunamayan kayıt').toBeNull();
    });

    it('sınır metni tek kaynaktaki sabitle doldurulur', () => {
      expect(sinirMetni('{kalem}/{kayit}')).toBe(`${IRSALIYE_SINIRI.kalem}/${IRSALIYE_SINIRI.kayit}`);
    });

    it('liste yenilenince girebilir/engel tazelenir, yazılan miktar korunur ve yeni sınırı aşarsa hata çıkar', () => {
      let sepet = sepeteSatirEkle(BOS_SEPET, satir(1), 'tr');
      sepet = sepetMiktariYaz(sepet, 1, '8');
      sepet = sepetiTazele(sepet, [satir(1, { irsaliyeyeGirebilirMiktar: 5 }), satir(2)], 'tr');
      expect([sepet.kalemler[0].girebilir, sepet.kalemler[0].miktarMetni]).toEqual([5, '8']);
      expect(sepetKalemHatasi(sepet.kalemler[0], 'tr')).toBe('GRID_SAHA.IRS_MIKTAR_FAZLA');
      expect(sepetSayisi(sepet)).withContext('listede olan ama sepette olmayan satır eklenmez').toBe(1);
      expect(sepetiTazele(sepet, [satir(9)], 'tr')).withContext('görünmeyen satır değişmez').toBe(sepet);
    });

    it("tamamından az yazılınca Grid'de bekleyecek kalan; tamamı, geçersiz miktar ya da yeni sevk yoksa null", () => {
      let sepet = sepeteSatirEkle(BOS_SEPET, satir(1, { irsaliyeyeGirebilirMiktar: 10 }), 'tr');
      expect(sepetKalanMiktari(sepet.kalemler[0], 'tr')).withContext('varsayılan tamamı').toBeNull();
      sepet = sepetMiktariYaz(sepet, 1, '7,25');
      expect(sepetKalanMiktari(sepet.kalemler[0], 'tr')).toBe(2.75);
      expect(sepetKalanMiktari(sepetMiktariYaz(sepet, 1, '12').kalemler[0], 'tr')).withContext('aşan miktar').toBeNull();
      expect(sepetKalanMiktari(sepetMiktariYaz(sepet, 1, '').kalemler[0], 'tr')).withContext('boş').toBeNull();
      const engelli = sepetiTazele(sepet, [satir(1, { irsaliyeyeGirebilirMiktar: 0, irsaliyeEngeli: 'Tadilatta' })], 'tr');
      expect(sepetKalanMiktari(engelli.kalemler[0], 'tr')).toBeNull();
    });

    it('yeni sevki engellenen ve irsaliyesiz kaydı olmayan kalem hata verir (gönderilecek bir şey yok)', () => {
      let sepet = sepeteSatirEkle(BOS_SEPET, satir(1), 'tr');
      sepet = sepetiTazele(sepet, [satir(1, { irsaliyeyeGirebilirMiktar: 0, irsaliyeEngeli: 'Tadilatta' })], 'tr');
      expect(sepetKalemHatasi(sepet.kalemler[0], 'tr')).toBe('GRID_SAHA.IRS_KALEM_BOS');
      expect(irsaliyeGovdesi(sepet, 'tr')).toBeNull();
      expect(irsaliyeGovdesiHatasi(irsaliyeGovdesi(sepet, 'tr'))).toBe('GRID_SAHA.IRS_SEPET_HATALI');
    });

    it('gövde: kalemler (miktar sayı) + kayıt kimlikleri (satırın irsaliyesizleri ve listeden eklenenler, tekrarsız)', () => {
      let sepet = sepeteSatirEkle(BOS_SEPET, satir(1, { irsaliyesizYoldaMiktar: 3, irsaliyesizKayitIdler: [7, 8] }), 'tr');
      sepet = sepeteSatirEkle(sepet, satir(2, { irsaliyeyeGirebilirMiktar: 0, irsaliyesizYoldaMiktar: 1, irsaliyesizKayitIdler: [9] }), 'tr');
      sepet = sepetMiktariYaz(sepet, 1, '2,5');
      sepet = sepeteKayitEkle(sepet, kayit(7));
      sepet = sepeteKayitEkle(sepet, kayit(12));
      expect(irsaliyeGovdesi(sepet, 'tr')).toEqual({
        kalemler: [{ cekiSatiriId: 1, miktar: 2.5 }], kayitIdler: [7, 8, 9, 12], kayitlar: [],
      });
      sepet = sepetIrsaliyesizEkle(sepet, 1, false);
      expect(irsaliyeGovdesi(sepet, 'tr')?.kayitIdler).toEqual([9, 7, 12]);
      expect(sepetSayisi(sepettenKayitCikar(sepet, 12))).toBe(3);
    });

    it('boş sepet ve sınır aşımı gönderilemez', () => {
      expect(irsaliyeGovdesiHatasi(irsaliyeGovdesi(BOS_SEPET, 'tr'))).toBe('GRID_SAHA.IRS_SEPET_SECIM_YOK');
      expect(IRSALIYE_SINIRI.kalem).withContext('arka uç GridIrsaliyeKurali sınırıyla aynı').toBe(200);
      expect(IRSALIYE_SINIRI.kayit).withContext('arka uç GridIrsaliyeKurali sınırıyla aynı').toBe(200);
      const tam = { kalemler: [], kayitIdler: Array.from({ length: IRSALIYE_SINIRI.kayit }, (_, i) => i + 1), kayitlar: [] };
      expect(irsaliyeGovdesiHatasi(tam)).toBeNull();
      const cok = { kalemler: [], kayitIdler: Array.from({ length: IRSALIYE_SINIRI.kayit + 1 }, (_, i) => i + 1), kayitlar: [] };
      expect(irsaliyeGovdesiHatasi(cok)).toBe('GRID_SAHA.IRS_SEPET_SINIR');
      expect(irsaliyeGovdesiHatasi({ kalemler: [{ cekiSatiriId: 1, miktar: 1 }], kayitIdler: [], kayitlar: [] })).toBeNull();
    });

    it('özet proje proje, birim bazında toplar; ortak kayıt bir kez sayılır', () => {
      let sepet = sepeteSatirEkle(BOS_SEPET, satir(1, { irsaliyesizYoldaMiktar: 3, irsaliyesizKayitIdler: [7] }), 'tr');
      sepet = sepeteSatirEkle(sepet, satir(2, { birim: 'Set', irsaliyeyeGirebilirMiktar: 1 }), 'tr');
      sepet = sepetMiktariYaz(sepet, 1, '2,5');
      sepet = sepeteKayitEkle(sepet, kayit(7, { projeNo: 'PA-10', projeTipiId: ProjeTipi.Normal, cekiSatiriId: 1, birim: 'Adet', miktar: 3 }));
      sepet = sepeteKayitEkle(sepet, kayit(12));
      const ozet = irsaliyeOzeti(sepet, 'tr');
      expect(ozet.projeler.map((p) => [p.projeNo, p.kalemSayisi, birimToplamiMetni(p.toplamlar, 'tr')])).toEqual([
        ['PA-10', 2, '5,5 Adet · 1 Set'],
        ['PA-11', 1, '2 Set'],
      ]);
      expect([ozet.kalemSayisi, birimToplamiMetni(ozet.genel, 'tr')]).toEqual([3, '5,5 Adet · 3 Set']);
      expect(birimToplamiMetni([{ birim: 'Adet', miktar: 1250.5 }], 'en')).toBe('1,250.5 Adet');
    });
  });

  describe('irsaliyesiz kayıttan kısmi miktar (GN-43)', () => {
    /** Yeni sevki olmayan satır 1: irsaliyesiz kayıtlar 7 (3 Adet) ve 8 (2 Adet). */
    const kayitliSatir = (ek: Partial<GridSahaUrunDto> = {}) => satir(1, {
      irsaliyeyeGirebilirMiktar: 0, irsaliyeEngeli: "Önceki sevk 3K'da işlemde", irsaliyesizYoldaMiktar: 5,
      irsaliyesizKayitIdler: [7, 8], irsaliyesizKayitlar: [{ kayitId: 7, miktar: 3 }, { kayitId: 8, miktar: 2 }], ...ek,
    });

    it('tam gövde: yazılmayan ya da tamamı yazılan kayıt `kayitIdler`dedir; `kayitlar` gönderilmez', () => {
      let sepet = sepeteKayitEkle(BOS_SEPET, kayit(12, { miktar: 5 }));
      expect(kayitMiktarMetni(sepet.kayitMiktarlari, 12, 5, 'tr')).withContext('varsayılan tamamı').toBe('5');
      expect(irsaliyeGovdesi(sepet, 'tr')).toEqual({ kalemler: [], kayitIdler: [12], kayitlar: [] });
      sepet = sepetKayitMiktariYaz(sepet, 12, '5,0');
      const govde = irsaliyeGovdesi(sepet, 'tr')!;
      expect(govde).toEqual({ kalemler: [], kayitIdler: [12], kayitlar: [] });
      expect(irsaliyeKayitAlanlari(govde)).toEqual({ kayitIdler: [12] });
      expect('kayitlar' in irsaliyeKayitAlanlari(govde)).toBeFalse();
    });

    it('kısmi gövde: listeden eklenen kayıttan az yazılınca `kayitlar`da gider; kalan ipucu gönderilmeyen miktardır', () => {
      let sepet = sepeteKayitEkle(BOS_SEPET, kayit(12, { miktar: 5 }));
      sepet = sepeteKayitEkle(sepet, kayit(13, { miktar: 2 }));
      sepet = sepetKayitMiktariYaz(sepet, 12, '3');
      const govde = irsaliyeGovdesi(sepet, 'tr')!;
      expect(govde).toEqual({ kalemler: [], kayitIdler: [13], kayitlar: [{ kayitId: 12, miktar: 3 }] });
      expect(irsaliyeKayitAlanlari(govde)).toEqual({ kayitIdler: [13], kayitlar: [{ kayitId: 12, miktar: 3 }] });
      expect(kayitKalanMiktari(sepet.kayitMiktarlari, 12, 5, 'tr')).toBe(2);
      expect(kayitKalanMiktari(sepet.kayitMiktarlari, 13, 2, 'tr')).withContext('tamamı').toBeNull();
      expect(irsaliyeOzeti(sepet, 'tr').genel).toEqual([{ birim: 'Set', miktar: 5 }]);
      expect(irsaliyeGovdesiHatasi(govde)).toBeNull();
    });

    it('ürün satırıyla gelen kayıt: miktarı satırdan bilinir, kısmı `kayitlar`da; özet gidecek miktarı toplar', () => {
      let sepet = sepeteSatirEkle(BOS_SEPET, kayitliSatir(), 'tr');
      sepet = sepetKayitMiktariYaz(sepet, 7, '1,5');
      expect(sepetKalemHatasi(sepet.kalemler[0], 'tr', sepet.kayitMiktarlari)).toBeNull();
      expect(irsaliyeGovdesi(sepet, 'tr')).toEqual({ kalemler: [], kayitIdler: [8], kayitlar: [{ kayitId: 7, miktar: 1.5 }] });
      expect(birimToplamiMetni(irsaliyeOzeti(sepet, 'tr').genel, 'tr')).toBe('3,5 Adet');
      sepet = sepetIrsaliyesizEkle(sepet, 1, false);
      expect(sepet.kayitMiktarlari[7]).withContext('kutu kapanınca yazılan kalır').toBe('1,5');
    });

    it('geçersiz miktar kalem/kayıt hatasıdır ve gövde gönderilmez (aşan, sıfır, boş)', () => {
      let sepet = sepeteSatirEkle(BOS_SEPET, kayitliSatir(), 'tr');
      sepet = sepeteKayitEkle(sepet, kayit(12, { miktar: 5 }));
      const kalemHatasi = (s: typeof sepet) => sepetKalemHatasi(s.kalemler[0], 'tr', s.kayitMiktarlari);
      expect(kalemHatasi(sepetKayitMiktariYaz(sepet, 8, '2,5'))).toBe('GRID_SAHA.IRS_KAYIT_MIKTAR_FAZLA');
      expect(kalemHatasi(sepetKayitMiktariYaz(sepet, 8, '0'))).toBe('GRID_SAHA.IRS_MIKTAR_SIFIR');
      expect(kalemHatasi(sepetKayitMiktariYaz(sepet, 8, ''))).toBe('GRID_SAHA.IRS_MIKTAR_ZORUNLU');
      const asan = sepetKayitMiktariYaz(sepet, 12, '6');
      expect(sepetKayitHatasi(asan.kayitlar[0], 'tr', asan.kayitMiktarlari)).toBe('GRID_SAHA.IRS_KAYIT_MIKTAR_FAZLA');
      expect(irsaliyeGovdesi(asan, 'tr')).toBeNull();
      expect(irsaliyeGovdesiHatasi(irsaliyeGovdesi(asan, 'tr'))).toBe('GRID_SAHA.IRS_SEPET_HATALI');
    });

    it('tazeleme elle yazılan kayıt miktarını korur; satırdan düşen kaydınki düşer', () => {
      let sepet = sepeteSatirEkle(BOS_SEPET, kayitliSatir(), 'tr');
      sepet = sepetKayitMiktariYaz(sepet, 7, '1');
      sepet = sepetKayitMiktariYaz(sepet, 8, '0,5');
      sepet = sepetiTazele(sepet, [kayitliSatir()], 'tr');
      expect(sepet.kayitMiktarlari).toEqual({ 7: '1', 8: '0,5' });
      expect(irsaliyeGovdesi(sepet, 'tr')?.kayitlar).toEqual([{ kayitId: 7, miktar: 1 }, { kayitId: 8, miktar: 0.5 }]);
      // Kayıt 7'nin miktarı sunucuda küçüldü: yazılan korunur, yeni sınırı aşarsa hata çıkar.
      sepet = sepetiTazele(sepet, [kayitliSatir({
        irsaliyesizYoldaMiktar: 2.5, irsaliyesizKayitIdler: [7, 8],
        irsaliyesizKayitlar: [{ kayitId: 7, miktar: 0.5 }, { kayitId: 8, miktar: 2 }],
      })], 'tr');
      expect(sepet.kayitMiktarlari[7]).toBe('1');
      expect(sepetKalemHatasi(sepet.kalemler[0], 'tr', sepet.kayitMiktarlari)).toBe('GRID_SAHA.IRS_KAYIT_MIKTAR_FAZLA');
      // Kayıt 7 satırdan düştü (irsaliyeye girdi ya da geri alındı): yazılan miktar da düşer.
      sepet = sepetiTazele(sepet, [kayitliSatir({
        irsaliyesizYoldaMiktar: 2, irsaliyesizKayitIdler: [8], irsaliyesizKayitlar: [{ kayitId: 8, miktar: 2 }],
      })], 'tr');
      expect(sepet.kayitMiktarlari).toEqual({ 8: '0,5' });
    });

    it('çıkarılan kaydın yazılan miktarı düşer; hem satırda hem listede olan kayıt tek değerle bir kez gider', () => {
      let sepet = sepeteSatirEkle(BOS_SEPET, kayitliSatir(), 'tr');
      sepet = sepeteKayitEkle(sepet, kayit(7, { projeNo: 'PA-10', cekiSatiriId: 1, birim: 'Adet', miktar: 3 }));
      sepet = sepetKayitMiktariYaz(sepet, 7, '2');
      expect(irsaliyeGovdesi(sepet, 'tr')).toEqual({ kalemler: [], kayitIdler: [8], kayitlar: [{ kayitId: 7, miktar: 2 }] });
      expect(birimToplamiMetni(irsaliyeOzeti(sepet, 'tr').genel, 'tr')).toBe('4 Adet');
      sepet = sepettenKayitCikar(sepet, 7);
      expect(sepet.kayitMiktarlari[7]).withContext('satırda hâlâ var').toBe('2');
      sepet = sepettenSatirCikar(sepet, 1);
      expect(sepet.kayitMiktarlari).toEqual({});
    });

    it('kayıt sınırı tamamı ve kısmi seçilenlerin toplamına uygulanır', () => {
      const yari = IRSALIYE_SINIRI.kayit / 2;
      const idler = (bas: number, n: number) => Array.from({ length: n }, (_, i) => bas + i);
      const kismi = (n: number) => idler(1000, n).map((kayitId) => ({ kayitId, miktar: 1 }));
      expect(irsaliyeGovdesiHatasi({ kalemler: [], kayitIdler: idler(1, yari), kayitlar: kismi(yari) })).toBeNull();
      expect(irsaliyeGovdesiHatasi({ kalemler: [], kayitIdler: idler(1, yari), kayitlar: kismi(yari + 1) }))
        .toBe('GRID_SAHA.IRS_SEPET_SINIR');
    });
  });

  describe('engel yanıtı', () => {
    it('issues içindeki satır/kayıt engelleri ayrıştırılır; biçimsiz öğeler atlanır', () => {
      const yanit = {
        isSuccess: false,
        issues: [
          { cekiSatiriId: 1, mesaj: ' Tadilatta ' },
          { kayitId: 7, mesaj: 'Kayıt geri alındı' },
          { cekiSatiriId: 'x', mesaj: 'biçimsiz' },
          { mesaj: 'kimliksiz' },
          'metin',
        ],
      };
      expect(irsaliyeEngelleri(yanit)).toEqual([
        { cekiSatiriId: 1, kayitId: null, mesaj: 'Tadilatta' },
        { cekiSatiriId: null, kayitId: 7, mesaj: 'Kayıt geri alındı' },
      ]);
      expect(irsaliyeEngelleri({ issues: ['a'] })).toEqual([]);
      expect(irsaliyeEngelleri(null)).toEqual([]);
    });

    it('kalemin engeli: satırın kendisi ya da (açıksa) irsaliyesiz kayıtlarından biri', () => {
      let sepet = sepeteSatirEkle(BOS_SEPET, satir(1, { irsaliyesizYoldaMiktar: 3, irsaliyesizKayitIdler: [7] }), 'tr');
      const harita = engelHaritasi([{ kayitId: 7, mesaj: 'Kayıt geri alındı' }]);
      expect(kalemEngeli(sepet.kalemler[0], harita)).toBe('Kayıt geri alındı');
      sepet = sepetIrsaliyesizEkle(sepet, 1, false);
      expect(kalemEngeli(sepet.kalemler[0], harita)).toBeNull();
      expect(kalemEngeli(sepet.kalemler[0], engelHaritasi([{ cekiSatiriId: 1, mesaj: 'Tadilatta' }]))).toBe('Tadilatta');
    });
  });

  it('tekrar anahtarı: aynı gövde aynı anahtarı, değişen gövde yeni anahtarı alır', () => {
    let sayac = 0;
    const uret = () => `anahtar-${++sayac}`;
    const ilk = tekrarAnahtari(null, { a: 1 }, uret);
    expect(tekrarAnahtari(ilk, { a: 1 }, uret)).toBe(ilk);
    expect(tekrarAnahtari(ilk, { a: 2 }, uret).anahtar).toBe('anahtar-2');
  });
});
