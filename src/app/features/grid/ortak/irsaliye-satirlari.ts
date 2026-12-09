import { projeTipiBaglami } from '../../../core/constants/proje-tipi';
import {
  IRSALIYE_SINIRI,
  IrsaliyeSepeti,
  irsaliyeMiktariCoz,
  kalemEngeli,
  kalemKayitMiktari,
  kayitKalanMiktari,
  kayitMiktarMetni,
  kayitMiktariCoz,
  sepetKalanMiktari,
  sepetKalemHatasi,
  sepetKayitHatasi,
  yeniSevkVar,
} from './irsaliye-sepeti';

/**
 * Sepetin ekrana hazır satırları: Seçilenler çekmecesi ve İrsaliye penceresinin "İrsaliyedeki ürünler" bölümü aynı
 * satır modelini, aynı doğrulamayı ve aynı metinleri kullanır. Miktarın tek kaynağı sepettir (Grid Sahası ekranı);
 * buradaki her şey sepetten türetilir, durum tutulmaz.
 */

/** Çeviri işlevi (anahtar → metin); bileşen `TranslationService.translate` verir. */
export type IrsaliyeCevirici = (anahtar: string) => string;

/**
 * İrsaliyesiz kayıttan gönderilecek miktar kutusu (ürün satırıyla gelen ya da listeden eklenen kayıt). Varsayılan kaydın
 * tamamı; azı yazılırsa gönderilmeyen kısmın sevki geri alınır ve Grid'de bekler (GN-43).
 */
export interface IrsaliyeKayitKutusu {
  readonly kayitId: number;
  /** Satırda birden çok kayıt varsa kutunun başlığı ("Sevk kaydı #12"); tek kayıtta null. */
  readonly etiket: string | null;
  readonly birim: string;
  readonly metin: string;
  /** "Kayıt miktarı: 5 Adet". */
  readonly tamamiMetni: string;
  /** "Gönderilmeyen 2 Adet sevkten geri alınır, Grid'de bekler": tamamından az yazıldıysa; değilse null. */
  readonly kalanMetni: string | null;
  /** Kutunun miktar hatası (çeviri anahtarı) ya da null. */
  readonly hata: string | null;
}

/** Sepet kalemi (ürün satırı) + ekrana hazır metinler ve durumlar. */
export interface IrsaliyeKalemSatiri {
  readonly cekiSatiriId: number;
  readonly projeNo: string;
  readonly tipAdi: string;
  readonly sandikNo: string;
  readonly siraNo: number;
  readonly barkodNo: string;
  readonly urun: string;
  readonly birim: string;
  readonly yeniSevk: boolean;
  readonly girebilirMetni: string;
  readonly miktarMetni: string;
  /** Yeni sevk kutusunun kendi miktar hatası (çeviri anahtarı) ya da null; `hata` satırın ilk hatasıdır. */
  readonly miktarHatasi: string | null;
  /** "Kalan 2,5 Adet Grid'de bekler": yazılan miktar tamamından azsa; değilse null. */
  readonly kalanMetni: string | null;
  readonly irsaliyesizVar: boolean;
  readonly irsaliyesizMetni: string;
  readonly irsaliyesizEkle: boolean;
  /** Gönderilecek irsaliyesiz kayıtların miktar kutuları (yalnız gönderilecekken ve miktarı biliniyorsa). */
  readonly kayitKutulari: readonly IrsaliyeKayitKutusu[];
  /** Sepete alındıktan sonra satırda beliren irsaliyesiz kayıt sayısı (elle eklenir). */
  readonly yeniIrsaliyesizSayisi: number;
  /** Miktar ya da içerik hatası (çeviri anahtarı). */
  readonly hata: string | null;
  /** Yeni sevkin sunucu engeli (liste yenilenince gelen) ya da son gönderimin engeli. */
  readonly engel: string | null;
}

/** Listeden eklenen irsaliyesiz kayıt + ekrana hazır metinler ve durumlar. */
export interface IrsaliyeKayitSatiri {
  readonly kayitId: number;
  readonly projeNo: string;
  readonly tipAdi: string;
  readonly sandikNo: string;
  readonly barkodNo: string;
  readonly urun: string;
  readonly kutu: IrsaliyeKayitKutusu;
  readonly engel: string | null;
  /** 403 sonrası denetimde bulunamadıysa ya da yazılan miktar geçersizse hata anahtarı. */
  readonly hata: string | null;
}

/** Ekran dilinde sayı (en çok 4 ondalık). */
export function irsaliyeSayiMetni(deger: number, dil: string): string {
  return deger.toLocaleString(dil === 'en' ? 'en-US' : 'tr-TR', { maximumFractionDigits: IRSALIYE_SINIRI.ondalik });
}

