import { ProjeTipi } from '../../../core/constants/enums';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import type { IzinOkuyucu } from '../../../core/services/permission.service';
import { ProjeMuduruDurumu } from '../../../shared/models';
import {
  cekiYuklemeMuduruBildirimi,
  gecmisDoldurulabilir,
  projeMuduruAtanabilir,
  projeMuduruHucresi,
  projeOkunabilir,
  revizyonMuduruFarki,
} from './proje-muduru';

describe('proje-muduru yardımcıları', () => {
  const izinler = (okuma: string[], yazma: string[] = []): IzinOkuyucu => ({
    hasAccess: (kod) => okuma.includes(kod) || yazma.includes(kod),
    canWrite: (kod) => yazma.includes(kod),
  });

  describe('projeMuduruHucresi', () => {
    it('atanmış kullanıcı adı ve yalnız farklıysa çekideki ad', () => {
      expect(projeMuduruHucresi({ projeMuduru: 'Deniz Örnek', cekidekiProjeMuduru: 'D. ORNEK' }))
        .toEqual({ ad: 'Deniz Örnek', cekideki: 'D. ORNEK' });
      expect(projeMuduruHucresi({ projeMuduru: 'Deniz Örnek', cekidekiProjeMuduru: ' Deniz Örnek ' }))
        .toEqual({ ad: 'Deniz Örnek', cekideki: null });
    });

    it('müdür atanmamışsa ad null, çekideki ad izi kalır; boşluklar yok sayılır', () => {
      expect(projeMuduruHucresi({ projeMuduru: null, cekidekiProjeMuduru: 'D. ORNEK' }))
        .toEqual({ ad: null, cekideki: 'D. ORNEK' });
      expect(projeMuduruHucresi({ projeMuduru: '  ', cekidekiProjeMuduru: null })).toEqual({ ad: null, cekideki: null });
    });
  });

  describe('projeOkunabilir / projeMuduruAtanabilir (sunucu ProjectRead + proje-mudurleri W)', () => {
    it('normal proje: aktif projeler, sandık yönetimi, sevk edilen, depo, Grid, 3K ya da sahaya aktarma okuması', () => {
      for (const kod of [YETKI.PROJE.AKTIF_PROJELER, YETKI.SANDIK.YONETIMI, YETKI.PROJE.SEVK_EDILEN, YETKI.DEPO_DURUMU,
        YETKI.SANDIK.GRID_MODULU, YETKI.SANDIK.UCK_MODULU, YETKI.SAHA.SAHAYA_AKTAR]) {
        expect(projeOkunabilir(ProjeTipi.Normal, izinler([kod]))).withContext(kod).toBeTrue();
      }
      expect(projeOkunabilir(ProjeTipi.Normal, izinler([YETKI.SAHA.YONETIMI]))).toBeFalse();
    });

    it('saha/yedek projesi kendi tipinin izinlerine bakar; aktif projeler okuması yetmez', () => {
      expect(projeOkunabilir(ProjeTipi.Saha, izinler([YETKI.PROJE.AKTIF_PROJELER]))).toBeFalse();
      expect(projeOkunabilir(ProjeTipi.Saha, izinler([YETKI.SAHA.YONETIMI]))).toBeTrue();
      expect(projeOkunabilir(ProjeTipi.Yedek, izinler([YETKI.SAHA.YONETIMI]))).toBeFalse();
      expect(projeOkunabilir(ProjeTipi.Yedek, izinler([YETKI.YEDEK.YONETIMI]))).toBeTrue();
      expect(projeOkunabilir(ProjeTipi.Yedek, izinler([YETKI.PROJE.SEVK_EDILEN]))).toBeTrue();
    });

    it('atama proje-mudurleri W, proje-tum-projeler R ve projenin okuma iznini birlikte ister', () => {
      const okuma = [YETKI.PROJE.AKTIF_PROJELER, YETKI.PROJE.TUM_PROJELER];
      expect(projeMuduruAtanabilir(ProjeTipi.Normal, izinler(okuma, [YETKI.PROJE_MUDURLERI]))).toBeTrue();
      expect(projeMuduruAtanabilir(ProjeTipi.Normal, izinler([...okuma, YETKI.PROJE_MUDURLERI])))
        .withContext('proje-mudurleri R yetmez').toBeFalse();
      expect(projeMuduruAtanabilir(ProjeTipi.Normal, izinler([YETKI.PROJE.AKTIF_PROJELER], [YETKI.PROJE_MUDURLERI])))
        .withContext('proje-tum-projeler R eksik').toBeFalse();
      expect(projeMuduruAtanabilir(ProjeTipi.Normal, izinler([YETKI.PROJE.TUM_PROJELER], [YETKI.PROJE_MUDURLERI])))
        .withContext('projenin okuma izni eksik').toBeFalse();
    });
  });

  describe('gecmisDoldurulabilir', () => {
    it('proje-mudurleri W ve proje-tum-projeler R birlikte; proje tipi okuması aranmaz', () => {
      expect(gecmisDoldurulabilir(izinler([YETKI.PROJE.TUM_PROJELER], [YETKI.PROJE_MUDURLERI]))).toBeTrue();
      expect(gecmisDoldurulabilir(izinler([YETKI.PROJE.TUM_PROJELER, YETKI.PROJE_MUDURLERI]))).toBeFalse();
      expect(gecmisDoldurulabilir(izinler([], [YETKI.PROJE_MUDURLERI]))).toBeFalse();
    });
  });

  describe('cekiYuklemeMuduruBildirimi', () => {
    const sonuc = (durum: number, cekideki: string | null, kullanici: string | null = null) => ({
      projeMuduruDurumu: durum as ProjeMuduruDurumu, projeMuduruAdi: cekideki,
      projeMuduruKullaniciAdSoyad: kullanici, mesaj: 'Sunucu mesajı',
    });

    it('1 ve 4 atanmış kullanıcının adıyla bilgi', () => {
      expect(cekiYuklemeMuduruBildirimi(sonuc(1, 'D. ORNEK', 'Deniz Örnek')))
        .toEqual({ tur: 'bilgi', anahtar: 'PROJE_MUDURU.CEKI_ATANDI', ad: 'Deniz Örnek' });
      expect(cekiYuklemeMuduruBildirimi(sonuc(4, 'D. ORNEK', 'Ece Deneme')))
        .toEqual({ tur: 'bilgi', anahtar: 'PROJE_MUDURU.CEKI_KORUNDU', ad: 'Ece Deneme' });
    });

    it('2 ve 5 çekideki adla uyarı; çekideki ad yoksa sunucu mesajı', () => {
      expect(cekiYuklemeMuduruBildirimi(sonuc(2, 'D. ORNEK')))
        .toEqual({ tur: 'uyari', anahtar: 'PROJE_MUDURU.CEKI_BULUNAMADI', ad: 'D. ORNEK' });
      expect(cekiYuklemeMuduruBildirimi(sonuc(5, ' Ece Deneme ')))
        .toEqual({ tur: 'uyari', anahtar: 'PROJE_MUDURU.CEKI_BIRDEN_COK', ad: 'Ece Deneme' });
      expect(cekiYuklemeMuduruBildirimi(sonuc(5, null))).toEqual({ tur: 'sunucu', mesaj: 'Sunucu mesajı' });
    });

    it('3 sunucu mesajıyla uyarı', () => {
      expect(cekiYuklemeMuduruBildirimi(sonuc(3, null))).toEqual({ tur: 'sunucu', mesaj: 'Sunucu mesajı' });
    });

    it('yedek yüklemesi (0), bilinmeyen durum ya da kullanıcı adı olmayan bilgi bildirim üretmez', () => {
      expect(cekiYuklemeMuduruBildirimi(sonuc(0, null))).toBeNull();
      expect(cekiYuklemeMuduruBildirimi(sonuc(9, 'Deniz Örnek', 'Deniz Örnek'))).toBeNull();
      expect(cekiYuklemeMuduruBildirimi(sonuc(1, 'Deniz Örnek', '  '))).toBeNull();
    });
  });

  describe('revizyonMuduruFarki', () => {
    const farkli = (cekideki: string | null, kayitli: string | null) =>
      ({ projeMuduruFarkli: true, cekidekiProjeMuduru: cekideki, kayitliProjeMuduru: kayitli });

    it('sunucu fark derse adları kırpılmış döner; boş ad null olur', () => {
      expect(revizyonMuduruFarki(farkli(' D. ORNEK ', 'Ece'))).toEqual({ cekideki: 'D. ORNEK', kayitli: 'Ece' });
      expect(revizyonMuduruFarki(farkli('D. ORNEK', ' '))).toEqual({ cekideki: 'D. ORNEK', kayitli: null });
      expect(revizyonMuduruFarki({ projeMuduruFarkli: true })).toEqual({ cekideki: null, kayitli: null });
    });

    it('fark yoksa ya da alan yoksa (eski görüntü) null', () => {
      expect(revizyonMuduruFarki({ projeMuduruFarkli: false, cekidekiProjeMuduru: 'A', kayitliProjeMuduru: 'B' }))
        .toBeNull();
      expect(revizyonMuduruFarki({})).toBeNull();
    });
  });
});
