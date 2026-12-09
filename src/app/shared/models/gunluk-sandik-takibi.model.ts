import {
  GunlukSandikListesi, ProjeTipi, SandikKaliteDurumu, SandikKaliteOnayGecmisDurumu,
} from '../../core/constants/enums';
import { SandikDurumOlayKaynagi, sandikTarihMetni } from './sandik-durum.model';
import { sandikKaliteDurumu } from './sandik-kalite-gecmisi.model';
import { SandikKaliteTonu, sandikKaliteDurumGorunumu } from './sandik-kalite-kontrol.model';

// ===== Günlük Sandık Takibi (C-22) =====
// Sunucu: GunlukSandikTakibiController (`api/gunluk-sandik-takibi`, gunluk-sandik-takibi R). Gün Türkiye
// günüdür ([gün 00:00, gün+1 00:00)); boş tarihte sunucu kendi bugününü kullanır, gelecek gün 400 alır.
// Bekleyen listesi her zaman şu anki durumdur (seçilen günden bağımsız).

/** Sayaçlar (sunucunun verdiği sayılar; istemci yeniden saymaz). */
export interface GunlukSandikTakibiOzetiDto {
  /** Sunucunun kullandığı gün ("yyyy-MM-dd…"). */
  tarih: string;
  kapananSayisi: number;
  onayAlanSayisi: number;
  /** Şu an kalite onayı bekleyen (Kapandı, sevk edilmemiş, geçerli onaysız) sandıklar; Düzeltme Bekliyor dahil. */
  bekleyenSayisi: number;
  olusturmaTarihi: string;
}

/** Listelerin ortak satırı (sunucu sayfalı). */
export interface GunlukSandikSatiriDto {
  sandikId: number;
  sandikNo: string;
  sandikAdi: string | null;
  projeId: number;
  projeNo: string;
  musteri: string | null;
  projeTipiId: number;
  sandikDurumId: number;
  /** Sandığın güncel kapanma tarihi (Sandik.KapanmaTarihi); eski kapanışlarda boş olabilir. */
  kapanmaTarihi: string | null;
  kapatanAdi: string | null;
  /** Kapanan listesinde seçilen günün son kapanışı. */
  kapanisTarihi: string | null;
  kapanisKaynagi: SandikDurumOlayKaynagi | null;
  /** Kapanan listesinde aynı gün kaç kez kapandığı. */
  gunIcindeKapanmaSayisi: number | null;
  /** O gün kapanıp daha sonra açılan sandık. */
  sonradanAcildi: boolean;
  kaliteDurumu: SandikKaliteDurumu | null;
  uygunSayisi: number;
  uygunsuzSayisi: number;
  toplamMadde: number;
  onaylayanAdi: string | null;
  onayTarihi: string | null;
  /** Yalnız Onay Alan listesinde: o gün verilen onay kaydının bugünkü durumu (Geçerli / Kaldırıldı / Düştü). */
  onayKaydiDurumu: SandikKaliteOnayGecmisDurumu | null;
  /** Bekleme süresi (dakika); kapanma tarihi bilinmiyorsa boş. */
  beklemeDakikasi: number | null;
}

/** Ekranın ve raporun süzgeci: gün ("yyyy-MM-dd") ve isteğe bağlı proje. */
export interface GunlukSandikTakibiSuzgeci {
  tarih: string;
  projeId: number | null;
}

/** Sayfalı liste isteği. */
export interface GunlukSandikListeIstegi extends GunlukSandikTakibiSuzgeci {
  liste: GunlukSandikListesi;
  sayfa: number;
  boyut: number;
}

export type GunlukSandikRaporBicimi = 'pdf' | 'excel';

/** Sayfa boyutu seçenekleri (sunucu en fazla 100 verir). */
export const GUNLUK_SANDIK_SAYFA_BOYUTLARI = [25, 50, 100] as const;

const TURKIYE_SAAT_DILIMI = 'Europe/Istanbul';

