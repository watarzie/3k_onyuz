import {
  GridIrsaliyeEngeli,
  GridIrsaliyeKalemi,
  GridIrsaliyeKayitSecimi,
  GridIrsaliyesizKayit,
  GridSahaUrunDto,
  GridSevkKaydi,
} from '../../../shared/models/index';

/**
 * İrsaliye isteğinin sınırları (sunucudaki doğrulamanın aynası). Kalem/kayıt üst sınırı arka uçta ölçüme göre belirlenir;
 * ön yüzde tek kaynak bu sabittir (metinler {kalem}/{kayit} yer tutucusuyla buradan doldurulur).
 */
export const IRSALIYE_SINIRI = {
  kalem: 200,
  kayit: 200,
  ondalik: 4,
  aciklama: 500,
} as const;

/**
 * Grid Sahası ürün satırından sepete alınan kalem. `girebilir` ve `engel` sunucunun son bildirdiğidir (liste her
 * yenilendiğinde tazelenir); miktar kullanıcının yazdığı metin olarak tutulur ve gönderimde çözülür.
 */
export interface SepetKalemi {
  readonly cekiSatiriId: number;
  readonly projeId: number;
  readonly projeNo: string;
  readonly projeTipiId: number;
  readonly sandikNo: string;
  readonly siraNo: number;
  readonly barkodNo: string;
  readonly urun: string;
  readonly birim: string;
  /** İrsaliyeye yeni Grid sevki olarak girebilecek miktar (sunucu; engelde 0). */
  readonly girebilir: number;
  /** Yeni sevkin engeli (sunucu metni) ya da null. */
  readonly engel: string | null;
  /** Kullanıcının yazdığı miktar (ekran dilinde; binlik ayırıcısız). */
  readonly miktarMetni: string;
  /** Miktar elle değiştirildi mi; değiştirilmediyse tazelemede yeni girebilir miktar (tamamı) yazılır. */
  readonly miktarElle: boolean;
  /**
   * Sepete alınan irsaliyesiz kayıtların toplam miktarı. Satırda sonradan yeni irsaliyesiz kayıt geldiyse (henüz
   * eklenmediyse) sunucunun toplamı bu alt kümeyi vermez: null (ekranda kayıt sayısı gösterilir).
   */
  readonly irsaliyesizMiktar: number | null;
  /**
   * Sepete alınırken satırda olan irsaliyesiz kayıt kimlikleri; tazelemede yalnız hâlâ satırda olanlar kalır, yeni gelen
   * kimlik kendiliğinden eklenmez. Boşsa seçenek sunulmaz.
   */
  readonly irsaliyesizKayitIdler: readonly number[];
  /** Sepete alındıktan sonra satırda beliren irsaliyesiz kayıtlar ("yeni irsaliyesiz kayıt var (N)"; elle eklenir). */
  readonly yeniIrsaliyesizKayitIdler: readonly number[];
  /**
   * Satırın sunucudaki güncel irsaliyesiz kayıtları miktarlarıyla (tazelemede yenilenir). Seçilen kaydın en çok
   * gönderilebilecek miktarı (kaydın tamamı) buradan okunur; miktarı bilinmeyen kaydın tamamı gider.
   */
  readonly irsaliyesizKayitlar: readonly GridIrsaliyesizKayit[];
  /** Satırın sunucudaki güncel irsaliyesiz toplamı (yeni kayıtlar eklenince miktar budur). */
  readonly irsaliyesizSatirMiktari: number;
  /** "İrsaliyesiz X adedi de ekle" (varsayılan açık). */
  readonly irsaliyesizEkle: boolean;
  /** 403 sonrası denetimde sunucuda bulunamadı (silinmiş ya da artık listelenmiyor); çıkarılmadan gönderilemez. */
  readonly bulunamadi: boolean;
}

/**
 * "İrsaliyesiz sevk kayıtları" listesinden sepete alınan kayıt. Varsayılan olarak tamamı (`miktar`) irsaliyeye girer;
 * daha azı yazılırsa (`IrsaliyeSepeti.kayitMiktarlari`) gönderilmeyen kısmın sevki geri alınır ve Grid'de bekler (GN-43).
 */
export interface SepetKaydi {
  readonly kayitId: number;
  readonly cekiSatiriId: number | null;
  readonly projeNo: string;
  readonly projeTipiId: number;
  readonly barkodNo: string;
  readonly urun: string;
  readonly sandikNo: string;
  readonly birim: string;
  readonly miktar: number;
  /** 403 sonrası denetimde bulunamadı (silinmiş ya da artık yoldaki irsaliyesiz değil); çıkarılmadan gönderilemez. */
  readonly bulunamadi: boolean;
}

