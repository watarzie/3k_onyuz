import { ProjeTipi } from '../../../core/constants/enums';
import { GridSahaUrunDto, GridSevkKaydi, GridSevkKaydiDurum, GridSevkPartiTuru } from '../../../shared/models/index';
import { irsaliyeKalemSatirlari, irsaliyeKayitSatirlari } from './irsaliye-satirlari';
import {
  BOS_SEPET,
  engelHaritasi,
  sepetKayitMiktariYaz,
  sepetMiktariYaz,
  sepeteKayitEkle,
  sepeteSatirEkle,
} from './irsaliye-sepeti';

function satir(id: number, ek: Partial<GridSahaUrunDto> = {}): GridSahaUrunDto {
  return {
    cekiSatiriId: id, projeId: 10, projeNo: 'PA-10', projeTipiId: ProjeTipi.Normal, musteri: 'M', sandikNo: '4', siraNo: id,
    barkodNo: `B-${id}`, aciklama: `Ürün ${id}`, birim: 'Adet', istenenAdet: 10, gridGelenAdet: 10, trafoSevkAdet: 0,
    ucKGelenMiktar: 0, yoldakiMiktar: 0, griddeBekleyenMiktar: 3, gridDurumuId: 8, gridDurumuMetni: 'Tam Geldi',
    gridSevkDurumuId: 1, gridSevkDurumuMetni: 'Bekliyor', sahayaAktarildiMi: false, irsaliyeyeGirebilirMiktar: 3,
    irsaliyeEngeli: null, irsaliyesizYoldaMiktar: 0, aktifSevkSeferleri: [], irsaliyesizKayitIdler: [],
    irsaliyesizKayitlar: [], ...ek,
  };
}

const KAYIT = {
  id: 77, projeId: 11, projeNo: 'PA-11', projeTipiId: ProjeTipi.Saha, cekiSatiriId: 9, barkodNo: 'K-77', urunAciklama: 'Vida',
  sandikNo: '2', birim: 'Set', partiNo: 1, partiTuru: GridSevkPartiTuru.IlkSevk, miktar: 5, teslimAlinanMiktar: 0,
  durum: GridSevkKaydiDurum.Yolda, sevkTarihi: '2026-12-01T10:00:00', sevkEden: 'Grid', irsaliyeSonrasiEklendi: false,
  sefereEklenmeTarihi: null, sefereEkleyen: null, eklendigiRevizyonNo: null,
} as GridSevkKaydi;

/** Yer tutuculu metinlerde anahtar ve değer birlikte görünsün. */
const cevir = (anahtar: string) => `${anahtar}[{n}{id}]`;

describe('İrsaliye satır modeli (çekmece ve pencere ortak)', () => {
  it("3 gelen üründen 2'si yazılınca kalan Grid'de bekler; kutunun kendi hatası yoktur", () => {
    const sepet = sepetMiktariYaz(sepeteSatirEkle(BOS_SEPET, satir(1), 'tr'), 1, '2');
    const [k] = irsaliyeKalemSatirlari(sepet, new Map(), 'tr', cevir);
    expect([k.yeniSevk, k.miktarMetni, k.girebilirMetni, k.miktarHatasi, k.hata]).toEqual([true, '2', '3 Adet', null, null]);
    expect(k.kalanMetni).toBe('GRID_SAHA.IRS_KALAN_BEKLER[1 Adet{id}]');
  });

  it('aşan miktarda hem kutunun hatası hem satırın hatası aynı anahtardır; kalan gösterilmez', () => {
    const sepet = sepetMiktariYaz(sepeteSatirEkle(BOS_SEPET, satir(1), 'tr'), 1, '3,5');
    const [k] = irsaliyeKalemSatirlari(sepet, new Map(), 'tr', cevir);
    expect([k.miktarHatasi, k.hata, k.kalanMetni]).toEqual(['GRID_SAHA.IRS_MIKTAR_FAZLA', 'GRID_SAHA.IRS_MIKTAR_FAZLA', null]);
  });

  it('kayıt kutusu hatalıysa satırın hatası kayda özgüdür, yeni sevk kutusu geçerli kalır', () => {
    let sepet = sepeteSatirEkle(BOS_SEPET, satir(1, {
      irsaliyesizYoldaMiktar: 2, irsaliyesizKayitIdler: [7], irsaliyesizKayitlar: [{ kayitId: 7, miktar: 2 }],
    }), 'tr');
    sepet = sepetKayitMiktariYaz(sepet, 7, '2,5');
    const [k] = irsaliyeKalemSatirlari(sepet, new Map(), 'tr', cevir);
    expect([k.miktarHatasi, k.hata]).toEqual([null, 'GRID_SAHA.IRS_KAYIT_MIKTAR_FAZLA']);
    expect(k.kayitKutulari.map((x) => [x.kayitId, x.metin, x.hata, x.etiket])).toEqual([
      [7, '2,5', 'GRID_SAHA.IRS_KAYIT_MIKTAR_FAZLA', null],
    ]);
  });

  it('son gönderimin engeli öncelikli; yoksa yeni sevki olmayan satırda listenin engeli', () => {
    const engelli = sepeteSatirEkle(BOS_SEPET, satir(1, {
      irsaliyeyeGirebilirMiktar: 0, irsaliyeEngeli: 'Önceki sevk işlemde', irsaliyesizYoldaMiktar: 2, irsaliyesizKayitIdler: [7],
    }), 'tr');
    expect(irsaliyeKalemSatirlari(engelli, new Map(), 'tr', cevir)[0].engel).toBe('Önceki sevk işlemde');
    expect(irsaliyeKalemSatirlari(engelli, engelHaritasi([{ cekiSatiriId: 1, kayitId: null, mesaj: 'Tadilatta' }]), 'tr', cevir)[0].engel)
      .toBe('Tadilatta');
  });

  it('listeden eklenen kayıt: varsayılan tamamı, azı yazılınca geri alınır metni, engel haritadan', () => {
    let sepet = sepeteKayitEkle(BOS_SEPET, KAYIT);
    const [ilk] = irsaliyeKayitSatirlari(sepet, new Map(), 'en', cevir);
    expect([ilk.kutu.metin, ilk.kutu.tamamiMetni, ilk.kutu.kalanMetni, ilk.hata]).toEqual(['5', '5 Set', null, null]);
    sepet = sepetKayitMiktariYaz(sepet, 77, '1.5');
    const [k] = irsaliyeKayitSatirlari(sepet, engelHaritasi([{ cekiSatiriId: null, kayitId: 77, mesaj: 'Geri alındı' }]), 'en', cevir);
    expect(k.kutu.kalanMetni).toBe('GRID_SAHA.IRS_KAYIT_GERI_ALINIR[3.5 Set{id}]');
    expect(k.engel).toBe('Geri alındı');
  });
});