function kayitKutusu(
  sepet: IrsaliyeSepeti,
  kayitId: number,
  tamami: number,
  birim: string,
  coklu: boolean,
  dil: string,
  cevir: IrsaliyeCevirici,
): IrsaliyeKayitKutusu {
  const metinler = sepet.kayitMiktarlari;
  const sonuc = kayitMiktariCoz(metinler, kayitId, tamami, dil);
  const kalan = kayitKalanMiktari(metinler, kayitId, tamami, dil);
  return {
    kayitId,
    etiket: coklu ? cevir('GRID_SAHA.IRS_KAYIT_NO').replace('{id}', String(kayitId)) : null,
    birim,
    metin: kayitMiktarMetni(metinler, kayitId, tamami, dil),
    tamamiMetni: `${irsaliyeSayiMetni(tamami, dil)} ${birim}`,
    kalanMetni: kalan === null ? null
      : cevir('GRID_SAHA.IRS_KAYIT_GERI_ALINIR').replace('{n}', `${irsaliyeSayiMetni(kalan, dil)} ${birim}`),
    hata: sonuc.gecerli ? null : sonuc.hata,
  };
}

/**
 * Sepetin ürün satırları. `engeller` son gönderimin engel haritasıdır (`s<cekiSatiriId>` / `k<kayitId>` → mesaj);
 * yoksa yeni sevki olmayan satırda sunucunun liste engeli gösterilir.
 */
export function irsaliyeKalemSatirlari(
  sepet: IrsaliyeSepeti,
  engeller: ReadonlyMap<string, string>,
  dil: string,
  cevir: IrsaliyeCevirici,
): IrsaliyeKalemSatiri[] {
  return sepet.kalemler.map((k) => {
    const yeni = yeniSevkVar(k);
    const kalan = sepetKalanMiktari(k, dil);
    const coklu = k.irsaliyesizKayitIdler.length > 1;
    const kutular = k.irsaliyesizEkle
      ? k.irsaliyesizKayitIdler.flatMap((id) => {
        const tamami = kalemKayitMiktari(k, id);
        return tamami === null ? [] : [kayitKutusu(sepet, id, tamami, k.birim, coklu, dil, cevir)];
      })
      : [];
    const miktar = yeni ? irsaliyeMiktariCoz(k.miktarMetni, k.girebilir, dil) : null;
    return {
      cekiSatiriId: k.cekiSatiriId,
      projeNo: k.projeNo,
      tipAdi: projeTipiBaglami(k.projeTipiId).ad,
      sandikNo: k.sandikNo,
      siraNo: k.siraNo,
      barkodNo: k.barkodNo,
      urun: k.urun,
      birim: k.birim,
      yeniSevk: yeni,
      girebilirMetni: `${irsaliyeSayiMetni(k.girebilir, dil)} ${k.birim}`,
      miktarMetni: k.miktarMetni,
      miktarHatasi: miktar && !miktar.gecerli ? miktar.hata : null,
      kalanMetni: kalan === null ? null
        : cevir('GRID_SAHA.IRS_KALAN_BEKLER').replace('{n}', `${irsaliyeSayiMetni(kalan, dil)} ${k.birim}`),
      irsaliyesizVar: k.irsaliyesizKayitIdler.length > 0,
      // Miktar bilinmiyorsa (satırda yeni kayıt belirdi) kayıt sayısı yazılır.
      irsaliyesizMetni: k.irsaliyesizMiktar === null
        ? cevir('GRID_SAHA.IRS_IRSALIYESIZ_KAYIT_DE_EKLE').replace('{n}', String(k.irsaliyesizKayitIdler.length))
        : cevir('GRID_SAHA.IRS_IRSALIYESIZ_DE_EKLE')
          .replace('{n}', `${irsaliyeSayiMetni(k.irsaliyesizMiktar, dil)} ${k.birim}`),
      irsaliyesizEkle: k.irsaliyesizEkle,
      kayitKutulari: kutular,
      yeniIrsaliyesizSayisi: k.yeniIrsaliyesizKayitIdler.length,
      hata: sepetKalemHatasi(k, dil, sepet.kayitMiktarlari),
      engel: kalemEngeli(k, engeller) ?? (yeni ? null : k.engel),
    };
  });
}

/** Sepetin listeden eklenen irsaliyesiz kayıtları (varsayılan miktar kaydın tamamı). */
export function irsaliyeKayitSatirlari(
  sepet: IrsaliyeSepeti,
  engeller: ReadonlyMap<string, string>,
  dil: string,
  cevir: IrsaliyeCevirici,
): IrsaliyeKayitSatiri[] {
  return sepet.kayitlar.map((k) => ({
    kayitId: k.kayitId,
    projeNo: k.projeNo,
    tipAdi: projeTipiBaglami(k.projeTipiId).ad,
    sandikNo: k.sandikNo,
    barkodNo: k.barkodNo,
    urun: k.urun,
    kutu: kayitKutusu(sepet, k.kayitId, k.miktar, k.birim, false, dil, cevir),
    engel: engeller.get(`k${k.kayitId}`) ?? null,
    hata: sepetKayitHatasi(k, dil, sepet.kayitMiktarlari),
  }));
}