/**
 * Verilen anın Türkiye'deki günü ("yyyy-MM-dd"). Tarayıcının saat dilimine güvenilmez: başka dilimdeki
 * kullanıcıda da sunucunun günüyle aynı gün çıkar.
 */
export function turkiyeGunu(an: Date = new Date()): string {
  const parcalar = new Intl.DateTimeFormat('en-CA', {
    timeZone: TURKIYE_SAAT_DILIMI, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(an);
  const al = (tur: Intl.DateTimeFormatPartTypes) => parcalar.find((p) => p.type === tur)?.value ?? '';
  return `${al('year')}-${al('month')}-${al('day')}`;
}

/** "yyyy-MM-dd" biçiminde geçerli bir gün mü (tarih kutusundan gelen değer). */
export function gunGecerliMi(gun: string | null | undefined): gun is string {
  if (!gun || !/^\d{4}-\d{2}-\d{2}$/.test(gun)) return false;
  const [yil, ay, g] = gun.split('-').map(Number);
  const t = new Date(Date.UTC(yil, ay - 1, g));
  return t.getUTCFullYear() === yil && t.getUTCMonth() === ay - 1 && t.getUTCDate() === g;
}

/** Bekleme süresi: "45 dk", "3 sa 5 dk", "2 gün 4 sa" (EN: "45 min", "3 h 5 min", "2 d 4 h"); bilinmiyorsa "—". */
export function beklemeSuresiMetni(dakika: number | null | undefined, dil: string): string {
  if (dakika === null || dakika === undefined || !Number.isFinite(dakika) || dakika < 0) return '—';
  const en = dil === 'en';
  const birim = en ? { gun: 'd', saat: 'h', dakika: 'min' } : { gun: 'gün', saat: 'sa', dakika: 'dk' };
  const toplam = Math.floor(dakika);
  const gun = Math.floor(toplam / 1440);
  const saat = Math.floor((toplam % 1440) / 60);
  const dk = toplam % 60;
  if (gun > 0) return saat > 0 ? `${gun} ${birim.gun} ${saat} ${birim.saat}` : `${gun} ${birim.gun}`;
  if (saat > 0) return dk > 0 ? `${saat} ${birim.saat} ${dk} ${birim.dakika}` : `${saat} ${birim.saat}`;
  return `${dk} ${birim.dakika}`;
}

/**
 * Sunucunun saat dilimsiz zamanı: karşılaştırılan günün içindeyse yalnız saat ("14:32"), değilse tam tarih
 * ("05.12.2026 14:32"); boşsa null. Karşılaştırılan gün liste satırında {@link gunlukSandikSatirGorunumu}'nün
 * seçtiği gündür (Bekleyen'de bugün, ötekilerde seçilen gün).
 */
export function gunlukZamanMetni(tarih: string | null | undefined, gun: string): string | null {
  const tam = sandikTarihMetni(tarih);
  if (!tam) return null;
  return tarih!.slice(0, 10) === gun ? tam.slice(-5) : tam;
}

const KAYNAK_ANAHTARLARI: Readonly<Record<number, string>> = {
  [SandikDurumOlayKaynagi.Elle]: 'GUNLUK_SANDIK.KAYNAK.ELLE',
  [SandikDurumOlayKaynagi.Toplu]: 'GUNLUK_SANDIK.KAYNAK.TOPLU',
  [SandikDurumOlayKaynagi.Otomatik]: 'GUNLUK_SANDIK.KAYNAK.OTOMATIK',
  [SandikDurumOlayKaynagi.GecmistenAktarildi]: 'GUNLUK_SANDIK.KAYNAK.GECMIS',
  [SandikDurumOlayKaynagi.Grid]: 'GUNLUK_SANDIK.KAYNAK.GRID',
};

/** Kapanış kaynağının çeviri anahtarı; boşsa null, bilinmeyen sayıda genel etiket (enum adı gösterilmez). */
export function kapanisKaynagiAnahtari(kaynak: number | null | undefined): string | null {
  if (kaynak === null || kaynak === undefined) return null;
  return KAYNAK_ANAHTARLARI[kaynak] ?? 'GUNLUK_SANDIK.KAYNAK.BILINMIYOR';
}

const TIP_ANAHTARLARI: Readonly<Record<ProjeTipi, string>> = {
  [ProjeTipi.Normal]: 'GUNLUK_SANDIK.TIP.NORMAL',
  [ProjeTipi.Saha]: 'GUNLUK_SANDIK.TIP.SAHA',
  [ProjeTipi.Yedek]: 'GUNLUK_SANDIK.TIP.YEDEK',
};

/** Proje tipinin çeviri anahtarı; tanımsız tip normal proje sayılır (`projeTipiBaglami` gibi). */
export function gunlukProjeTipiAnahtari(projeTipiId: number | null | undefined): string {
  return TIP_ANAHTARLARI[projeTipiId as ProjeTipi] ?? TIP_ANAHTARLARI[ProjeTipi.Normal];
}

/**
 * Olayı yapan kişinin gösterimi: ad varsa ad; olay var ama kişisi yoksa (kullanıcısız kapanış/onay) "Sistem"
 * çeviri anahtarı. Olay hiç yoksa (`olayTarihi` de boş) null döner ve ekranda "—" yazar.
 */
export interface GunlukKisiGosterimi {
  ad: string | null;
  /** Ad yoksa çeviri anahtarı ("Sistem"); ad varsa null. */
  anahtar: string | null;
}

/** {@link GunlukKisiGosterimi}: ayrım olay tarihinin boş olup olmamasına göre yapılır. */
export function gunlukKisiGosterimi(
  ad: string | null | undefined, olayTarihi: string | null | undefined,
): GunlukKisiGosterimi | null {
  const kirpik = ad?.trim();
  if (kirpik) return { ad: kirpik, anahtar: null };
  return olayTarihi ? { ad: null, anahtar: 'GUNLUK_SANDIK.SISTEM' } : null;
}

/** Listenin hazır satırı: metinler çeviri anahtarı ya da biçimli değer olarak (şablonda hesap yapılmaz). */
export interface GunlukSandikSatirGorunumu {
  satir: GunlukSandikSatiriDto;
  tipAnahtari: string;
  /** Kapanan listesinde günün son kapanışı, ötekilerde güncel kapanma. */
  kapanisZamani: string | null;
  /** Kapatan: ad, kapanış olayı var ama kişisi yoksa "Sistem", kapanış olayı yoksa null ("—"). */
  kapatan: GunlukKisiGosterimi | null;
  kaynakAnahtari: string | null;
  /** Aynı gün birden çok kapanış varsa sayısı, yoksa null. */
  kapanisSayisi: number | null;
  kaliteDurumu: { anahtar: string; ton: SandikKaliteTonu };
  onayZamani: string | null;
  /** Onaylayan: ad, onay var ama kişisi yoksa "Sistem", onay yoksa null ("—"). */
  onaylayan: GunlukKisiGosterimi | null;
  /** Yalnız Onay Alan listesinde: onay kaydının bugünkü durumu. */
  onayKaydi: { anahtar: string; ton: string } | null;
  bekleme: string;
}

/**
 * Sunucu satırını ekran satırına çevirir. Zamanlar karşılaştırılan günün içindeyse yalnız saat yazılır: Bekleyen
 * listesi seçilen günden bağımsız (şu an) olduğu için bugünle (`bugun`, Türkiye günü), ötekiler seçilen günle
 * karşılaştırılır; başka günün zamanı tam tarih ve saatle yazılır.
 */
export function gunlukSandikSatirGorunumu(
  satir: GunlukSandikSatiriDto, liste: GunlukSandikListesi, gun: string, dil: string, bugun: string = turkiyeGunu(),
): GunlukSandikSatirGorunumu {
  const referansGun = liste === GunlukSandikListesi.Bekleyen ? bugun : gun;
  const kayit = liste === GunlukSandikListesi.OnayAlan && satir.onayKaydiDurumu !== null
    ? sandikKaliteDurumu(satir.onayKaydiDurumu)
    : null;
  const kapanisSayisi = satir.gunIcindeKapanmaSayisi ?? 0;
  return {
    satir,
    tipAnahtari: gunlukProjeTipiAnahtari(satir.projeTipiId),
    kapanisZamani: gunlukZamanMetni(satir.kapanisTarihi ?? satir.kapanmaTarihi, referansGun),
    kapatan: gunlukKisiGosterimi(satir.kapatanAdi, satir.kapanisTarihi),
    kaynakAnahtari: kapanisKaynagiAnahtari(satir.kapanisKaynagi),
    kapanisSayisi: kapanisSayisi > 1 ? kapanisSayisi : null,
    kaliteDurumu: sandikKaliteDurumGorunumu(satir.kaliteDurumu),
    onayZamani: gunlukZamanMetni(satir.onayTarihi, referansGun),
    onaylayan: gunlukKisiGosterimi(satir.onaylayanAdi, satir.onayTarihi),
    onayKaydi: kayit ? { anahtar: kayit.anahtar, ton: kayit.ton } : null,
    bekleme: beklemeSuresiMetni(satir.beklemeDakikasi, dil),
  };
}

/** Detay penceresi başlığının onay bilgisi. */
export interface GunlukOnayBasligi {
  /**
   * "Onaylayan · tarih" ya da "Onayı veren · tarih"; gösterilecek onay yoksa null. `onayli` true ise yeşil
   * "onaylı" görünümüyle, değilse nötr tonla yazılır.
   */
  onay: { metin: string; onayli: boolean; etiketAnahtari: string } | null;
  /** Yalnız Onay Alan satırında: o gün verilen onay kaydının bugünkü durumu (Geçerli / Kaldırıldı / Düştü). */
  kayit: { anahtar: string; ton: string } | null;
}

/**
 * Günlük takip satırından açılan madde sonuçları penceresinin onay bilgisi. `kaliteDurumu` sandığın güncel
 * durumudur (pencerenin yanıtı geldiyse onunki).
 * - Yeşil "Onaylayan" yalnız güncel kalite durumu Onaylandı iken ve satırın onay kaydı (varsa) hâlâ Geçerli
 *   iken yazılır; böylece o gün verilip sonra kaldırılan ya da düşen onay "onaylı" gibi görünmez.
 * - Onay Alan satırında kaydın bugünkü durumu rozetle yazılır; kayıt geçerli değilse ya da sandık artık onaylı
 *   değilse onaylayan "Onayı veren" olarak nötr tonla gösterilir.
 * - Başka listede onaylı olmayan sandığın onay bilgisi gösterilmez.
 */
export function gunlukOnayBasligi(
  satir: Pick<GunlukSandikSatiriDto, 'onaylayanAdi' | 'onayTarihi' | 'onayKaydiDurumu'>,
  kaliteDurumu: SandikKaliteDurumu | null | undefined,
): GunlukOnayBasligi {
  const kayitDurumu = satir.onayKaydiDurumu ?? null;
  const kayit = kayitDurumu !== null ? sandikKaliteDurumu(kayitDurumu) : null;
  const parcalar = [satir.onaylayanAdi?.trim() || null, sandikTarihMetni(satir.onayTarihi)]
    .filter((p): p is string => !!p);
  const metin = parcalar.length ? parcalar.join(' · ') : null;
  const onayli = kaliteDurumu === SandikKaliteDurumu.Onaylandi &&
    (kayitDurumu === null || kayitDurumu === SandikKaliteOnayGecmisDurumu.Gecerli);
  let onay: GunlukOnayBasligi['onay'] = null;
  if (metin && onayli) {
    onay = { metin, onayli: true, etiketAnahtari: 'GUNLUK_SANDIK.ONAYLAYAN' };
  } else if (metin && kayit) {
    onay = { metin, onayli: false, etiketAnahtari: 'GUNLUK_SANDIK.ONAYI_VEREN' };
  }
  return { onay, kayit: kayit ? { anahtar: kayit.anahtar, ton: kayit.ton } : null };
}
