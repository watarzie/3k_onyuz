import { SandikDurum } from '../../core/constants/enums';

// ===== Sandık açılış/kapanış olayları ve istatistiği =====

/** Sunucudaki SandikDurumOlayTuru. */
export enum SandikDurumOlayTuru {
  Kapandi = 1,
  Acildi = 2,
}

/** Sunucudaki SandikDurumOlayKaynagi. */
export enum SandikDurumOlayKaynagi {
  Elle = 1,
  Toplu = 2,
  Otomatik = 3,
  GecmistenAktarildi = 4,
  /** İçindeki bütün ürünler Grid Kapandı olan sandığın Grid modülünden kapatılması (etiket sunucudan: "Grid"). */
  Grid = 5,
}

/** Sunucudaki SandikDurumOlayKurali.NotEnFazlaUzunluk ile aynı. */
export const SANDIK_ACMA_NOTU_EN_FAZLA = 500;

/** Sunucudaki toplu kalite onayı sınırı: tek istekte en fazla bu kadar sandık. */
export const SANDIK_KALITE_TOPLU_EN_FAZLA = 250;

/** Sunucudaki kalite onayı kaldırma gerekçesi sınırı (kırpılmış metin). */
export const SANDIK_KALITE_GEREKCE_EN_FAZLA = 500;

/** Tek açılış/kapanış olayı (sandık zaman çizelgesi ve istatistikteki son olaylar). */
export interface SandikDurumOlayi {
  id: number;
  projeId: number;
  projeNo: string;
  musteri: string;
  sandikId?: number | null;
  sandikNo: string;
  tur: SandikDurumOlayTuru;
  turMetni: string;
  kaynak: SandikDurumOlayKaynagi;
  kaynakMetni: string;
  eskiDurumMetni?: string | null;
  yeniDurumMetni: string;
  sebepId?: number | null;
  sebepMetni?: string | null;
  not?: string | null;
  kullaniciId?: number | null;
  kullaniciAdi?: string | null;
  tarih: string;
}

export interface SandikDurumIstatistikKriteri {
  baslangic?: string | null;
  bitis?: string | null;
  projeArama?: string | null;
  musteri?: string | null;
}

export interface SandikDurumIstatistikOzeti {
  kapanmaSayisi: number;
  topluKapanmaSayisi: number;
  otomatikKapanmaSayisi: number;
  /** Kaynağı Grid olan Kapandı olayları (Grid modülünden sandık kapatma). */
  gridKapanmaSayisi: number;
  acilmaSayisi: number;
  elleAcilmaSayisi: number;
  otomatikAcilmaSayisi: number;
  gecmistenAktarilanAcilmaSayisi: number;
  acilanSandikSayisi: number;
  projeSayisi: number;
  /** Sayfalı sekmelerin toplamları. */
  musteriSayisi: number;
  kisiSayisi: number;
  olaySayisi: number;
}

export interface SandikDurumSebepSatiri { sebepId?: number | null; sebep: string; sayi: number; }
export interface SandikDurumKisiSatiri { kullaniciId?: number | null; kullaniciAdi: string; kapatmaSayisi: number; geriAcmaSayisi: number; }
export interface SandikDurumProjeSatiri {
  projeId: number; projeNo: string; musteri: string;
  kapanmaSayisi: number; acilmaSayisi: number; elleAcilmaSayisi: number; acilanSandikSayisi: number;
}
export interface SandikDurumMusteriSatiri {
  musteri: string; projeSayisi: number; kapanmaSayisi: number; acilmaSayisi: number; elleAcilmaSayisi: number;
}
export interface SandikDurumSandikSatiri {
  sandikId?: number | null; projeId: number; projeNo: string; musteri: string; sandikNo: string;
  acilmaSayisi: number; elleAcilmaSayisi: number; kapanmaSayisi: number; sonAcilma: string;
}

/**
 * İstatistik özeti: sayılar, sebep dağılımı ve en çok geri açılan 20 sandık. Proje, müşteri, kişi ve olay tabloları
 * büyüyebildiği için ayrı uçlardan sunucuda sayfalı gelir (PaginatedList).
 */
export interface SandikDurumIstatistigi {
  kriter: SandikDurumIstatistikKriteri;
  olusturmaTarihi: string;
  ozet: SandikDurumIstatistikOzeti;
  sebepler: SandikDurumSebepSatiri[];
  enCokAcilanlar: SandikDurumSandikSatiri[];
}

