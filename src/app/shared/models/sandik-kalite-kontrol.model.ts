import { sandikTarihMetni } from './sandik-durum.model';

// ===== Sandık kalite kontrol maddeleri (C-20, parametrik liste) =====
// Sunucu: SandikController `GET {sandikId}/kalite-kontrol` (sandığın proje tipinin 3K/sandık
// görme izni) ve `POST kalite-maddesi` (sandik-kalite-onayi W). Maddeler bütün proje tipleri için
// ortak, yönetilebilir bir listedir (`kalite-madde-tanimlari`, sandik-kalite-maddeleri W); bütün
// aktif maddeler işaretliyse sandık kalite onaylıdır. Madde sayısı sabit değildir: "x/N" paydası
// yanıttaki `toplamMadde` (kartta `kaliteMaddeToplam`).

/** Sunucunun aktif madde sınırları (`KaliteMaddeTanimKurali`): en az 1, en fazla 20 aktif madde. */
export const KALITE_MADDE_EN_FAZLA = 20;
export const KALITE_MADDE_BASLIK_EN_FAZLA = 200;
export const KALITE_MADDE_ACIKLAMA_EN_FAZLA = 1000;

/** Sandığın kontrol maddeleri ve kalite onayının bugünkü hâli (işaretleme yanıtı da budur). */
export interface SandikKaliteKontrolDto {
  sandikId: number;
  sandikNo: string;
  /**
   * Sandığın şu an geçerli bir kalite onayı var mı. Onaylı sandık, sonradan eklenen madde işaretsiz
   * olsa da onaylı kalır.
   */
  gecerliOnayVar: boolean;
  /** Geçerli işaretli aktif madde sayısı. */
  isaretliSayisi: number;
  /** Aktif madde sayısı ("x/N" paydası). */
  toplamMadde: number;
  /** Aktif maddeler, sıra sırasıyla. */
  maddeler: SandikKaliteMaddesiDto[];
}

/** Tek kontrol maddesi (aktif tanım); işaretleyen ve tarih yalnız geçerli işaretli maddede dolu. */
export interface SandikKaliteMaddesiDto {
  /** Madde tanımı kimliği; işaretleme gövdesinin `maddeTanimId` alanı. */
  tanimId: number;
  /** Aktif maddeler arasındaki gösterim sırası (1'den başlar). */
  sira: number;
  baslik: string;
  aciklama: string | null;
  isaretli: boolean;
  isaretleyenAdi: string | null;
  isaretTarihi: string | null;
}

/**
 * `POST kalite-maddesi` gövdesi. Onaylı sandıkta işaret kaldırmak onayı da kaldırır; o durumda
 * gerekçe zorunludur (sunucu sınırı `SANDIK_KALITE_GEREKCE_EN_FAZLA`).
 */
export interface SandikKaliteMaddesiIsaretleDto {
  sandikId: number;
  maddeTanimId: number;
  isaretli: boolean;
  gerekce?: string | null;
}

/** Kalite kontrol maddesi tanımı (aktif listede); tanım uçlarının yanıtı, sıra sırasıyla. */
export interface KaliteMaddeTanimiDto {
  id: number;
  baslik: string;
  aciklama: string | null;
  sira: number;
}

/** Tanım ekleme/düzenleme gövdesi (başlık zorunlu ≤200, açıklama isteğe bağlı ≤1000). */
export interface KaliteMaddeTanimiKaydetDto {
  baslik: string;
  aciklama?: string | null;
}

/**
 * İşaretsiz kutunun neden kapalı olduğu: `sevkli` sevk edilmiş ya da kilitli sandıkta yeni işaret
 * konmaz; `son-madde` listeyi tamamlayacak madde sandık kapanmadan işaretlenemez (sunucu 400).
 * İşaretli kutu her zaman kaldırılabilir.
 */
export type SandikKaliteMaddeKilidi = 'sevkli' | 'son-madde';

/** Ekranın hazır satırı (şablonda hesap yapılmaz). */
export interface SandikKaliteMaddeSatiri {
  tanimId: number;
  sira: number;
  baslik: string;
  aciklama: string | null;
  /** Kutunun gösterdiği hâl: istek sürerken hedeflenen, sonra sunucunun döndürdüğü. */
  isaretli: boolean;
  /** Bu maddenin isteği sürüyor. */
  bekliyor: boolean;
  /** "İşaretleyen · tarih"; işaretsiz maddede ya da bilgi yoksa null. */
  isaretBilgisi: string | null;
  kilit: SandikKaliteMaddeKilidi | null;
}

/** Satırların hesaplandığı sandık bağlamı. */
export interface SandikKaliteMaddeBaglami {
  /** Sandık Kapandı (durumId 3). */
  sandikKapandi: boolean;
  /** Sevk edilmiş ya da kilitli sandık: işaretsiz kutular kapalı. */
  yeniIsaretKapali: boolean;
  /** Süren istek: hangi madde, hangi hâle. */
  bekleyen: { maddeTanimId: number; isaretli: boolean } | null;
}

function dolu(metin: string | null | undefined): string | null {
  const kirpik = metin?.trim();
  return kirpik ? kirpik : null;
}

/**
 * Maddeleri sıra sırasıyla ekran satırlarına çevirir. Kilitler sunucunun döndürdüğü hâlden
 * hesaplanır (karar sunucunundur; kapalı kutu yalnız boşuna istek atılmasın diyedir): sandık
 * kapanmadan, listeyi tamamlayacak (işaretli ≥ N−1 iken) işaretsiz madde kilitlidir.
 */
export function sandikKaliteMaddeSatirlari(
  kontrol: Pick<SandikKaliteKontrolDto, 'isaretliSayisi' | 'toplamMadde' | 'maddeler'>,
  baglam: SandikKaliteMaddeBaglami,
): SandikKaliteMaddeSatiri[] {
  const sonMaddeBekliyor = kontrol.isaretliSayisi >= kontrol.toplamMadde - 1;
  return [...kontrol.maddeler]
    .sort((a, b) => a.sira - b.sira)
    .map((m) => {
      const bekliyor = baglam.bekleyen?.maddeTanimId === m.tanimId;
      let kilit: SandikKaliteMaddeKilidi | null = null;
      if (!m.isaretli) {
        if (baglam.yeniIsaretKapali) kilit = 'sevkli';
        else if (!baglam.sandikKapandi && sonMaddeBekliyor) kilit = 'son-madde';
      }
      const parcalar = m.isaretli
        ? [dolu(m.isaretleyenAdi), sandikTarihMetni(m.isaretTarihi)].filter((p): p is string => !!p)
        : [];
      return {
        tanimId: m.tanimId,
        sira: m.sira,
        baslik: m.baslik,
        aciklama: dolu(m.aciklama),
        isaretli: bekliyor ? baglam.bekleyen!.isaretli : m.isaretli,
        bekliyor,
        isaretBilgisi: parcalar.length ? parcalar.join(' · ') : null,
        kilit,
      };
    });
}

/** Onaysız sandıkta bütün aktif maddeler geçerli işaretli mi ("Onayı tamamla"nın veri koşulu). */
export function sandikKaliteMaddeleriTamamMi(
  kontrol: Pick<SandikKaliteKontrolDto, 'isaretliSayisi' | 'toplamMadde' | 'gecerliOnayVar'>,
): boolean {
  return !kontrol.gecerliOnayVar && kontrol.toplamMadde > 0 &&
    kontrol.isaretliSayisi >= kontrol.toplamMadde;
}