/** Sayfalar ve süzgeçler arasında korunan seçim sepeti (bellekte; sayfa yenilenince boşalır). */
export interface IrsaliyeSepeti {
  readonly kalemler: readonly SepetKalemi[];
  readonly kayitlar: readonly SepetKaydi[];
  /**
   * İrsaliyesiz kayıtlar için elle yazılan gönderilecek miktar (kayıt kimliği → ekran dilindeki metin). Yazılmayan kaydın
   * tamamı gider. Kayıt hem ürün satırıyla hem listeden sepetteyse tek değer kullanılır; tazeleme metni korur, kayıt
   * sepetten tümüyle çıkınca metni de düşer.
   */
  readonly kayitMiktarlari: Readonly<Record<number, string>>;
}

export const BOS_SEPET: IrsaliyeSepeti = { kalemler: [], kayitlar: [], kayitMiktarlari: {} };

/** Metindeki sınır yer tutucularını ({kalem}, {kayit}) tek kaynaktaki sabitle doldurur. */
export function sinirMetni(metin: string): string {
  return metin.split('{kalem}').join(String(IRSALIYE_SINIRI.kalem)).split('{kayit}').join(String(IRSALIYE_SINIRI.kayit));
}

// ----- Satır seçilebilirliği -----

/** Satırda yeni sevk irsaliyeye girebilir mi (girebilir > 0 ve engel yok). */
export function yeniSevkVar(satir: { girebilir: number; engel: string | null }): boolean {
  return satir.girebilir > 0 && !satir.engel;
}

/** Satırın irsaliyesiz kayıtları bağlanabilir mi (miktar var ve kimlik listesi boş değil). */
export function irsaliyesizBaglanabilir(satir: Pick<GridSahaUrunDto, 'irsaliyesizYoldaMiktar' | 'irsaliyesizKayitIdler'>): boolean {
  return satir.irsaliyesizYoldaMiktar > 0 && satir.irsaliyesizKayitIdler.length > 0;
}

/** Satır kutusunun durumu: seçilebilir mi ve değilse nedenin çeviri anahtarı ya da sunucunun engel metni. */
export interface SatirSecimi {
  readonly secilebilir: boolean;
  /** Kutunun ipucu: çeviri anahtarı (`anahtar`) ya da sunucu metni (`engel`); seçilebilir satırda engel bilgi olarak kalır. */
  readonly nedenAnahtari: string | null;
  readonly engel: string | null;
}

/**
 * Satır seçilebilir mi: satırın proje tipinin Grid W'si (`gridYazabilir`) ve yeni sevk ya da bağlanabilir irsaliyesiz
 * kayıt. Engel yalnız yeni sevki durdurur: satırda irsaliyesiz kayıt varsa o kayıtlar yine eklenebilir. Kesin karar
 * sunucunundur.
 */
export function satirSecimi(satir: GridSahaUrunDto, gridYazabilir: boolean): SatirSecimi {
  const engel = satir.irsaliyeEngeli?.trim() || null;
  if (!gridYazabilir) return { secilebilir: false, nedenAnahtari: 'GRID_SAHA.IRS_SEC_IZIN_YOK', engel };
  const yeni = yeniSevkVar({ girebilir: satir.irsaliyeyeGirebilirMiktar, engel });
  if (yeni || irsaliyesizBaglanabilir(satir)) return { secilebilir: true, nedenAnahtari: null, engel };
  return { secilebilir: false, nedenAnahtari: engel ? null : 'GRID_SAHA.IRS_SEC_MIKTAR_YOK', engel };
}

// ----- Miktar -----

/** Ekran dilinin sayı ayırıcıları: Türkçede binlik nokta, ondalık virgül; İngilizcede tersi. */
function ayiricilar(dil: string): { binlik: string; ondalik: string } {
  return dil === 'en' ? { binlik: ',', ondalik: '.' } : { binlik: '.', ondalik: ',' };
}

/** Miktarın giriş metni: binlik ayırıcısız, en çok 4 ondalık, ondalık ayırıcı ekran diline göre (TR "2,5", EN "2.5"). */
export function irsaliyeMiktarGirdisi(deger: number, dil: string): string {
  return String(Number(deger.toFixed(IRSALIYE_SINIRI.ondalik))).replace('.', ayiricilar(dil).ondalik);
}

export type IrsaliyeMiktarSonucu = { gecerli: true; deger: number } | { gecerli: false; hata: string };

/**
 * Miktar metnini çözer: zorunlu, sıfırdan büyük, `girebilir`den büyük değil, en çok 4 ondalık. Ondalık ayırıcı virgül
 * ya da nokta olabilir; binlik ayırıcı kabul edilmez. Ekran dilinin binlik kalıbı (TR "1.250") belirsizdir (1,25 mi
 * 1250 mi bilinemez); sessizce yanlış miktar göndermemek için reddedilir.
 */
