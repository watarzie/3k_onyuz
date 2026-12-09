import { ProjeTipi } from '../../../core/constants/enums';
import { projeTipiBaglami } from '../../../core/constants/proje-tipi';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import type { IzinOkuyucu } from '../../../core/services/permission.service';
import {
  CekiRevizyonOnizlemeSonuc,
  CekiYuklemeResultDto,
  ProjeDto,
  ProjeMuduruDurumu,
} from '../../../shared/models/index';

/** Proje listesindeki "Proje Müdürü" hücresinin hazır görünümü. */
export interface ProjeMuduruHucresi {
  /** Atanmış kullanıcının adı soyadı; müdür atanmamışsa null (ekranda "—"). */
  readonly ad: string | null;
  /** Çekide okunan ham ad; yalnız atanmış addan farklıysa (ya da atanmamışsa) dolu, ikincil metin olarak gösterilir. */
  readonly cekideki: string | null;
}

/** Hücreyi `projeMuduru` (atanmış kullanıcı) ve `cekidekiProjeMuduru` (çekideki ham ad izi) alanlarından kurar. */
export function projeMuduruHucresi(proje: Pick<ProjeDto, 'projeMuduru' | 'cekidekiProjeMuduru'>): ProjeMuduruHucresi {
  const ad = proje.projeMuduru?.trim() || null;
  const ham = proje.cekidekiProjeMuduru?.trim() || null;
  return { ad, cekideki: ham && ham !== ad ? ham : null };
}

/**
 * Projeyi okuma: sunucudaki `ProjectRead` politikasının aynası (RequestMenuPermissionResolver.ProjectPolicy). Normal
 * projede aktif/sevk edilen proje, sandık yönetimi, depo, Grid, 3K ya da sahaya aktarma okuma izni; saha/yedek projede
 * tipin proje yönetimi, sandıklar, Grid, 3K izni ya da sevk edilen, depo, sahaya aktarma okuma izni.
 */
export function projeOkunabilir(projeTipiId: number, izinler: IzinOkuyucu): boolean {
  const tip = projeTipiBaglami(projeTipiId);
  const kodlar = tip.tip === ProjeTipi.Normal
    ? [YETKI.PROJE.AKTIF_PROJELER, YETKI.SANDIK.YONETIMI, YETKI.PROJE.SEVK_EDILEN, YETKI.DEPO_DURUMU,
      tip.yetki.gridModulu, tip.yetki.ucKModulu, YETKI.SAHA.SAHAYA_AKTAR]
    : [tip.yetki.projeYonetimi, tip.yetki.sandiklar, tip.yetki.gridModulu, tip.yetki.ucKModulu,
      YETKI.PROJE.SEVK_EDILEN, YETKI.DEPO_DURUMU, YETKI.SAHA.SAHAYA_AKTAR];
  return kodlar.some((kod) => izinler.hasAccess(kod));
}

/**
 * Projenin müdürünü atama/kaldırma (`PUT api/proje/{id}/proje-muduru`): sunucu projenin gerçek tipinin proje
 * okuma iznini, proje-mudurleri W'yi VE proje-tum-projeler R'yi birlikte ister (atama görünürlük dağıtır).
 */
export function projeMuduruAtanabilir(projeTipiId: number, izinler: IzinOkuyucu): boolean {
  return gecmisDoldurulabilir(izinler) && projeOkunabilir(projeTipiId, izinler);
}

/**
 * Geçmiş projelere müdür doldurma (`proje-muduru-gecmis-doldurma` uçları): sunucu proje-mudurleri W ve
 * proje-tum-projeler R'yi birlikte ister; proje tipinden bağımsızdır.
 */
export function gecmisDoldurulabilir(izinler: IzinOkuyucu): boolean {
  return izinler.canWrite(YETKI.PROJE_MUDURLERI) && izinler.hasAccess(YETKI.PROJE.TUM_PROJELER);
}