/** Sunucunun Türkiye saatiyle yazdığı zaman (saat dilimsiz) → "24.10.2026 14:32"; boşsa null. */
export function sandikTarihMetni(tarih: string | null | undefined): string | null {
  if (!tarih) return null;
  const t = new Date(tarih);
  if (Number.isNaN(t.getTime())) return null;
  const iki = (n: number) => String(n).padStart(2, '0');
  return `${iki(t.getDate())}.${iki(t.getMonth() + 1)}.${t.getFullYear()} ${iki(t.getHours())}:${iki(t.getMinutes())}`;
}

/**
 * Kalite onayı bekleyen sandık: kapalı (durumId 3) ve geçerli onayı yok (sunucunun `BekliyorMu` kuralının aynası).
 * Düzeltme Bekliyor (uygunsuz maddeli) sandık da bekleyendir; onaylanabilmesi için önce maddeler düzeltilir.
 */
export function sandikKaliteOnayiBekliyorMu(s: { durumId: number; kaliteOnayliMi?: boolean }): boolean {
  return s.durumId === SandikDurum.Hazir && s.kaliteOnayliMi !== true;
}

/** Kalite onay rozetinin ipucu: "Kalite onayı: Ali Veli · 24.10.2026 14:32"; bilinmeyen parça yazılmaz. */
export function sandikKaliteOnayMetni(s: {
  kaliteOnaylayanAdi?: string | null;
  kaliteOnayTarihi?: string | null;
}): string {
  const parcalar = [s.kaliteOnaylayanAdi?.trim(), sandikTarihMetni(s.kaliteOnayTarihi)].filter(Boolean);
  return parcalar.length ? `Kalite onayı: ${parcalar.join(' · ')}` : 'Kalite onayı';
}

/**
 * Hata yanıtındaki `issues` metin listesi (toplu kalite onayında kapalı olmayan sandık numaraları, doğal sırada);
 * `ApiResult` bu alanı tanımlamadığı için güvenli daraltılır. Yoksa boş.
 */
export function hataSorunMetinleri(yanit: unknown): string[] {
  const issues = (yanit as { issues?: unknown } | null)?.issues;
  return Array.isArray(issues) ? issues.filter((s): s is string => typeof s === 'string' && !!s.trim()) : [];
}

/** Sandığın eksik sayıları (sunucunun `eksikUrunSayisi` / `eksikAdet` alanları). */
export interface SandikEksikSayilari {
  urun: number;
  adet: number;
}

/** Eksik uyarısının tek kaynağı: eksik ürün yoksa (boş ya da 0) null; adet boşsa 0. */
export function sandikEksikSayilari(
  s: { eksikUrunSayisi?: number; eksikAdet?: number },
): SandikEksikSayilari | null {
  const urun = s.eksikUrunSayisi ?? 0;
  if (urun <= 0) return null;
  return { urun, adet: s.eksikAdet ?? 0 };
}

/** Eksik uyarısının metin şablonu ve sayı biçimi (varsayılan Türkçe kart metni). */
export interface SandikEksikMetniBicimi {
  /** `{urun}` ve `{adet}` yer tutuculu şablon. */
  sablon: string;
  /** Adetin sayı biçimi (ör. 'tr-TR', 'en-US'). */
  yerel: string;
}

const EKSIK_METNI_TR: SandikEksikMetniBicimi = { sablon: 'Eksik: {urun} ürün / {adet} adet', yerel: 'tr-TR' };

/**
 * Sandık kartındaki ve Kalite Kontrol penceresindeki eksik uyarısı ("Eksik: 2 ürün / 5 adet"); eksik yoksa null.
 * Pencere seçili dilin şablonunu ve sayı biçimini verir; sayılar {@link sandikEksikSayilari}'ndan gelir.
 */
export function sandikEksikMetni(
  s: { eksikUrunSayisi?: number; eksikAdet?: number },
  bicim: SandikEksikMetniBicimi = EKSIK_METNI_TR,
): string | null {
  const sayilar = sandikEksikSayilari(s);
  if (!sayilar) return null;
  const adet = sayilar.adet.toLocaleString(bicim.yerel, { maximumFractionDigits: 2 });
  return bicim.sablon.replace('{urun}', String(sayilar.urun)).replace('{adet}', adet);
}