export function irsaliyeMiktariCoz(metin: string, girebilir: number, dil: string): IrsaliyeMiktarSonucu {
  const temiz = metin.trim();
  if (!temiz) return { gecerli: false, hata: 'GRID_SAHA.IRS_MIKTAR_ZORUNLU' };
  const binlikKalibi = ayiricilar(dil).binlik === '.' ? /^\d{1,3}(\.\d{3})+$/ : /^\d{1,3}(,\d{3})+$/;
  if (binlikKalibi.test(temiz)) return { gecerli: false, hata: 'GRID_SAHA.IRS_MIKTAR_BINLIK' };
  const [, ondalik = ''] = temiz.split(/[.,]/);
  if (!/^\d+([.,]\d+)?$/.test(temiz) || ondalik.length > IRSALIYE_SINIRI.ondalik) {
    return { gecerli: false, hata: 'GRID_SAHA.IRS_MIKTAR_GECERSIZ' };
  }
  const deger = Number(temiz.replace(',', '.'));
  if (!Number.isFinite(deger) || deger <= 0) return { gecerli: false, hata: 'GRID_SAHA.IRS_MIKTAR_SIFIR' };
  // Karşılaştırma dört ondalıkta yapılır (girebilir 2,3333 iken 2,3333 kabul edilir).
  if (Math.round(deger * 1e4) > Math.round(girebilir * 1e4)) return { gecerli: false, hata: 'GRID_SAHA.IRS_MIKTAR_FAZLA' };
  return { gecerli: true, deger };
}

/** Dört ondalıkta `deger` < `tamami` mı (kaydın bir kısmı mı seçildi). */
function tamamindanAz(deger: number, tamami: number): boolean {
  return Math.round(deger * 1e4) < Math.round(tamami * 1e4);
}

/** Ürün satırıyla gelen irsaliyesiz kaydın miktarı (kaydın tamamı); sunucu bildirmediyse null. */
export function kalemKayitMiktari(kalem: Pick<SepetKalemi, 'irsaliyesizKayitlar'>, kayitId: number): number | null {
  return kalem.irsaliyesizKayitlar.find((k) => k.kayitId === kayitId)?.miktar ?? null;
}

/** Kutudaki metin: elle yazılan ya da (yazılmadıysa) kaydın tamamı. */
export function kayitMiktarMetni(
  metinler: IrsaliyeSepeti['kayitMiktarlari'],
  kayitId: number,
  tamami: number,
  dil: string,
): string {
  return metinler[kayitId] ?? irsaliyeMiktarGirdisi(tamami, dil);
}

/**
 * İrsaliyesiz kayıttan gönderilecek miktar: yazılmadıysa kaydın tamamı; yazıldıysa `irsaliyeMiktariCoz` kuralları ve
 * en çok kaydın miktarı (aşarsa kayda özgü hata). Kesin karar sunucunundur (aşan miktar ve kısmi geri alma engeli 409).
 */
export function kayitMiktariCoz(
  metinler: IrsaliyeSepeti['kayitMiktarlari'],
  kayitId: number,
  tamami: number,
  dil: string,
): IrsaliyeMiktarSonucu {
  const metin = metinler[kayitId];
  if (metin === undefined) return { gecerli: true, deger: tamami };
  const sonuc = irsaliyeMiktariCoz(metin, tamami, dil);
  if (!sonuc.gecerli && sonuc.hata === 'GRID_SAHA.IRS_MIKTAR_FAZLA') {
    return { gecerli: false, hata: 'GRID_SAHA.IRS_KAYIT_MIKTAR_FAZLA' };
  }
  return sonuc;
}

/**
 * Kayıttan tamamından az yazıldıysa gönderilmeyen (sevki geri alınıp Grid'de bekleyecek) miktar; yalnız ekran ipucu.
 * Tamamı, geçersiz miktar ya da yazılmamışsa null.
 */
export function kayitKalanMiktari(
  metinler: IrsaliyeSepeti['kayitMiktarlari'],
  kayitId: number,
  tamami: number,
  dil: string,
): number | null {
  const sonuc = kayitMiktariCoz(metinler, kayitId, tamami, dil);
  if (!sonuc.gecerli || !tamamindanAz(sonuc.deger, tamami)) return null;
  return Number((tamami - sonuc.deger).toFixed(IRSALIYE_SINIRI.ondalik));
}

// ----- Sepet işlemleri (saf; yeni sepet döndürür) -----

export function sepetSayisi(sepet: IrsaliyeSepeti): number {
  return sepet.kalemler.length + sepet.kayitlar.length;
}

/** Satırı sepete ekler (zaten varsa sepet aynen döner). Miktar varsayılan olarak girebilir miktarın tamamıdır. */
export function sepeteSatirEkle(sepet: IrsaliyeSepeti, satir: GridSahaUrunDto, dil: string): IrsaliyeSepeti {
  if (sepet.kalemler.some((k) => k.cekiSatiriId === satir.cekiSatiriId)) return sepet;
  const engel = satir.irsaliyeEngeli?.trim() || null;
  const girebilir = satir.irsaliyeyeGirebilirMiktar;
  const kalem: SepetKalemi = {
    cekiSatiriId: satir.cekiSatiriId,
    projeId: satir.projeId,
    projeNo: satir.projeNo,
    projeTipiId: satir.projeTipiId,
    sandikNo: satir.sandikNo,
    siraNo: satir.siraNo,
    barkodNo: satir.barkodNo,
    urun: satir.aciklama,
    birim: satir.birim,
    girebilir,
    engel,
    miktarMetni: yeniSevkVar({ girebilir, engel }) ? irsaliyeMiktarGirdisi(girebilir, dil) : '',
    miktarElle: false,
    irsaliyesizMiktar: satir.irsaliyesizYoldaMiktar,
    irsaliyesizKayitIdler: [...satir.irsaliyesizKayitIdler],
    yeniIrsaliyesizKayitIdler: [],
    irsaliyesizKayitlar: [...(satir.irsaliyesizKayitlar ?? [])],
    irsaliyesizSatirMiktari: satir.irsaliyesizYoldaMiktar,
    irsaliyesizEkle: irsaliyesizBaglanabilir(satir),
    bulunamadi: false,
  };
  return { ...sepet, kalemler: [...sepet.kalemler, kalem] };
}

