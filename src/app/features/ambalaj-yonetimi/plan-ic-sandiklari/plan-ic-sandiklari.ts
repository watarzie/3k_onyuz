import {
  AmbalajBagimsizSandikDto,
  AmbalajIcSandikSablonDto,
  AmbalajOzelSandikKaydetRequest,
  AmbalajUretimKalemDto,
} from '../../../shared/models';

/**
 * Plan yanıtındaki iç sandıklar üst sandığa göre gruplanır: iç sandığın `ustKaynakSandikId` değeri plan kalemindeki
 * `kaynakSandikId` ile eşleşir. Üst sandığı bilinmeyen kayıt satır altında gösterilmez (Özel Sandıklar'da kalır).
 */
export function ustSandigaGoreIcSandiklar(
  icSandiklar: readonly AmbalajBagimsizSandikDto[] | null | undefined,
): ReadonlyMap<number, AmbalajBagimsizSandikDto[]> {
  const gruplar = new Map<number, AmbalajBagimsizSandikDto[]>();
  for (const sandik of icSandiklar ?? []) {
    if (sandik.ustKaynakSandikId == null) continue;
    const grup = gruplar.get(sandik.ustKaynakSandikId);
    if (grup) grup.push(sandik);
    else gruplar.set(sandik.ustKaynakSandikId, [sandik]);
  }
  return gruplar;
}

/** Üretim planı penceresinde "İç sandık ekle" düğmesinin ekran bağlamı. */
export interface IcSandikEklemeBaglami {
  /** Normal Projeler sekmesi (Üretimi Tamamlanan değil). */
  normalSekme: boolean;
  /** Çağrılan ucun (yeni özel sandık) sunucuda istediği izin: kayıt ekleme yazma. */
  kayitEkleYazma: boolean;
  /** Şablon ölçüsü gönderilir; ölçüyü göremeyen kullanıcının ölçüsüz kaydını sunucu reddeder. */
  olcuGorunur: boolean;
}

/** Düğme yalnız ambalaja dahil (karar "Yapılmaz" olmayan) kaynak sandık satırında gösterilir. */
export function icSandikEklenebilirMi(
  kalem: Pick<AmbalajUretimKalemDto, 'kaynakSandikId' | 'ambalajaDahilMi'>,
  baglam: IcSandikEklemeBaglami,
): boolean {
  return (
    baglam.normalSekme &&
    baglam.kayitEkleYazma &&
    baglam.olcuGorunur &&
    !!kalem.kaynakSandikId &&
    kalem.ambalajaDahilMi !== false
  );
}

/** Formun eksik alanı için çeviri anahtarı (`URETIM_V2.*`); form geçerliyse null. Asıl kural sunucudadır. */
export function planIcSandikFormHatasi(
  sablon: AmbalajIcSandikSablonDto | undefined,
  adet: number,
  talimatVeren: string,
): string | null {
  if (!sablon) return 'IC_ADD_TEMPLATE_REQUIRED';
  if (!Number.isInteger(adet) || adet <= 0) return 'IC_ADD_QUANTITY_INVALID';
  if (!talimatVeren.trim()) return 'IC_ADD_REQUESTER_REQUIRED';
  if ((sablon.boy ?? 0) <= 0 || (sablon.en ?? 0) <= 0 || (sablon.yukseklik ?? 0) <= 0) {
    return 'IC_ADD_TEMPLATE_MEASURE';
  }
  return null;
}

/**
 * Özel Sandıklar'daki iç sandık formunun kayıtlı tiple gönderdiği gövde (tür 3): ad, sandık tipi ve
 * ölçüler tipten gelir; sandık no sunucuda üst sandığa göre verilir (ör. 15.1). Aynı tipten çoklu ihtiyaç
 * tek kayıtta adetle girilir. `uretimeAlindi` false: sunucu yeni kaydı zaten finansa aktarılmamış yazar;
 * aktarım üretim formuyla olur.
 */
export function planIcSandikIstegi(
  projeId: number,
  ustKaynakSandikId: number,
  sablon: AmbalajIcSandikSablonDto,
  adet: number,
  talimatVeren: string,
): AmbalajOzelSandikKaydetRequest {
  return {
    tur: 3,
    projeId,
    kaynakSandikId: undefined,
    ustKaynakSandikId,
    icSandikSablonId: sablon.id,
    uretimeAlindi: false,
    sandikNo: '',
    ad: sablon.ad,
    sandikTipi: sablon.sandikTipi,
    adet,
    boy: sablon.boy,
    en: sablon.en,
    yukseklik: sablon.yukseklik,
    talimatVeren: talimatVeren.trim(),
    gerekce: '',
  };
}

/** Seçim listesinde tipin etiketi: ad · sandık tipi · ölçü (ölçü maskeliyse yazılmaz). */
export function icSandikSablonEtiketi(sablon: AmbalajIcSandikSablonDto): string {
  const olcu =
    sablon.boy != null && sablon.en != null && sablon.yukseklik != null
      ? ` · ${sablon.boy} × ${sablon.en} × ${sablon.yukseklik} mm`
      : '';
  return `${sablon.ad} · ${sablon.sandikTipi}${olcu}`;
}
