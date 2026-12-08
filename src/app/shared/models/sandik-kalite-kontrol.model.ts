import { SandikKaliteDurumu, SandikKaliteMaddeSonucu } from '../../core/constants/enums';
import { YETKI } from '../../core/constants/yetki-kodlari';
import { sandikTarihMetni } from './sandik-durum.model';

// ===== Sandık kalite kontrol maddeleri (C-20 parametrik liste, C-21 madde sonucu) =====
// Sunucu: SandikController `GET {sandikId}/kalite-kontrol` (sandığın proje tipinin 3K/sandık
// görme izni) ve `POST kalite-maddesi` (sandik-kalite-onayi W); Günlük Sandık Takibi'nin
// `GET gunluk-sandik-takibi/sandik/{id}/kalite` ucu da aynı DTO'yu döner. Her madde "Uygun" ya da
// "Uygun değil" (açıklama zorunlu) sonucu alır; bütün aktif maddeler Uygun olunca sandık kalite
// onaylıdır. Madde sayısı sabit değildir: "x/N" paydası yanıttaki `toplamMadde`.

/** Sunucunun aktif madde sınırları (`KaliteMaddeTanimKurali`): en az 1, en fazla 20 aktif madde. */
export const KALITE_MADDE_EN_FAZLA = 20;
export const KALITE_MADDE_BASLIK_EN_FAZLA = 200;
export const KALITE_MADDE_ACIKLAMA_EN_FAZLA = 1000;
/** Sunucudaki `SandikKaliteMaddeKurali.UygunsuzlukAciklamasiEnFazla` (kırpılmış metin). */
export const SANDIK_KALITE_UYGUNSUZLUK_EN_FAZLA = 500;

/** Sandığın kontrol maddeleri ve kalite onayının bugünkü hâli (işaretleme yanıtı da budur). */
export interface SandikKaliteKontrolDto {
  sandikId: number;
  sandikNo: string;
  /**
   * Sandığın şu an geçerli bir kalite onayı var mı. Onaylı sandık, sonradan eklenen madde sonuçsuz
   * olsa da onaylı kalır.
   */
  gecerliOnayVar: boolean;
  /** Sunucunun hesapladığı kalite durumu; açık sandıkta boş. */
  kaliteDurumu: SandikKaliteDurumu | null;
  /** Geçerli Uygun aktif madde sayısı ("x/N" payı). */
  uygunSayisi: number;
  /** Geçerli Uygun değil aktif madde sayısı. */
  uygunsuzSayisi: number;
  /** Aktif madde sayısı ("x/N" paydası). */
  toplamMadde: number;
  /** Aktif maddeler, sıra sırasıyla. */
  maddeler: SandikKaliteMaddesiDto[];
}

/**
 * Tek kontrol maddesi (aktif tanım). Sonuç, uygunsuzluk açıklaması, işaretleyen ve tarih yalnız
 * geçerli sonucu olan maddede dolu; açıklama yalnız Uygun değil sonucunda.
 */
export interface SandikKaliteMaddesiDto {
  /** Madde tanımı kimliği; işaretleme gövdesinin `maddeTanimId` alanı. */
  tanimId: number;
  /** Aktif maddeler arasındaki gösterim sırası (1'den başlar). */
  sira: number;
  baslik: string;
  aciklama: string | null;
  sonuc: SandikKaliteMaddeSonucu | null;
  uygunsuzlukAciklamasi: string | null;
  isaretleyenAdi: string | null;
  isaretTarihi: string | null;
}

/**
 * `POST kalite-maddesi` gövdesi. `sonuc` null sonucu kaldırır; onaylı sandıkta kaldırma onayı da
 * kaldırır ve gerekçe zorunludur (sunucu sınırı `SANDIK_KALITE_GEREKCE_EN_FAZLA`). Uygun değil
 * sonucunda uygunsuzluk açıklaması zorunludur; onaylı sandıkta onay düşer, gerekçe açıklamadan
 * üretilir (ayrı gerekçe gönderilmez).
 */
export interface SandikKaliteMaddesiIsaretleDto {
  sandikId: number;
  maddeTanimId: number;
  sonuc: SandikKaliteMaddeSonucu | null;
  uygunsuzlukAciklamasi?: string | null;
  gerekce?: string | null;
}

