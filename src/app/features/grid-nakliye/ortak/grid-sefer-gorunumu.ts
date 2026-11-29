import { projeTipiBaglami } from '../../../core/constants/proje-tipi';
import {
  GridSeferDetayi,
  GridSeferDurum,
  GridSeferOzeti,
  GridSeferTonu,
  GridSevkKaydi,
  GridSevkKaydiDurum,
  gridSeferDurumEtiketi,
} from '../../../shared/models/index';

/** Sefer alanlarının sınırları (sunucudaki doğrulamanın aynası). */
export const GRID_SEFER_SINIRI = {
  aciklama: 500,
  iptalGerekcesiEnAz: 5,
  iptalGerekcesi: 500,
  arama: 100,
  /** Tek bağlama isteğindeki en çok kayıt. */
  baglanacakKayit: 200,
  /** Yola çıkmış seferin irsaliyesine ek yapılabilen gün sayısı (çıkıştan itibaren). */
  irsaliyeEkGun: 30,
} as const;

/** Liste durum süzgecinin seçenekleri; null = tümü (sunucu tek durum alır). */
export const SEFER_DURUM_SUZGECLERI: readonly (GridSeferDurum | null)[] = [
  null,
  GridSeferDurum.Yukleniyor,
  GridSeferDurum.Yolda,
  GridSeferDurum.Iptal,
];

/** Teslim ilerlemesi: teslim alınan / toplam (etkin kayıtlar) ve yüzde (0–100, toplam 0 ise 0). */
export interface SeferIlerlemesi {
  teslimAlinan: number;
  toplam: number;
  yuzde: number;
  yoldaKalem: number;
}

export function seferIlerlemesi(sefer: GridSeferOzeti): SeferIlerlemesi {
  const toplam = sefer.toplamMiktar;
  const yuzde = toplam > 0 ? Math.min(100, Math.round((sefer.teslimAlinanMiktar / toplam) * 100)) : 0;
  return { teslimAlinan: sefer.teslimAlinanMiktar, toplam, yuzde, yoldaKalem: sefer.yoldaKalemSayisi };
}

/** Ekranda gösterilen sefer durumu: etiket, ton ve (varsa) açıklama ipucunun çeviri anahtarı. */
export interface SeferGorunenDurumu {
  anahtar: string;
  ton: GridSeferTonu;
  ipucuAnahtari: string | null;
}

/**
 * Seferin ekranda gösterilen durumu. Sunucudaki durum değişmez (yola çıkmış sefer, irsaliyeye 30 gün ek yapılabilsin diye
 * Yolda kalır); yalnız gösterim teslim sonucuna göre ayrılır: yola çıkmış ve kalemi olan seferde yolda kalem kalmadıysa,
 * teslim alınan toplama eşitse "Teslim tamamlandı", eksikse "Eksik teslimle sonuçlandı". Sayılar aracın tamamıdır (özet).
 */
export function seferGorunenDurumu(sefer: GridSeferOzeti): SeferGorunenDurumu {
  if (sefer.durum === GridSeferDurum.Yolda && sefer.kalemSayisi > 0 && sefer.yoldaKalemSayisi === 0) {
    const tamam = sefer.teslimAlinanMiktar >= sefer.toplamMiktar;
    return {
      anahtar: tamam ? 'GRID_SEFER.DURUM_TESLIM_TAMAMLANDI' : 'GRID_SEFER.DURUM_TESLIM_EKSIK',
      ton: tamam ? 'success' : 'warning',
      ipucuAnahtari: 'GRID_SEFER.DURUM_TESLIM_IPUCU',
    };
  }
  return { ...gridSeferDurumEtiketi(sefer.durum), ipucuAnahtari: null };
}

/** Bitiş başlangıçtan önceyse sunucu 400 verir; istek gönderilmeden uyarılır. Tarihler `yyyy-MM-dd`. */
export function tarihAraligiGecersiz(baslangic: string, bitis: string): boolean {
  return !!baslangic && !!bitis && bitis < baslangic;
}

// ----- İşlem koşulları (sunucu kuralının aynası; kesin karar sunucunundur) -----

const etkin = (kayit: GridSevkKaydi) => kayit.durum !== GridSevkKaydiDurum.GeriAlindi;

/** Düzenleme yalnız Yukleniyor seferde. */
export function seferDuzenlenebilir(sefer: GridSeferOzeti): boolean {
  return sefer.durum === GridSeferDurum.Yukleniyor;
}

/** Yola çıktı: Yukleniyor ve en az bir Yolda kayıt. */
export function seferYolaCikabilir(sefer: GridSeferDetayi): boolean {
  return sefer.durum === GridSeferDurum.Yukleniyor && sefer.kayitlar.some((k) => k.durum === GridSevkKaydiDurum.Yolda);
}

/** İptal: Yukleniyor ve etkin (GeriAlindi olmayan) kaydı yok. */
export function seferIptalEdilebilir(sefer: GridSeferDetayi): boolean {
  return sefer.durum === GridSeferDurum.Yukleniyor && !sefer.kayitlar.some(etkin);
}

/**
 * Sefer penceresindeki araç/şoför seçeneklerinin yerel süzgeci (liste sunucudan bütün olarak gelir, sayfasızdır).
 * Büyük/küçük harf ve boşluk fark etmez ("34abc" → "34 ABC 123"); boş arama listeyi olduğu gibi döndürür.
 */
