// ===== Proje müdürü (sunucu: ProjeController; proje müdürü doğrudan sistem kullanıcısıdır) =====

import type { PaginatedList } from './common.model';

/** Atama penceresindeki aday aramasının en fazla sonuç sayısı (sunucu sınırı). */
export const PROJE_MUDURU_ADAY_EN_FAZLA = 50;

/** Proje listesi süzgecinin seçeneği: kapsamdaki projelerde müdür olan kullanıcı. */
export interface ProjeMuduruSecenegi {
  id: number;
  adSoyad: string;
}

/** Atama penceresinin kullanıcı adayı; aynı ad iki kişide rol adıyla ayırt edilir. */
export interface ProjeMuduruAdayi {
  id: number;
  adSoyad: string;
  rolAdi: string;
}

/**
 * Seçenekler ucunun kapsamı: proje listesinin isteğiyle aynı gönderilir; sunucu izni buna göre seçer ve seçenekleri
 * kapsamdaki projelerin müdürleriyle sınırlar.
 */
export interface ProjeMuduruSecenekKapsami {
  projeTipiId?: number;
  isSevkEdilen?: boolean;
}

/** `PUT api/proje/{id}/proje-muduru` gövdesi; `kullaniciId` null ise projenin müdürü kaldırılır. */
export interface ProjeMuduruAtaIstegi {
  kullaniciId: number | null;
}

/** Projeye elle müdür atamasının sonucu. */
export interface ProjeMuduruAtamaSonucu {
  projeId: number;
  /** Projenin güncel müdürü (kullanıcı); kaldırıldıysa null. */
  kullaniciId: number | null;
  kullaniciAdSoyad: string | null;
  /** Projenin çekide okunan adı bu kullanıcıya hatırlandı; aynı yazılışla gelen sonraki çekiler otomatik atanır. */
  yazilisHatirlandi: boolean;
}

/**
 * Ana çeki yüklemesinde müdür atamasının sonucu (sunucu ProjeMuduruDurumu). Sayılar API sözleşmesidir; değiştirilmez.
 * Yedek çekisi yüklemesinde alan 0 gelir.
 */
export enum ProjeMuduruDurumu {
  /** Çekideki ad tek bir kullanıcıyla eşleşti ve projeye atandı. */
  Atandi = 1,
  /** Çekideki ad sistemde kullanıcı olarak bulunamadı; atanmadı. */
  KullaniciBulunamadi = 2,
  /** Çekide geçerli bir proje müdürü yok; proje müdürsüz yüklendi (hata değildir). */
  CekideYok = 3,
  /** Projenin zaten bir müdürü vardı; çekideki ad onu değiştirmedi. */
  MevcutKorundu = 4,
  /** Çekideki ad birden çok kullanıcıyla eşleşti; atanmadı. */
  BirdenCokKullanici = 5,
}

// ===== Geçmiş projelere müdür doldurma (sunucu: ProjeMuduruGecmisDoldurma) =====

/** Bir uygulama çağrısında en fazla güncellenen proje sayısı (sunucu ProjeMuduruGecmisDoldurmaKurali.EnFazlaProje). */
export const PROJE_MUDURU_DOLDURMA_EN_FAZLA = 200;

/** Önizlemede projenin durumu (sunucu ProjeMuduruDoldurmaDurumu). Sayılar API sözleşmesidir; değiştirilmez. */
export enum ProjeMuduruDoldurmaDurumu {
  /** Okunan ad tek bir kullanıcıyla eşleşti; uygulamada projeye atanır. */
  Atanacak = 1,
  /** Projenin müdürü zaten var; dokunulmaz. */
  ZatenAtanmis = 2,
  /** Çeki dosyası kaydı yok ya da dosya diskte yok. */
  DosyaYok = 3,
  /** Dosya açıldı ama müdür etiketi ya da geçerli ad yok. */
  SatirYok = 4,
  /** Dosya güvenli bir .xlsx değil ya da açılamadı. */
  Okunamadi = 5,
  /** Saha projesinin tek bir kaynak normal projesi yok ya da kaynağın müdürü yok. */
  SahaKaynagiYok = 6,
  /** Okunan ad sistemde kullanıcı olarak bulunamadı. */
  KullaniciBulunamadi = 7,
  /** Okunan ad birden çok kullanıcıyla eşleşti. */
  BirdenCokKullanici = 8,
}