/**
 * Grid `POST {projeId}/sandiklar/{sandikId}/kalite-maddesi` gövdesi (C-23; sunucuda
 * `GridSandikKaliteMaddesiIsaretleCommand`): 3K gövdesinin aynısı, proje ve sandık rotadan gelir.
 */
export type GridSandikKaliteMaddesiIsaretleDto = Omit<SandikKaliteMaddesiIsaretleDto, 'sandikId'>;

/**
 * Kalite penceresinin bağlamı: hangi uçlar çağrılır ve yazma hangi izinle açılır.
 * - `3k`: 3K sandık listesi; `api/sandik` uçları, yazma `sandik-kalite-onayi` W.
 * - `grid`: Grid sandık görünümü (C-23); `api/grid/{projeId}/sandiklar/{sandikId}` uçları.
 *   Yazma sandığı Grid'in kapatmasını (`gridKapattiMi`), sandığın proje tipinin Grid R'sini
 *   (`gridMenuKod`, rotanın menü kodu) ve `grid-sandik-kalite-onayi` W'yi ister (sunucunun komut
 *   izniyle aynı).
 */
export type SandikKaliteBaglami =
  | { readonly tur: '3k' }
  | { readonly tur: 'grid'; readonly projeId: number; readonly gridMenuKod: string };

/** 3K sandık listesinin bağlamı (pencerenin varsayılanı). */
export const SANDIK_KALITE_3K_BAGLAMI: SandikKaliteBaglami = { tur: '3k' };

/** İzin denetiminin kullanılan kısmı (PermissionService). */
export interface SandikKaliteIzinDenetimi {
  hasAccess(kod: string): boolean;
  canWrite(kod: string): boolean;
}

/**
 * Bağlamda kontrol maddelerine sonuç verme ve onaylama izni (çağrılan komutun sunucudaki izni;
 * karar sunucunundur). Grid'de sandığı Grid kapatmadıysa false.
 */