export function sepettenSatirCikar(sepet: IrsaliyeSepeti, cekiSatiriId: number): IrsaliyeSepeti {
  return kayitMiktarlariniBuda({ ...sepet, kalemler: sepet.kalemler.filter((k) => k.cekiSatiriId !== cekiSatiriId) });
}

/** İrsaliyesiz sevk kaydını sepete ekler (zaten varsa sepet aynen döner). */
export function sepeteKayitEkle(sepet: IrsaliyeSepeti, kayit: GridSevkKaydi): IrsaliyeSepeti {
  if (sepet.kayitlar.some((k) => k.kayitId === kayit.id)) return sepet;
  const yeni: SepetKaydi = {
    kayitId: kayit.id,
    cekiSatiriId: kayit.cekiSatiriId,
    projeNo: kayit.projeNo,
    projeTipiId: kayit.projeTipiId,
    barkodNo: kayit.barkodNo,
    urun: kayit.urunAciklama,
    sandikNo: kayit.sandikNo,
    birim: kayit.birim,
    miktar: kayit.miktar,
    bulunamadi: false,
  };
  return { ...sepet, kayitlar: [...sepet.kayitlar, yeni] };
}

export function sepettenKayitCikar(sepet: IrsaliyeSepeti, kayitId: number): IrsaliyeSepeti {
  return kayitMiktarlariniBuda({ ...sepet, kayitlar: sepet.kayitlar.filter((k) => k.kayitId !== kayitId) });
}

/**
 * Sepette artık hiçbir yerde (listeden eklenen kayıtlar ve ürün satırlarının irsaliyesiz kümeleri) olmayan kayıtların
 * elle yazılmış miktarını düşürür: kayıt yeniden eklenirse varsayılan yine tamamıdır.
 */
function kayitMiktarlariniBuda(sepet: IrsaliyeSepeti): IrsaliyeSepeti {
  const anahtarlar = Object.keys(sepet.kayitMiktarlari);
  if (!anahtarlar.length) return sepet;
  const sepettekiler = new Set(sepet.kayitlar.map((k) => k.kayitId));
  for (const k of sepet.kalemler) k.irsaliyesizKayitIdler.forEach((id) => sepettekiler.add(id));
  const kalanlar = anahtarlar.filter((id) => sepettekiler.has(Number(id)));
  if (kalanlar.length === anahtarlar.length) return sepet;
  return {
    ...sepet,
    kayitMiktarlari: Object.fromEntries(kalanlar.map((id) => [id, sepet.kayitMiktarlari[Number(id)]])),
  };
}

/**
 * İrsaliyesiz kayıttan gönderilecek miktar (elle). Kaydın listeden mi ürün satırıyla mı geldiğinden bağımsızdır; iki
 * yerde birden görünen kayıt aynı değeri gösterir.
 */
export function sepetKayitMiktariYaz(sepet: IrsaliyeSepeti, kayitId: number, metin: string): IrsaliyeSepeti {
  return { ...sepet, kayitMiktarlari: { ...sepet.kayitMiktarlari, [kayitId]: metin } };
}

function kalemGuncelle(sepet: IrsaliyeSepeti, cekiSatiriId: number, degisim: Partial<SepetKalemi>): IrsaliyeSepeti {
  return {
    ...sepet,
    kalemler: sepet.kalemler.map((k) => (k.cekiSatiriId === cekiSatiriId ? { ...k, ...degisim } : k)),
  };
}

/** Kullanıcının yazdığı miktar; kalem "elle değişti" olarak işaretlenir (tazeleme artık varsayılanı yazmaz). */
export function sepetMiktariYaz(sepet: IrsaliyeSepeti, cekiSatiriId: number, metin: string): IrsaliyeSepeti {
  return kalemGuncelle(sepet, cekiSatiriId, { miktarMetni: metin, miktarElle: true });
}

export function sepetIrsaliyesizEkle(sepet: IrsaliyeSepeti, cekiSatiriId: number, acik: boolean): IrsaliyeSepeti {
  return kalemGuncelle(sepet, cekiSatiriId, { irsaliyesizEkle: acik });
}