/**
 * Çeki yüklemesinden sonra gösterilecek müdür bildirimi: `bilgi` başarı mesajının ardından bilgi, `uyari` başarının
 * ardından uyarı (ikisi de çevrilmiş metin, `{ad}` düz metinle), `sunucu` yalnız sunucu mesajıyla uyarı.
 */
export type CekiMuduruBildirimi =
  | { readonly tur: 'bilgi' | 'uyari'; readonly anahtar: string; readonly ad: string }
  | { readonly tur: 'sunucu'; readonly mesaj: string };

/**
 * Ana çeki yükleme yanıtının müdür bildirimi: 1 Atandı ve 4 Mevcut korundu → atanmış kullanıcının adıyla bilgi;
 * 2 Kullanıcı bulunamadı ve 5 Birden çok kullanıcı → çekideki adla uyarı (ad yoksa sunucu mesajı); 3 Çekide yok →
 * sunucu mesajı olduğu gibi uyarı. Yedek yüklemesinde (durum 0), bilinmeyen durumda ya da adsız bilgide bildirim yok.
 */
export function cekiYuklemeMuduruBildirimi(
  sonuc: Pick<CekiYuklemeResultDto, 'projeMuduruDurumu' | 'projeMuduruAdi' | 'projeMuduruKullaniciAdSoyad' | 'mesaj'>,
): CekiMuduruBildirimi | null {
  const kullanici = sonuc.projeMuduruKullaniciAdSoyad?.trim();
  const cekideki = sonuc.projeMuduruAdi?.trim();
  const uyari = (anahtar: string): CekiMuduruBildirimi =>
    cekideki ? { tur: 'uyari', anahtar, ad: cekideki } : { tur: 'sunucu', mesaj: sonuc.mesaj };
  switch (sonuc.projeMuduruDurumu) {
    case ProjeMuduruDurumu.Atandi:
      return kullanici ? { tur: 'bilgi', anahtar: 'PROJE_MUDURU.CEKI_ATANDI', ad: kullanici } : null;
    case ProjeMuduruDurumu.MevcutKorundu:
      return kullanici ? { tur: 'bilgi', anahtar: 'PROJE_MUDURU.CEKI_KORUNDU', ad: kullanici } : null;
    case ProjeMuduruDurumu.KullaniciBulunamadi: return uyari('PROJE_MUDURU.CEKI_BULUNAMADI');
    case ProjeMuduruDurumu.BirdenCokKullanici: return uyari('PROJE_MUDURU.CEKI_BIRDEN_COK');
    case ProjeMuduruDurumu.CekideYok: return { tur: 'sunucu', mesaj: sonuc.mesaj };
    default: return null;
  }
}

/** Revizyon ön izlemesindeki müdür farkının adları (boş ya da yoksa null). */
export interface RevizyonMuduruFarki {
  /** Revizyon çekisinde okunan ham ad. */
  readonly cekideki: string | null;
  /** Projeye atanmış kullanıcının adı soyadı; atanmamışsa null. */
  readonly kayitli: string | null;
}

/**
 * Revizyon ön izlemesinde müdür farkı kutusu: sunucu `projeMuduruFarkli` derse (çekideki ad atanmış kullanıcıyla
 * eşleşmiyor) adlarla birlikte döner. Revizyon müdürü değiştirmez; kutu adları ve elle atama yolunu söyler. Fark yoksa
 * ya da alan yoksa (eski görüntü) null.
 */
export function revizyonMuduruFarki(
  onizleme: Pick<CekiRevizyonOnizlemeSonuc, 'projeMuduruFarkli' | 'cekidekiProjeMuduru' | 'kayitliProjeMuduru'>,
): RevizyonMuduruFarki | null {
  if (onizleme.projeMuduruFarkli !== true) return null;
  return {
    cekideki: onizleme.cekidekiProjeMuduru?.trim() || null,
    kayitli: onizleme.kayitliProjeMuduru?.trim() || null,
  };
}
