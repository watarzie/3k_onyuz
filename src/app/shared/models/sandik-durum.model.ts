import { SandikDurum, SandikKaliteDurumu } from '../../core/constants/enums';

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

/** Kartın kalite satırının okuduğu sunucu alanları (3K ve Grid sandık kartı aynı kural). */
export interface SandikKaliteKartAlanlari {
  kaliteOnayliMi?: boolean;
  kaliteMaddeSayisi?: number;
  kaliteMaddeToplam?: number;
  kaliteDurumu?: SandikKaliteDurumu | null;
}

/** "x/N" rozeti: onaysız, en az bir madde Uygun ve toplam biliniyor (proje listesinde dolar). */
export function sandikKaliteMaddeRozetiVar(s: SandikKaliteKartAlanlari): boolean {
  return !s.kaliteOnayliMi && !!s.kaliteMaddeSayisi && !!s.kaliteMaddeToplam;
}

/** "Düzeltme bekliyor" rozeti: onaysız ve sunucunun kalite durumu Düzeltme Bekliyor. */
export function sandikKaliteDuzeltmeBekliyorMu(s: SandikKaliteKartAlanlari): boolean {
  return !s.kaliteOnayliMi && s.kaliteDurumu === SandikKaliteDurumu.DuzeltmeBekliyor;
}

/** Sandık kilidinin okuduğu sunucu alanları. */
export interface SandikKilitAlanlari {
  durumId: number;
  durumMetni?: string | null;
  sevkiyatDuzeltmeAcikMi?: boolean;
  sahayaAktarildiMi?: boolean;
  sahaUzerindenSevkEdildiMi?: boolean;
}

/** Sevk edilmiş sandık (sahadan sevk dahil; eski kayıtlarda durum metninden; 3K kartı). */
function sevkliMi(s: SandikKilitAlanlari): boolean {
  const durumMetni = (s.durumMetni ?? '').trim();
  return s.sahaUzerindenSevkEdildiMi === true || s.durumId === SandikDurum.Sevkedildi ||
    durumMetni === 'SevkEdildi' || durumMetni === 'Sevk Edildi' || durumMetni === 'Sevkedildi';
}

/**
 * Kilitli sandık: sahadan sevk edilmiş, sahaya aktarılmış ya da düzeltmeye açık olmayan sevkli.
 * Kalite penceresinde yeni sonuç verilmez (kaldırma açık); 3K kartında işlemler kapanır.
 */
export function sandikKilitliMi(s: SandikKilitAlanlari): boolean {
  return s.sahaUzerindenSevkEdildiMi === true || s.sahayaAktarildiMi === true ||
    (sevkliMi(s) && s.sevkiyatDuzeltmeAcikMi !== true);
}

/** Kalite onay rozetinin ipucu: "Kalite onayı: Ali Veli · 24.10.2026 14:32"; bilinmeyen parça yazılmaz. */
export function sandikKaliteOnayMetni(s: {
  kaliteOnaylayanAdi?: string | null;
  kaliteOnayTarihi?: string | null;
}): string {
  const parcalar = [s.kaliteOnaylayanAdi?.trim(), sandikTarihMetni(s.kaliteOnayTarihi)].filter(Boolean);
  return parcalar.length ? `Kalite onayı: ${parcalar.join(' · ')}` : 'Kalite onayı';
}

/** Kart kalite kutusunun okuduğu sunucu alanları (3K ve Grid sandık kartı aynı). */
export interface SandikKaliteKutusuAlanlari extends SandikKaliteKartAlanlari {
  kaliteUygunsuzSayisi?: number;
  kaliteOnaylayanAdi?: string | null;
  kaliteOnayTarihi?: string | null;
}

/** Kalite kutusunun seçili dildeki metinleri (`KALITE_KONTROL.*`); `{n}` ve `{toplam}` burada doldurulur. */
export interface SandikKaliteKutusuMetinleri {
  /** "Kontrol edildi" */
  onayli: string;
  /** "Kalite kontrol bekliyor" */
  bekliyor: string;
  /** "{n}/{toplam} madde uygun" */
  madde: string;
  /** "Kalite kontrol: {n}/{toplam} madde uygun" (ipucu) */
  maddeIpucu: string;
  /** "Düzeltme bekliyor" */
  duzeltme: string;
  /** "Kalite kontrol: {n} madde uygun değil; sandık düzeltme bekliyor" (ipucu) */
  duzeltmeIpucu: string;
  /** Pencereyi açan kutunun ipucu. */
  dugmeIpucu: string;
}

/** Kalite kutusu metinleri `KALITE_KONTROL.*` anahtarlarından; çeviri işlevi çağırandan gelir (3K ve Grid aynı). */
export function sandikKaliteKutusuMetinleri(ceviri: (anahtar: string) => string): SandikKaliteKutusuMetinleri {
  const t = (anahtar: string) => ceviri(`KALITE_KONTROL.${anahtar}`);
  return {
    onayli: t('KART_KONTROL_EDILDI'), bekliyor: t('KART_BEKLIYOR'), madde: t('KART_MADDE'),
    maddeIpucu: t('KART_ROZETI'), duzeltme: t('KART_DUZELTME'), duzeltmeIpucu: t('KART_DUZELTME_IPUCU'),
    dugmeIpucu: t('DUGME_IPUCU'),
  };
}