/** Satırda sonradan beliren irsaliyesiz kayıtları kalemin kümesine elle ekler; miktar satırın güncel toplamı olur. */
export function sepetYeniIrsaliyesizEkle(sepet: IrsaliyeSepeti, cekiSatiriId: number): IrsaliyeSepeti {
  const kalem = sepet.kalemler.find((k) => k.cekiSatiriId === cekiSatiriId);
  if (!kalem || !kalem.yeniIrsaliyesizKayitIdler.length) return sepet;
  return kalemGuncelle(sepet, cekiSatiriId, {
    irsaliyesizKayitIdler: [...kalem.irsaliyesizKayitIdler, ...kalem.yeniIrsaliyesizKayitIdler],
    yeniIrsaliyesizKayitIdler: [],
    irsaliyesizMiktar: kalem.irsaliyesizSatirMiktari,
    irsaliyesizEkle: true,
  });
}

/**
 * Listede yeniden görünen satırların sunucu değerlerini (girebilir, engel, irsaliyesiz kayıtlar) sepete yansıtır.
 * Miktar elle değiştirilmediyse yeni girebilir miktar (tamamı) yazılır; elle yazılan korunur (yeni sınırı aşarsa satır
 * hatası çıkar). İrsaliyesiz kümesi büyümez: yalnız sepete alınırken olan ve hâlâ satırda bulunan kayıtlar kalır, yeni
 * gelenler "yeni irsaliyesiz kayıt" olarak ayrılır; bağlanacak kayıt kalmadıysa "irsaliyesiz de ekle" kapanır. Kayıtların
 * miktarları (en çok gönderilebilecek) yenilenir; kayıtlara elle yazılan miktarlar korunur (satırdan düşen kaydınki düşer).
 */
export function sepetiTazele(sepet: IrsaliyeSepeti, satirlar: readonly GridSahaUrunDto[], dil: string): IrsaliyeSepeti {
  if (!sepet.kalemler.length) return sepet;
  const harita = new Map(satirlar.map((s) => [s.cekiSatiriId, s]));
  let degisti = false;
  const kalemler = sepet.kalemler.map((k) => {
    const satir = harita.get(k.cekiSatiriId);
    if (!satir) return k;
    degisti = true;
    const engel = satir.irsaliyeEngeli?.trim() || null;
    const girebilir = satir.irsaliyeyeGirebilirMiktar;
    const yeni = yeniSevkVar({ girebilir, engel });
    const guncel = new Set(satir.irsaliyesizKayitIdler);
    const eski = new Set(k.irsaliyesizKayitIdler);
    const kalanlar = k.irsaliyesizKayitIdler.filter((id) => guncel.has(id));
    const yeniler = satir.irsaliyesizKayitIdler.filter((id) => !eski.has(id));
    const varsayilan = yeni && (!k.miktarElle || !k.miktarMetni.trim());
    return {
      ...k,
      girebilir,
      engel,
      miktarMetni: varsayilan ? irsaliyeMiktarGirdisi(girebilir, dil) : k.miktarMetni,
      miktarElle: varsayilan ? false : k.miktarElle,
      // Yeni kayıt yoksa kalan küme satırın güncel kümesidir ve sunucu toplamı doğrudur.
      irsaliyesizMiktar: yeniler.length ? null : satir.irsaliyesizYoldaMiktar,
      irsaliyesizKayitIdler: kalanlar,
      yeniIrsaliyesizKayitIdler: yeniler,
      irsaliyesizKayitlar: [...(satir.irsaliyesizKayitlar ?? [])],
      irsaliyesizSatirMiktari: satir.irsaliyesizYoldaMiktar,
      irsaliyesizEkle: k.irsaliyesizEkle && kalanlar.length > 0,
      bulunamadi: false,
    };
  });
  return degisti ? kayitMiktarlariniBuda({ ...sepet, kalemler }) : sepet;
}

/** 403 sonrası denetimin sonucu: sunucuda bulunamayan satır ve kayıtlar işaretlenir (diğerlerinin işareti kalkar). */
export function sepetteBulunamayanlariIsaretle(
  sepet: IrsaliyeSepeti,
  satirlar: ReadonlySet<number>,
  kayitlar: ReadonlySet<number>,
): IrsaliyeSepeti {
  return {
    ...sepet,
    kalemler: sepet.kalemler.map((k) => ({ ...k, bulunamadi: satirlar.has(k.cekiSatiriId) })),
    kayitlar: sepet.kayitlar.map((k) => ({ ...k, bulunamadi: kayitlar.has(k.kayitId) })),
  };
}

// ----- Doğrulama, gövde, özet -----

/**
 * Kalemin hatası (çeviri anahtarı) ya da null: yeni sevk varsa miktar; (açıksa) irsaliyesiz kayıtlarına yazılan miktarlar;
 * yeni sevk yoksa gönderilecek irsaliyesiz kayıt olmalı.
 */
