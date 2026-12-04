import {
  SandikKaliteOnayKaldirmaTuru, SandikKaliteOnayGecmisDurumu,
} from '../../core/constants/enums';
import { sandikTarihMetni } from './sandik-durum.model';

// ===== Sandık kalite onay geçmişi =====
// Sunucu: SandikController `GET {sandikId}/kalite-onay-gecmisi`; kayıt `SandikKaliteOnayi` (silinmez, kapanınca
// kaldıran/tarih/tür/gerekçe iz olarak kalır). İzin: sandığın proje tipinin 3K/sandık görme izni.

/** Sandığın kalite onay geçmişi. */
export interface SandikKaliteOnayGecmisiDto {
  sandikId: number;
  sandikNo: string;
  /** Sandığın şu an geçerli bir kalite onayı var mı. */
  gecerliOnayVar: boolean;
  kayitlar: SandikKaliteOnayKaydiDto[];
}

/** Tek onay kaydı. */
export interface SandikKaliteOnayKaydiDto {
  id: number;
  onaylayanAdi: string;
  onayTarihi: string;
  /** Onay anındaki sandık kapanma tarihi; eski kapanışlarda boş olabilir. */
  kapanmaTarihi: string | null;
  /** {@link SandikKaliteOnayGecmisDurumu}. */
  durumId: number;
  /** Arka plan işinin kapattığı kayıtta boş olabilir. */
  kaldiranAdi: string | null;
  kaldirmaTarihi: string | null;
  /** {@link SandikKaliteOnayKaldirmaTuru}; kaldırma tarihiyle birlikte dolar. */
  kaldirmaTuruId: number | null;
  /** Yalnız elle kaldırmada dolu. */
  kaldirmaGerekcesi: string | null;
}

/** Durum rozetinin tonu (Geçerli yeşil, Kaldırıldı gri/kırmızı, Düştü turuncu). */
export type SandikKaliteGecmisiTonu = 'gecerli' | 'kaldirildi' | 'dustu' | 'bilinmiyor';

/** Ekranın hazır satırı: tarihler biçimli, durum ve tür çeviri anahtarı olarak (şablonda hesap yapılmaz). */
export interface SandikKaliteGecmisiSatiri {
  id: number;
  ton: SandikKaliteGecmisiTonu;
  durumAnahtari: string;
  onaylayan: string;
  onayTarihi: string | null;
  kapanmaTarihi: string | null;
  /** Sandık geri açıldığı için onay düştü (durum Düştü). */
  dustu: boolean;
  /** Kaldırma bilgisinden en az biri dolu: kaldırma bölümü gösterilir. */
  kaldirmaVar: boolean;
  kaldiran: string | null;
  kaldirmaTarihi: string | null;
  turAnahtari: string | null;
  gerekce: string | null;
}

const ONEK = 'SANDIK_KALITE_GECMISI';

const DURUMLAR: Record<number, { ton: SandikKaliteGecmisiTonu; anahtar: string }> = {
  [SandikKaliteOnayGecmisDurumu.Gecerli]: { ton: 'gecerli', anahtar: `${ONEK}.DURUM.GECERLI` },
  [SandikKaliteOnayGecmisDurumu.Kaldirildi]: { ton: 'kaldirildi', anahtar: `${ONEK}.DURUM.KALDIRILDI` },
  [SandikKaliteOnayGecmisDurumu.Dustu]: { ton: 'dustu', anahtar: `${ONEK}.DURUM.DUSTU` },
};

const KALDIRMA_TURLERI: Record<number, string> = {
  [SandikKaliteOnayKaldirmaTuru.ElleKaldirildi]: `${ONEK}.TUR.ELLE_KALDIRILDI`,
  [SandikKaliteOnayKaldirmaTuru.Gecersizlesti]: `${ONEK}.TUR.GECERSIZLESTI`,
  [SandikKaliteOnayKaldirmaTuru.IcerikDegisti]: `${ONEK}.TUR.ICERIK_DEGISTI`,
  [SandikKaliteOnayKaldirmaTuru.DuzeltmeyeAcildi]: `${ONEK}.TUR.DUZELTMEYE_ACILDI`,
};

/** Durum sayısının rozet tonu ve çeviri anahtarı; bilinmeyen sayı ad olarak gösterilmez. */
export function sandikKaliteDurumu(durumId: number): { ton: SandikKaliteGecmisiTonu; anahtar: string } {
  return DURUMLAR[durumId] ?? { ton: 'bilinmiyor', anahtar: `${ONEK}.DURUM.BILINMIYOR` };
}

/** Kaldırma türünün çeviri anahtarı; boşsa null, bilinmeyen sayıda genel etiket. */
export function sandikKaliteKaldirmaTuruAnahtari(turId: number | null | undefined): string | null {
  if (turId === null || turId === undefined) return null;
  return KALDIRMA_TURLERI[turId] ?? `${ONEK}.TUR.BILINMIYOR`;
}

function dolu(metin: string | null | undefined): string | null {
  const kirpik = metin?.trim();
  return kirpik ? kirpik : null;
}

/** Zamana göre sıralı bir zaman damgası (ms); geçersiz tarih en sona düşer. */
function zaman(tarih: string): number {
  const t = new Date(tarih).getTime();
  return Number.isNaN(t) ? Number.NEGATIVE_INFINITY : t;
}

/** Kayıtları en yeni onay önde olacak şekilde ekran satırlarına çevirir (aynı anda verilenlerde büyük id önde). */
export function sandikKaliteGecmisiSatirlari(
  kayitlar: readonly SandikKaliteOnayKaydiDto[],
): SandikKaliteGecmisiSatiri[] {
  return [...kayitlar]
    .sort((a, b) => zaman(b.onayTarihi) - zaman(a.onayTarihi) || b.id - a.id)
    .map((k) => {
      const durum = sandikKaliteDurumu(k.durumId);
      const kaldiran = dolu(k.kaldiranAdi);
      const kaldirmaTarihi = sandikTarihMetni(k.kaldirmaTarihi);
      const turAnahtari = sandikKaliteKaldirmaTuruAnahtari(k.kaldirmaTuruId);
      const gerekce = dolu(k.kaldirmaGerekcesi);
      return {
        id: k.id,
        ton: durum.ton,
        durumAnahtari: durum.anahtar,
        onaylayan: dolu(k.onaylayanAdi) ?? '—',
        onayTarihi: sandikTarihMetni(k.onayTarihi),
        kapanmaTarihi: sandikTarihMetni(k.kapanmaTarihi),
        dustu: k.durumId === SandikKaliteOnayGecmisDurumu.Dustu,
        kaldirmaVar: !!(kaldiran || kaldirmaTarihi || turAnahtari || gerekce),
        kaldiran,
        kaldirmaTarihi,
        turAnahtari,
        gerekce,
      };
    });
}