export function secenekSuz<T>(liste: readonly T[], arama: string, metin: (oge: T) => string): T[] {
  const normal = (s: string) => s.toLocaleLowerCase('tr-TR').replace(/\s+/g, '');
  const aranan = normal(arama);
  return aranan ? liste.filter((oge) => normal(metin(oge)).includes(aranan)) : [...liste];
}

/** İrsaliye PDF'i yalnız Yolda seferde vardır (Yukleniyor ve İptal seferde sunucu 409 verir). */
export function seferIrsaliyesiVar(sefer: GridSeferOzeti): boolean {
  return sefer.durum === GridSeferDurum.Yolda;
}

/**
 * Sefersiz kayıt bağlanabilir mi: Yukleniyor sefer ya da çıkışı `irsaliyeEkGun` gün içindeki Yolda sefer. Sunucunun
 * kuralının yaklaşık aynasıdır (gün sınırı istemci saatine göre); kesin karar sunucunundur, sınırda 409 dönebilir.
 */
export function seferKayitBaglanabilir(sefer: GridSeferOzeti, simdi: Date = new Date()): boolean {
  if (sefer.durum === GridSeferDurum.Yukleniyor) return true;
  if (sefer.durum !== GridSeferDurum.Yolda || !sefer.cikisTarihi) return false;
  const cikis = new Date(sefer.cikisTarihi).getTime();
  if (Number.isNaN(cikis)) return false;
  return simdi.getTime() - cikis <= GRID_SEFER_SINIRI.irsaliyeEkGun * 24 * 60 * 60 * 1000;
}

/** "Rev. N" yalnız N > 0 iken gösterilir (ilk kesim 0); değilse null. */
export function irsaliyeRevizyonu(sefer: GridSeferOzeti): number | null {
  return sefer.irsaliyeRevizyonNo > 0 ? sefer.irsaliyeRevizyonNo : null;
}

/** İptal gerekçesi kırpılınca 5–500 karakter olmalı. */
export function iptalGerekcesiGecerli(gerekce: string): boolean {
  const uzunluk = gerekce.trim().length;
  return uzunluk >= GRID_SEFER_SINIRI.iptalGerekcesiEnAz && uzunluk <= GRID_SEFER_SINIRI.iptalGerekcesi;
}

// ----- Detay: proje proje gruplu kayıtlar -----

export interface SeferProjeGrubu {
  /** Gruplama anahtarı (proje kimliği; proje silindiyse proje no). */
  anahtar: string;
  projeNo: string;
  /**
   * Projenin Grid ekranı (`/grid/:id`, `/saha-yonetimi/grid/:id`, `/yedek-yonetimi/grid/:id`); proje silindiyse ya da
   * kullanıcının o tipin Grid R izni yoksa null (proje no düz metin gösterilir).
   */
  gridBag: readonly (string | number)[] | null;
  kayitlar: GridSevkKaydi[];
  /**
   * Gruptaki etkin kalem sayısı: sefer özetiyle aynı biçimde ayrık çeki satırı sayılır (`cekiSatiriId ?? -id`); aynı
   * satırın birden çok kaydı tek kalemdir. GeriAlindi gizliyken de bilgi olarak gösterilir.
   */
  etkinKalem: number;
}

/**
 * Kayıtları sunucu sırasını (proje no, sandık no, sevk tarihi) bozmadan proje proje gruplar. `geriAlinanlariGoster`
 * kapalıysa GeriAlindi kayıtlar listeden çıkar; bütün kaydı geri alınmış proje grubu da gizlenir.
 * `gridErisimi(kod)` kullanıcının o Grid modülü izninin (R) karşılığıdır.
 */
export function seferProjeGruplari(
  kayitlar: readonly GridSevkKaydi[],
  geriAlinanlariGoster: boolean,
  gridErisimi: (menuKod: string) => boolean,
): SeferProjeGrubu[] {
  const gruplar = new Map<string, SeferProjeGrubu>();
  const kalemler = new Map<string, Set<number>>();
  for (const kayit of kayitlar) {
    const anahtar = kayit.projeId != null ? `p${kayit.projeId}` : `n${kayit.projeNo}`;
    let grup = gruplar.get(anahtar);
    if (!grup) {
      const baglam = projeTipiBaglami(kayit.projeTipiId);
      const gridBag = kayit.projeId != null && gridErisimi(baglam.yetki.gridModulu)
        ? [baglam.gridRotasi, kayit.projeId]
        : null;
      grup = { anahtar, projeNo: kayit.projeNo, gridBag, kayitlar: [], etkinKalem: 0 };
      gruplar.set(anahtar, grup);
      kalemler.set(anahtar, new Set<number>());
    }
    if (etkin(kayit)) {
      const ayrik = kalemler.get(anahtar)!;
      ayrik.add(kayit.cekiSatiriId ?? -kayit.id);
      grup.etkinKalem = ayrik.size;
    }
    if (geriAlinanlariGoster || etkin(kayit)) grup.kayitlar.push(kayit);
  }
  return Array.from(gruplar.values()).filter((g) => g.kayitlar.length > 0);
}

/** Detaydaki GeriAlindi kayıt sayısı ("Geri alınanları göster" anahtarının yanında). */
export function geriAlinanSayisi(kayitlar: readonly GridSevkKaydi[]): number {
  return kayitlar.filter((k) => !etkin(k)).length;
}