/** Kart kalite kutusunun hazır görünümü. */
export interface SandikKaliteKutusu {
  onayli: boolean;
  /** Kutu kalite penceresini açan düğmedir; değilse yalnız durum bilgisidir (tıklama karta düşer). */
  dugme: boolean;
  /** "Kontrol edildi" ya da "Kalite kontrol bekliyor". */
  baslik: string;
  /** Onaysız sandıkta "x/N madde uygun" (en az bir madde Uygun); yoksa null. */
  madde: string | null;
  /** Onaysız sandıkta Uygun değil madde varsa "Düzeltme bekliyor"; yoksa null. */
  duzeltme: string | null;
  /** Kutunun ipucu: onaylayan ve tarih ya da madde ayrıntısı; düğmede pencerenin ipucu da eklenir. */
  ipucu: string;
}

/**
 * Sandık kartının kalite kutusu (3K ve Grid kartı aynı kural). Onaylı sandıkta "Kontrol edildi" herkese görünür;
 * onaysız sandıkta "Kalite kontrol bekliyor" kalite penceresini açabilen kullanıcıda (`dugme`) ya da madde sonucu
 * varken görünür; `herZaman` verilirse (Grid kartı: açık sandıkta da durum görünsün) düğme olmasa da görünür.
 * Sevk edilmiş sandıkta (`sevkEdildi`) yalnız onaylıysa görünür: sevkten sonra "bekliyor" bilgisi işe yaramaz.
 * Hiçbiri yoksa null (kutu çizilmez). Kural sunucu alanlarından okunur; istemci karar uydurmaz.
 */
export function sandikKaliteKutusu(
  s: SandikKaliteKutusuAlanlari,
  dugme: boolean,
  m: SandikKaliteKutusuMetinleri,
  secenek: { herZaman?: boolean; sevkEdildi?: boolean } = {},
): SandikKaliteKutusu | null {
  const dugmeIpucu = dugme ? [m.dugmeIpucu] : [];
  if (s.kaliteOnayliMi === true) {
    return {
      onayli: true, dugme, baslik: m.onayli, madde: null, duzeltme: null,
      ipucu: [sandikKaliteOnayMetni(s), ...dugmeIpucu].join(' · '),
    };
  }
  if (secenek.sevkEdildi) return null;
  const herZaman = secenek.herZaman === true;
  const maddeVar = sandikKaliteMaddeRozetiVar(s);
  const duzeltmeVar = sandikKaliteDuzeltmeBekliyorMu(s);
  if (!herZaman && !dugme && !maddeVar && !duzeltmeVar) return null;
  const doldur = (sablon: string) => sablon
    .replace('{n}', String(s.kaliteMaddeSayisi ?? 0))
    .replace('{toplam}', String(s.kaliteMaddeToplam ?? 0));
  const duzeltmeIpucu = m.duzeltmeIpucu.replace('{n}', String(s.kaliteUygunsuzSayisi ?? 0));
  const ipucu = [
    ...(duzeltmeVar ? [duzeltmeIpucu] : []),
    ...(maddeVar ? [doldur(m.maddeIpucu)] : []),
    ...dugmeIpucu,
  ];
  return {
    onayli: false, dugme, baslik: m.bekliyor,
    madde: maddeVar ? doldur(m.madde) : null,
    duzeltme: duzeltmeVar ? m.duzeltme : null,
    ipucu: ipucu.length ? ipucu.join(' · ') : m.bekliyor,
  };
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

/** Sandık dış ölçüsü (mm); boş ya da sıfır değer girilmemiş sayılır. */
export interface SandikOlcusu {
  boy?: number | null;
  en?: number | null;
  yukseklik?: number | null;
}

function olcuDegeri(deger: number | null | undefined): string | null {
  if (deger === null || deger === undefined || !(deger > 0)) return null;
  // Binlik ayırıcı yok: aramada "1400" eşleşsin; sandık detayındaki "1400 mm" gösterimiyle aynı.
  return deger.toLocaleString('tr-TR', { maximumFractionDigits: 2, useGrouping: false });
}

/**
 * Ölçü sütunu metni: "Boy × En × Yükseklik mm" (ör. "1400 × 1200 × 900 mm"). Eksik boyut "—"
 * yazılır; hiç ölçü girilmemişse null (ekranda tek "—").
 */
export function sandikOlcuMetni(s: SandikOlcusu): string | null {
  const parcalar = [olcuDegeri(s.boy), olcuDegeri(s.en), olcuDegeri(s.yukseklik)];
  if (parcalar.every((p) => p === null)) return null;
  return `${parcalar.map((p) => p ?? '—').join(' × ')} mm`;
}