export function sepetKalemHatasi(
  kalem: SepetKalemi,
  dil: string,
  metinler: IrsaliyeSepeti['kayitMiktarlari'] = {},
): string | null {
  if (kalem.bulunamadi) return 'GRID_SAHA.IRS_BULUNAMADI';
  const yeni = yeniSevkVar(kalem);
  if (yeni) {
    const sonuc = irsaliyeMiktariCoz(kalem.miktarMetni, kalem.girebilir, dil);
    if (!sonuc.gecerli) return sonuc.hata;
  }
  if (kalem.irsaliyesizEkle) {
    for (const id of kalem.irsaliyesizKayitIdler) {
      const tamami = kalemKayitMiktari(kalem, id);
      if (tamami === null) continue;
      const sonuc = kayitMiktariCoz(metinler, id, tamami, dil);
      if (!sonuc.gecerli) return sonuc.hata;
    }
  }
  if (yeni) return null;
  return kalem.irsaliyesizEkle && kalem.irsaliyesizKayitIdler.length ? null : 'GRID_SAHA.IRS_KALEM_BOS';
}

/** Listeden eklenen kaydın hatası (çeviri anahtarı) ya da null: bulunamadı ya da yazılan miktar geçersiz. */
export function sepetKayitHatasi(
  kayit: SepetKaydi,
  dil: string,
  metinler: IrsaliyeSepeti['kayitMiktarlari'] = {},
): string | null {
  if (kayit.bulunamadi) return 'GRID_SAHA.IRS_BULUNAMADI';
  const sonuc = kayitMiktariCoz(metinler, kayit.kayitId, kayit.miktar, dil);
  return sonuc.gecerli ? null : sonuc.hata;
}

/**
 * Yazılan miktar irsaliyeye girebilir miktarın tamamından azsa Grid'de bekleyecek kalan (yalnız
 * ekran ipucu; miktar kararı sunucunundur). Yeni sevk yoksa, miktar geçersizse ya da tamamı
 * yazıldıysa null.
 */
export function sepetKalanMiktari(kalem: SepetKalemi, dil: string): number | null {
  if (!yeniSevkVar(kalem)) return null;
  const sonuc = irsaliyeMiktariCoz(kalem.miktarMetni, kalem.girebilir, dil);
  if (!sonuc.gecerli) return null;
  const kalan = Number((kalem.girebilir - sonuc.deger).toFixed(IRSALIYE_SINIRI.ondalik));
  return kalan > 0 ? kalan : null;
}

/**
 * İrsaliye isteğinin satır kısmı: kalemler (yeni sevkler), tamamı bağlanacak kayıt kimlikleri ve bir kısmı bağlanacak
 * kayıtlar (GN-43). Bir kayıt yalnız birinde bulunur (sunucu iki listede aynı kaydı 400 ile reddeder); tamamı seçilen
 * kayıt her zaman `kayitIdler`'dedir, böylece kısmi seçim yoksa gövde eski gövdeyle aynıdır.
 */
export interface IrsaliyeGovdesi {
  readonly kalemler: GridIrsaliyeKalemi[];
  readonly kayitIdler: number[];
  readonly kayitlar: GridIrsaliyeKayitSecimi[];
}

/** Sepetin gövdesi; bir kalem ya da kayıt hatalıysa null (gönderilmez). */
export function irsaliyeGovdesi(sepet: IrsaliyeSepeti, dil: string): IrsaliyeGovdesi | null {
  const kalemler: GridIrsaliyeKalemi[] = [];
  // Kayıt → bir kısmıysa gidecek miktar, tamamıysa null (eklenme sırası korunur, tekrarsız).
  const secimler = new Map<number, number | null>();
  // Satırın bildirmediği kayıt miktarı listeden de eklenmişse oradan bilinir.
  const listedekiler = new Map(sepet.kayitlar.map((k) => [k.kayitId, k.miktar] as const));
  const kayitSec = (kayitId: number, tamami: number | null): boolean => {
    if (secimler.has(kayitId)) return true;
    if (tamami === null) {
      secimler.set(kayitId, null);
      return true;
    }
    const sonuc = kayitMiktariCoz(sepet.kayitMiktarlari, kayitId, tamami, dil);
    if (!sonuc.gecerli) return false;
    secimler.set(kayitId, tamamindanAz(sonuc.deger, tamami) ? sonuc.deger : null);
    return true;
  };
  for (const k of sepet.kalemler) {
    if (sepetKalemHatasi(k, dil, sepet.kayitMiktarlari)) return null;
    if (yeniSevkVar(k)) {
      const sonuc = irsaliyeMiktariCoz(k.miktarMetni, k.girebilir, dil);
      if (sonuc.gecerli) kalemler.push({ cekiSatiriId: k.cekiSatiriId, miktar: sonuc.deger });
    }
    if (k.irsaliyesizEkle) {
      for (const id of k.irsaliyesizKayitIdler) {
        if (!kayitSec(id, kalemKayitMiktari(k, id) ?? listedekiler.get(id) ?? null)) return null;
      }
    }
  }
  for (const k of sepet.kayitlar) {
    if (k.bulunamadi || !kayitSec(k.kayitId, k.miktar)) return null;
  }
  const kayitIdler: number[] = [];
  const kayitlar: GridIrsaliyeKayitSecimi[] = [];
  for (const [kayitId, miktar] of secimler) {
    if (miktar === null) kayitIdler.push(kayitId);
    else kayitlar.push({ kayitId, miktar });
  }
  return { kalemler, kayitIdler, kayitlar };
}