export function sandikKaliteYazabilirMi(
  baglam: SandikKaliteBaglami, sandik: { gridKapattiMi?: boolean }, izin: SandikKaliteIzinDenetimi,
): boolean {
  if (baglam.tur === '3k') return izin.canWrite(YETKI.SANDIK.KALITE_ONAYI);
  return sandik.gridKapattiMi === true && izin.hasAccess(baglam.gridMenuKod) &&
    izin.canWrite(YETKI.SANDIK.GRID_SANDIK_KALITE_ONAYI);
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

/** Rozet ve hap tonu (uygulamanın hap renkleri). */
export type SandikKaliteTonu = 'success' | 'warning' | 'danger' | 'info' | 'secondary';

/** Kalite durumunun çeviri anahtarı ve tonu; boş durum "Sandık açık", bilinmeyen sayı ad olarak gösterilmez. */
export function sandikKaliteDurumGorunumu(
  durum: SandikKaliteDurumu | null | undefined,
): { anahtar: string; ton: SandikKaliteTonu } {
  switch (durum) {
    case null:
    case undefined:
      return { anahtar: 'KALITE_KONTROL.DURUM.SANDIK_ACIK', ton: 'secondary' };
    case SandikKaliteDurumu.OnayBekliyor:
      return { anahtar: 'KALITE_KONTROL.DURUM.ONAY_BEKLIYOR', ton: 'warning' };
    case SandikKaliteDurumu.DuzeltmeBekliyor:
      return { anahtar: 'KALITE_KONTROL.DURUM.DUZELTME_BEKLIYOR', ton: 'danger' };
    case SandikKaliteDurumu.Onaylandi:
      return { anahtar: 'KALITE_KONTROL.DURUM.ONAYLANDI', ton: 'success' };
    case SandikKaliteDurumu.OnaysizSevkEdildi:
      return { anahtar: 'KALITE_KONTROL.DURUM.ONAYSIZ_SEVK', ton: 'info' };
    default:
      return { anahtar: 'KALITE_KONTROL.DURUM.BILINMIYOR', ton: 'secondary' };
  }
}

/** Madde sonucunun çeviri anahtarı, tonu ve simgesi; sonuçsuz madde "Kontrol edilmedi". */
export function sandikKaliteMaddeSonucGorunumu(
  sonuc: SandikKaliteMaddeSonucu | null | undefined,
): { anahtar: string; ton: SandikKaliteTonu; ikon: string } {
  switch (sonuc) {
    case SandikKaliteMaddeSonucu.Uygun:
      return { anahtar: 'KALITE_KONTROL.UYGUN', ton: 'success', ikon: 'ri-checkbox-circle-fill' };
    case SandikKaliteMaddeSonucu.UygunDegil:
      return { anahtar: 'KALITE_KONTROL.UYGUN_DEGIL', ton: 'danger', ikon: 'ri-close-circle-fill' };
    default:
      return {
        anahtar: 'KALITE_KONTROL.KONTROL_EDILMEDI', ton: 'secondary', ikon: 'ri-checkbox-blank-circle-line',
      };
  }
}

/**
 * Seçeneğin neden kapalı olduğu: `sevkli` sevk edilmiş ya da kilitli sandıkta yeni sonuç verilmez;
 * `son-madde` listeyi tamamlayacak Uygun sandık kapanmadan verilemez (sunucu 400). Uygun değil
 * listeyi tamamlamaz, açık sandıkta da verilebilir. Sonuç her zaman kaldırılabilir.
 */
export type SandikKaliteMaddeKilidi = 'sevkli' | 'son-madde';

/** Ekranın hazır satırı (şablonda hesap yapılmaz). */
export interface SandikKaliteMaddeSatiri {
  tanimId: number;
  sira: number;
  baslik: string;
  aciklama: string | null;
  /** Gösterilen sonuç: istek sürerken hedeflenen, sonra sunucunun döndürdüğü. */
  sonuc: SandikKaliteMaddeSonucu | null;
  /** Uygun değil sonucunun açıklaması (yalnız Uygun değil sonucunda). */
  uygunsuzlukAciklamasi: string | null;
  /** Bu maddenin isteği sürüyor. */
  bekliyor: boolean;
  /** "İşaretleyen · tarih"; sonuçsuz maddede ya da bilgi yoksa null. */
  isaretBilgisi: string | null;
  /** "Uygun" seçeneğinin kilidi. */
  uygunKilidi: SandikKaliteMaddeKilidi | null;
  /** "Uygun değil" seçeneğinin kilidi (yalnız sevkli/kilitli sandıkta). */
  uygunDegilKilidi: 'sevkli' | null;
}

/** Süren madde isteği: hangi madde, hangi sonuca (null = kaldırma). */
export interface SandikKaliteBekleyenIstek {
  maddeTanimId: number;
  sonuc: SandikKaliteMaddeSonucu | null;
  uygunsuzlukAciklamasi?: string | null;
}

/** Satırların hesaplandığı sandık bağlamı. */
export interface SandikKaliteMaddeBaglami {
  /** Sandık Kapandı (durumId 3). */
  sandikKapandi: boolean;
  /** Sevk edilmiş ya da kilitli sandık: yeni sonuç verilmez. */
  yeniIsaretKapali: boolean;
  bekleyen: SandikKaliteBekleyenIstek | null;
}

function dolu(metin: string | null | undefined): string | null {
  const kirpik = metin?.trim();
  return kirpik ? kirpik : null;
}

/** "İşaretleyen · tarih"; bilinmeyen parça yazılmaz, ikisi de yoksa null. */
export function sandikKaliteIsaretBilgisi(
  m: Pick<SandikKaliteMaddesiDto, 'isaretleyenAdi' | 'isaretTarihi'>,
): string | null {
  const parcalar = [dolu(m.isaretleyenAdi), sandikTarihMetni(m.isaretTarihi)]
    .filter((p): p is string => !!p);
  return parcalar.length ? parcalar.join(' · ') : null;
}

/**
 * Maddeleri sıra sırasıyla ekran satırlarına çevirir. Kilitler sunucunun döndürdüğü hâlden
 * hesaplanır (karar sunucunundur; kapalı seçenek yalnız boşuna istek atılmasın diyedir): sandık
 * kapanmadan, listeyi tamamlayacak (Uygun ≥ N−1 iken) Uygun olmayan maddenin "Uygun" seçeneği
 * kilitlidir.
 */
export function sandikKaliteMaddeSatirlari(
  kontrol: Pick<SandikKaliteKontrolDto, 'uygunSayisi' | 'toplamMadde' | 'maddeler'>,
  baglam: SandikKaliteMaddeBaglami,
): SandikKaliteMaddeSatiri[] {
  // Alan gelmezse (ör. eski sunucu sürümü) sayı 0, sonuç "kontrol edilmedi" sayılır; tanımsız değer silgiyi açmasın.
  const sonMaddeBekliyor = (kontrol.uygunSayisi ?? 0) >= kontrol.toplamMadde - 1;
  return [...kontrol.maddeler]
    .sort((a, b) => a.sira - b.sira)
    .map((m) => {
      const bekleyen = baglam.bekleyen?.maddeTanimId === m.tanimId ? baglam.bekleyen : null;
      const mevcut = m.sonuc ?? null;
      let uygunKilidi: SandikKaliteMaddeKilidi | null = null;
      if (baglam.yeniIsaretKapali) uygunKilidi = 'sevkli';
      else if (mevcut !== SandikKaliteMaddeSonucu.Uygun && !baglam.sandikKapandi && sonMaddeBekliyor) {
        uygunKilidi = 'son-madde';
      }
      const sonuc = bekleyen ? bekleyen.sonuc : mevcut;
      const aciklamaKaynagi = bekleyen ? bekleyen.uygunsuzlukAciklamasi : m.uygunsuzlukAciklamasi;
      return {
        tanimId: m.tanimId,
        sira: m.sira,
        baslik: m.baslik,
        aciklama: dolu(m.aciklama),
        sonuc,
        uygunsuzlukAciklamasi: sonuc === SandikKaliteMaddeSonucu.UygunDegil ? dolu(aciklamaKaynagi) : null,
        bekliyor: !!bekleyen,
        isaretBilgisi: mevcut !== null && !bekleyen ? sandikKaliteIsaretBilgisi(m) : null,
        uygunKilidi,
        uygunDegilKilidi: baglam.yeniIsaretKapali ? 'sevkli' : null,
      };
    });
}

/** Madde sayılarının ekrandaki özeti. */
export interface SandikKaliteMaddeOzeti {
  /** "Uygun 4/5" (şablonun `{n}` ve `{toplam}` yerleri doldurulmuş). */
  uygun: string;
  /** "1 madde uygun değil"; Uygun değil madde yoksa null. */
  uygunsuz: string | null;
  /** İkisi ayıraçla birleşik: "Uygun 4/5 · 1 madde uygun değil" (uygunsuz yoksa yalnız ilk parça). */
  metin: string;
}

/**
 * "Uygun x/N" ve "n madde uygun değil" metinleri (günlük takip satırı, kalite penceresi ve madde sonuçları
 * aynı hesabı kullanır). Şablonlar çevrilmiş metin olarak verilir (`{n}`, `{toplam}`); pay Uygun sayısı,
 * payda aktif madde sayısıdır.
 */
export function sandikKaliteMaddeOzeti(
  sayilar: Pick<SandikKaliteKontrolDto, 'uygunSayisi' | 'uygunsuzSayisi' | 'toplamMadde'>,
  sablon: { uygun: string; uygunsuz: string },
  ayirac = ' · ',
): SandikKaliteMaddeOzeti {
  const uygun = sablon.uygun
    .replace('{n}', String(sayilar.uygunSayisi)).replace('{toplam}', String(sayilar.toplamMadde));
  const uygunsuz = sayilar.uygunsuzSayisi > 0
    ? sablon.uygunsuz.replace('{n}', String(sayilar.uygunsuzSayisi))
    : null;
  return { uygun, uygunsuz, metin: uygunsuz ? `${uygun}${ayirac}${uygunsuz}` : uygun };
}

/**
 * "Onayı tamamla"nın veri koşulu: onaysız sandıkta bütün aktif maddeler Uygun (ör. eksik madde
 * listeden kaldırıldı) ve Uygun değil madde yok. Uygunsuz madde varken sunucu onayı reddeder.
 */
export function sandikKaliteMaddeleriTamamMi(
  kontrol: Pick<SandikKaliteKontrolDto, 'uygunSayisi' | 'uygunsuzSayisi' | 'toplamMadde' | 'gecerliOnayVar'>,
): boolean {
  return !kontrol.gecerliOnayVar && kontrol.toplamMadde > 0 && kontrol.uygunsuzSayisi === 0 &&
    kontrol.uygunSayisi >= kontrol.toplamMadde;
}