/** Adın okunduğu kaynak (sunucu ProjeMuduruDoldurmaKaynagi). Sayılar API sözleşmesidir; değiştirilmez. */
export enum ProjeMuduruDoldurmaKaynagi {
  AnaCeki = 1,
  Revizyon = 2,
  /** Projede kayıtlı ham ad izi. */
  HamMetin = 3,
  /** Saha projesinin tek kaynak normal projesinin müdürü. */
  KaynakProje = 4,
}

/** Kullanıcının nasıl bulunduğu (sunucu ProjeMuduruEslesmeTuru). Sayılar API sözleşmesidir; değiştirilmez. */
export enum ProjeMuduruEslesmeTuru {
  /** Okunan ad bir kullanıcının adı soyadıyla eşleşti. */
  AdSoyad = 1,
  /** Okunan yazılış daha önce elle atamada bu kullanıcıya hatırlanmıştı. */
  HatirlananYazilis = 2,
  /** Saha projesinin kaynak projesinin müdürü. */
  KaynakProje = 3,
}

/** Önizlemenin bir proje satırı. */
export interface ProjeMuduruDoldurmaSatiri {
  projeId: number;
  projeNo: string;
  projeTipiId: number;
  durum: ProjeMuduruDoldurmaDurumu;
  /** Adın kaynağı ya da başarısız satırda durumu belirleyen dosya kaynağı; aksi hâlde null. */
  kaynak: ProjeMuduruDoldurmaKaynagi | null;
  /** Okunan adın görünen biçimi; yoksa null. */
  okunanAd: string | null;
  /** Atanacak (ya da zaten atanmış) kullanıcı; yoksa null. */
  kullaniciId: number | null;
  kullaniciAdSoyad: string | null;
  /** Kullanıcının nasıl bulunduğu; kullanıcı yoksa null. */
  eslesme: ProjeMuduruEslesmeTuru | null;
}

/** Bütün aday kümeden sayılan özet (sayfadan ve durum süzgecinden bağımsız). */
export interface ProjeMuduruDoldurmaOzeti {
  toplamProje: number;
  atanacak: number;
  zatenAtanmis: number;
  dosyaYok: number;
  satirYok: number;
  okunamadi: number;
  sahaKaynagiYok: number;
  kullaniciBulunamadi: number;
  birdenCokKullanici: number;
}

/** Önizleme yanıtı: özet, uygulamaya geri gönderilecek plan özeti ve sayfalı satırlar. */
export interface ProjeMuduruDoldurmaOnizlemesi {
  ozet: ProjeMuduruDoldurmaOzeti;
  planOzeti: string;
  satirlar: PaginatedList<ProjeMuduruDoldurmaSatiri>;
}

/**
 * Önizleme isteği: `durum` yalnız sayfalanan satırları süzer, özeti değiştirmez. Sunucu taranan planı kullanıcı başına
 * kısa süre önbellekte tutar; `yenile` true ise dosyalar yeniden taranır, değilse sayfa/süzgeç son taramadan döner.
 */
export interface ProjeMuduruDoldurmaSuzgeci {
  sayfa?: number;
  boyut?: number;
  durum?: ProjeMuduruDoldurmaDurumu | null;
  yenile?: boolean;
}

/** `POST api/proje/proje-muduru-gecmis-doldurma` gövdesi. */
export interface ProjeMuduruDoldurIstegi {
  planOzeti: string;
  /** 1–200; verilmezse sunucu 200 kullanır. */
  enFazlaProje?: number;
}

/** Uygulama sonucu. */
export interface ProjeMuduruDoldurmaSonucu {
  guncellenenProje: number;
  /** Sınır yüzünden işlenmeyen atanacak proje sayısı; sıfırdan büyükse önizleme yeniden alınır. */
  kalanAtanacak: number;
}