/** Gövdenin gönderilemez olma nedeni (çeviri anahtarı) ya da null. Kayıt sınırı iki listenin toplamına uygulanır. */
export function irsaliyeGovdesiHatasi(govde: IrsaliyeGovdesi | null): string | null {
  if (!govde) return 'GRID_SAHA.IRS_SEPET_HATALI';
  const kayitSayisi = govde.kayitIdler.length + govde.kayitlar.length;
  if (!govde.kalemler.length && !kayitSayisi) return 'GRID_SAHA.IRS_SEPET_SECIM_YOK';
  if (govde.kalemler.length > IRSALIYE_SINIRI.kalem || kayitSayisi > IRSALIYE_SINIRI.kayit) {
    return 'GRID_SAHA.IRS_SEPET_SINIR';
  }
  return null;
}

/** İstek gövdesinin kayıt kısmı: `kayitlar` yalnız kısmi seçim varsa gönderilir (yoksa gövde eski gövdeyle aynıdır). */
export function irsaliyeKayitAlanlari(
  govde: IrsaliyeGovdesi,
): { kayitIdler: number[]; kayitlar?: GridIrsaliyeKayitSecimi[] } {
  return govde.kayitlar.length
    ? { kayitIdler: govde.kayitIdler, kayitlar: govde.kayitlar }
    : { kayitIdler: govde.kayitIdler };
}

export interface BirimToplami {
  readonly birim: string;
  readonly miktar: number;
}

/** Pencerenin proje proje özeti: kalem sayısı (ayrık çeki satırı ya da kayıt) ve birim bazında toplam miktar. */
export interface ProjeIrsaliyeOzeti {
  readonly projeNo: string;
  readonly projeTipiId: number;
  readonly kalemSayisi: number;
  readonly toplamlar: readonly BirimToplami[];
}

export interface IrsaliyeOzeti {
  readonly projeler: readonly ProjeIrsaliyeOzeti[];
  readonly genel: readonly BirimToplami[];
  readonly kalemSayisi: number;
  /** Bazı irsaliyesiz kayıtların miktarı bilinmiyor (satırda yeni kayıt belirdi); toplamlar eksik olabilir. */
  readonly eksikMiktar: boolean;
}

/**
 * Sepetin özeti. Miktar = yeni sevk miktarı + (açıksa) satırın irsaliyesiz kayıtlarından gidecek miktar + listeden eklenen
 * kayıtlardan gidecek miktar (yazılmadıysa kaydın tamamı); bir kayıt hem satırın irsaliyesizlerinde hem listeden
 * eklenmişse bir kez sayılır. Projeler eklenme sırasıyla gelir.
 */
export function irsaliyeOzeti(sepet: IrsaliyeSepeti, dil: string): IrsaliyeOzeti {
  type Grup = { projeNo: string; projeTipiId: number; anahtarlar: Set<string>; toplam: Map<string, number> };
  const gruplar = new Map<string, Grup>();
  const genel = new Map<string, number>();
  const sayilanKayitlar = new Set<number>();
  let eksikMiktar = false;
  const ekle = (projeNo: string, projeTipiId: number, anahtar: string, birim: string, miktar: number) => {
    let grup = gruplar.get(projeNo);
    if (!grup) {
      grup = { projeNo, projeTipiId, anahtarlar: new Set(), toplam: new Map() };
      gruplar.set(projeNo, grup);
    }
    grup.anahtarlar.add(anahtar);
    if (miktar > 0) {
      grup.toplam.set(birim, (grup.toplam.get(birim) ?? 0) + miktar);
      genel.set(birim, (genel.get(birim) ?? 0) + miktar);
    }
  };
  for (const k of sepet.kalemler) {
    let miktar = 0;
    if (yeniSevkVar(k)) {
      const sonuc = irsaliyeMiktariCoz(k.miktarMetni, k.girebilir, dil);
      if (sonuc.gecerli) miktar += sonuc.deger;
    }
    if (k.irsaliyesizEkle && k.irsaliyesizKayitIdler.length) {
      const tamamlar = k.irsaliyesizKayitIdler.map((id) => kalemKayitMiktari(k, id));
      if (tamamlar.every((t): t is number => t !== null)) {
        // Kayıt miktarları biliniyor: her kayıttan gidecek (yazılan ya da tamamı) miktar.
        k.irsaliyesizKayitIdler.forEach((id, i) => {
          if (sayilanKayitlar.has(id)) return;
          const sonuc = kayitMiktariCoz(sepet.kayitMiktarlari, id, tamamlar[i], dil);
          if (sonuc.gecerli) miktar += sonuc.deger;
        });
      } else if (k.irsaliyesizMiktar === null) eksikMiktar = true;
      else miktar += k.irsaliyesizMiktar;
      k.irsaliyesizKayitIdler.forEach((id) => sayilanKayitlar.add(id));
    }
    ekle(k.projeNo, k.projeTipiId, `s${k.cekiSatiriId}`, k.birim, miktar);
  }
  for (const k of sepet.kayitlar) {
    if (sayilanKayitlar.has(k.kayitId)) continue;
    sayilanKayitlar.add(k.kayitId);
    const sonuc = kayitMiktariCoz(sepet.kayitMiktarlari, k.kayitId, k.miktar, dil);
    ekle(k.projeNo, k.projeTipiId, k.cekiSatiriId != null ? `s${k.cekiSatiriId}` : `k${k.kayitId}`, k.birim,
      sonuc.gecerli ? sonuc.deger : 0);
  }
  const toplamlar = (harita: Map<string, number>): BirimToplami[] =>
    [...harita.entries()].map(([birim, miktar]) => ({ birim, miktar: Number(miktar.toFixed(IRSALIYE_SINIRI.ondalik)) }));
  const projeler = [...gruplar.values()].map((g) => ({
    projeNo: g.projeNo,
    projeTipiId: g.projeTipiId,
    kalemSayisi: g.anahtarlar.size,
    toplamlar: toplamlar(g.toplam),
  }));
  return { projeler, genel: toplamlar(genel), kalemSayisi: projeler.reduce((t, p) => t + p.kalemSayisi, 0), eksikMiktar };
}

