/**
 * Sunucudaki Ambalaj sekme yetkisinin istemci aynası (3K.Core/Constants/AmbalajSekmeleri.cs ve isteklerin Sekmeler
 * listeleri): sekme R sekmedeki bütün verileri, W bütün işlemleri açar; ortak istekler kümedeki herhangi bir sekmenin
 * izniyle yapılır. Kayda bağlı kritik işlemler ayrıca KritikIslem W ister. Düğmeyi gizlemek yalnız deneyimdir; asıl
 * kontrol sunucudadır (örneğin formdan sonraki seçim değişikliğinin kritik olup olmadığına sunucu karar verir).
 */

import { AMBALAJ_YETKI } from '../../../core/constants/yetki-kodlari';
import { PermissionService } from '../../../core/services/permission.service';
import { AmbalajKuyruk } from '../../../shared/models';

type Izinler = Pick<PermissionService, 'hasAccess' | 'canWrite'>;

/** Ekrandaki liste sekmesinin (kuyruk) rol ağacındaki sekme düğümü. */
export const AMBALAJ_KUYRUK_SEKMESI: Readonly<Record<AmbalajKuyruk, string>> = {
  normal: AMBALAJ_YETKI.SekmeUretim,
  tamamlanan: AMBALAJ_YETKI.SekmeUretim,
  saha: AMBALAJ_YETKI.SekmeUretim,
  yedek: AMBALAJ_YETKI.SekmeUretim,
  ilave: AMBALAJ_YETKI.SekmeUretim,
  ic: AMBALAJ_YETKI.SekmeUretim,
  ozel: AMBALAJ_YETKI.SekmeOzelSandik,
};

/** Kümedeki sekmelerden herhangi birinin okuma izni var mı (sorgu kümesi). */
export function ambalajHerhangiOkunur(izinler: Izinler, sekmeler: readonly string[]): boolean {
  return sekmeler.some((kod) => izinler.hasAccess(kod));
}

/** Kümedeki sekmelerden herhangi birinin yazma izni var mı (işlem kümesi). */
export function ambalajHerhangiYazilabilir(izinler: Izinler, sekmeler: readonly string[]): boolean {
  return sekmeler.some((kod) => izinler.canWrite(kod));
}

/** Kritik işlem: isteğin sekme W'si ve kritik işlem W'si birlikte. */
export function ambalajKritikIslemYapilabilir(izinler: Izinler, sekme: string): boolean {
  return izinler.canWrite(sekme) && izinler.canWrite(AMBALAJ_YETKI.KritikIslem);
}

/** Liste sekmesi görünür mü (sekmesinin R izni). */
export function ambalajKuyrukAcik(izinler: Izinler, kuyruk: AmbalajKuyruk): boolean {
  return izinler.hasAccess(AMBALAJ_KUYRUK_SEKMESI[kuyruk]);
}

/** Verilen sıradaki ilk görünür liste sekmesi; hiçbiri görünmüyorsa null. */
export function ambalajIlkKuyruk(
  izinler: Izinler,
  sira: readonly AmbalajKuyruk[],
): AmbalajKuyruk | null {
  return sira.find((kuyruk) => ambalajKuyrukAcik(izinler, kuyruk)) ?? null;
}