/** "12,5 Adet · 3 Set" biçiminde birim bazında toplam (ekran diline göre sayı). */
export function birimToplamiMetni(toplamlar: readonly BirimToplami[], dil: string): string {
  const yerel = dil === 'en' ? 'en-US' : 'tr-TR';
  return toplamlar
    .map((t) => `${t.miktar.toLocaleString(yerel, { maximumFractionDigits: IRSALIYE_SINIRI.ondalik })} ${t.birim}`)
    .join(' · ');
}

// ----- Engel yanıtı -----

/**
 * 400/409 yanıtındaki satır/kayıt bazındaki engeller (`issues: [{ cekiSatiriId | kayitId, mesaj }]`). Biçimi tutmayan
 * öğeler atlanır; liste değilse boş.
 */
export function irsaliyeEngelleri(yanit: unknown): GridIrsaliyeEngeli[] {
  const issues = (yanit as { issues?: unknown } | null)?.issues;
  if (!Array.isArray(issues)) return [];
  return issues.flatMap((oge): GridIrsaliyeEngeli[] => {
    if (!oge || typeof oge !== 'object') return [];
    const { cekiSatiriId, kayitId, mesaj } = oge as Record<string, unknown>;
    if (typeof mesaj !== 'string' || !mesaj.trim()) return [];
    const satir = typeof cekiSatiriId === 'number' ? cekiSatiriId : null;
    const kayit = typeof kayitId === 'number' ? kayitId : null;
    return satir === null && kayit === null ? [] : [{ cekiSatiriId: satir, kayitId: kayit, mesaj: mesaj.trim() }];
  });
}

/** Engellerin sepette aranacak haritası: `s<cekiSatiriId>` ve `k<kayitId>` → mesaj. */
export function engelHaritasi(engeller: readonly GridIrsaliyeEngeli[]): ReadonlyMap<string, string> {
  const harita = new Map<string, string>();
  for (const e of engeller) {
    if (e.cekiSatiriId != null) harita.set(`s${e.cekiSatiriId}`, e.mesaj);
    if (e.kayitId != null) harita.set(`k${e.kayitId}`, e.mesaj);
  }
  return harita;
}

/** Kalemin engeli: satırın kendisi ya da (açıksa) irsaliyesiz kayıtlarından birinin engeli. */
export function kalemEngeli(kalem: SepetKalemi, harita: ReadonlyMap<string, string>): string | null {
  const satir = harita.get(`s${kalem.cekiSatiriId}`);
  if (satir) return satir;
  if (!kalem.irsaliyesizEkle) return null;
  for (const id of kalem.irsaliyesizKayitIdler) {
    const kayit = harita.get(`k${id}`);
    if (kayit) return kayit;
  }
  return null;
}

// ----- Tekrar anahtarı -----

export interface TekrarAnahtari {
  readonly parmakIzi: string;
  readonly anahtar: string;
}

/**
 * Aynı pencerede aynı gövde yeniden gönderilirse (ağ hatası, engel sonrası) aynı anahtar kullanılır: sunucu ikinci
 * seferi açmaz. Gövde değiştiyse yeni iş sayılır ve yeni anahtar üretilir (aynı anahtar + farklı gövde 409 olurdu).
 */
export function tekrarAnahtari(onceki: TekrarAnahtari | null, govde: unknown, uret: () => string): TekrarAnahtari {
  const parmakIzi = JSON.stringify(govde);
  return onceki?.parmakIzi === parmakIzi ? onceki : { parmakIzi, anahtar: uret() };
}
